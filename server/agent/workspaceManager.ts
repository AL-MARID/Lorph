import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { applyPatch, createTwoFilesPatch } from 'diff';
import { storageDb } from '../storageDb';
import { assertSandboxMutationAllowedSync } from './executionService';
import { compileSafeSearchRegex, filesystemService } from './filesystemService';
import type { WorkspaceDiffEntry, WorkspaceInfo } from '../../src/types';

const execFileAsync = promisify(execFile);

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.turbo',
  '.cache',
  'coverage',
  '__pycache__',
]);

const FORBIDDEN_WORKSPACE_ROOTS = new Set([
  '/',
  '/bin',
  '/boot',
  '/dev',
  '/etc',
  '/lib',
  '/lib64',
  '/proc',
  '/root',
  '/run',
  '/sbin',
  '/sys',
  '/usr',
  '/var',
]);

const SENSITIVE_BASENAME_RE =
  /^(?:\.env(?:\.(?!example$|sample$|template$).*)?|.*\.pem|.*\.key|.*\.p12|.*\.pfx|.*\.jks|id_rsa.*|id_dsa.*|id_ed25519.*|id_ecdsa.*|authorized_keys|known_hosts|\.git-credentials|\.netrc|\.npmrc|\.pypirc|lorph\.db(?:-shm|-wal|-journal)?|master\.key)$/i;

const SENSITIVE_PATH_SEGMENT_RE =
  /(?:^|\/)(?:\.ssh|\.gnupg|\.docker|\.kube|lorph\.db(?:\.bak[^/]*)?)(?:\/|$)/i;

export interface WorkspaceRollbackSnapshot {
  snapshotId: string;
  runId: string;
  workspaceId: string;
  relPath: string;
  existedBefore: boolean;
  previousContent: string | null;
  previousSha256: string | null;
  newSha256: string;
  diffText: string;
  additions: number;
  deletions: number;
  createdAt: number;
}

export function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function countDiffLines(patchStr: string): { additions: number; deletions: number } {
  let additions = 0;
  let deletions = 0;
  for (const line of patchStr.split(/\r?\n/)) {
    if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('@@')) continue;
    if (line.startsWith('+')) additions++;
    else if (line.startsWith('-')) deletions++;
  }
  return { additions, deletions };
}

function resolveCanonicalTargetPath(rootReal: string, relOrAbsPath: string): {
  canonicalPath: string;
  relPath: string;
} {
  if (!relOrAbsPath || typeof relOrAbsPath !== 'string' || relOrAbsPath.includes('\0')) {
    throw new Error('INVALID_PATH: Path must be a non-empty string without null bytes');
  }
  const normalizedInput = relOrAbsPath.trim();
  const candidate = path.isAbsolute(normalizedInput)
    ? path.resolve(normalizedInput)
    : path.resolve(rootReal, normalizedInput);

  // Walk upward to the deepest existing ancestor so we can realpathSync safely even before new file creation
  const trailingSegments: string[] = [];
  let cursor = candidate;
  while (!fs.existsSync(cursor)) {
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    trailingSegments.unshift(path.basename(cursor));
    cursor = parent;
  }

  const existingReal = fs.realpathSync(cursor);
  const canonicalPath =
    trailingSegments.length > 0 ? path.join(existingReal, ...trailingSegments) : existingReal;

  if (canonicalPath !== rootReal && !canonicalPath.startsWith(rootReal + path.sep)) {
    throw new Error(`WORKSPACE_ESCAPE_BLOCKED: Path "${relOrAbsPath}" escapes authorized workspace`);
  }

  const relPath = path.relative(rootReal, canonicalPath).replace(/\\/g, '/') || '.';
  return { canonicalPath, relPath };
}

function assertNotSensitiveWorkspacePath(relPath: string): void {
  const cleanRel = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const base = path.posix.basename(cleanRel);
  if (SENSITIVE_BASENAME_RE.test(base) || SENSITIVE_PATH_SEGMENT_RE.test(cleanRel)) {
    throw new Error(`SENSITIVE_FILE_BLOCKED: Access to "${relPath}" is restricted for security`);
  }
}

export function applySearchReplaceEdit(
  originalContent: string,
  oldText: string,
  newText: string,
  replaceAll = false
): { updatedContent: string; replacements: number; lineNumber: number } {
  if (!oldText) {
    throw new Error('EDIT_INVALID_TARGET: oldText cannot be empty.');
  }
  const eol = originalContent.includes('\r\n') ? '\r\n' : '\n';
  const normalizedOld = oldText.includes('\r\n') !== (eol === '\r\n')
    ? oldText.replace(/\r?\n/g, eol)
    : oldText;
  const normalizedNew = newText.includes('\r\n') !== (eol === '\r\n')
    ? newText.replace(/\r?\n/g, eol)
    : newText;

  const findExactOccurrences = (hay: string, needle: string): number[] => {
    const offsets: number[] = [];
    let pos = 0;
    while (pos <= hay.length) {
      const idx = hay.indexOf(needle, pos);
      if (idx === -1) break;
      offsets.push(idx);
      pos = idx + Math.max(1, needle.length);
    }
    return offsets;
  };

  let needle = normalizedOld;
  let replacement = normalizedNew;
  let offsets = findExactOccurrences(originalContent, needle);
  if (offsets.length === 0 && needle !== oldText) {
    needle = oldText;
    replacement = newText;
    offsets = findExactOccurrences(originalContent, needle);
  }

  // Fallback: unique trimmed-line block match (preserves surrounding content even with minor trailing whitespace variance)
  if (offsets.length === 0) {
    const fileLines = originalContent.split(/\r?\n/);
    const oldLines = oldText.split(/\r?\n/);
    if (oldLines.length > 0 && oldLines.length <= fileLines.length) {
      const matchedLineIndices: number[] = [];
      for (let i = 0; i <= fileLines.length - oldLines.length; i++) {
        let allMatch = true;
        for (let j = 0; j < oldLines.length; j++) {
          if (fileLines[i + j].trim() !== oldLines[j].trim()) {
            allMatch = false;
            break;
          }
        }
        if (allMatch) {
          matchedLineIndices.push(i);
        }
      }
      if (matchedLineIndices.length === 1) {
        const startIdx = matchedLineIndices[0];
        const newLines = newText.split(/\r?\n/);
        const nextLines = [
          ...fileLines.slice(0, startIdx),
          ...newLines,
          ...fileLines.slice(startIdx + oldLines.length),
        ];
        return {
          updatedContent: nextLines.join(eol),
          replacements: 1,
          lineNumber: startIdx + 1,
        };
      }
      if (matchedLineIndices.length > 1 && !replaceAll) {
        const lineList = matchedLineIndices.slice(0, 6).map((idx) => idx + 1).join(', ');
        throw new Error(
          `EDIT_AMBIGUOUS: Found ${matchedLineIndices.length} matches (lines ${lineList}). Include more surrounding lines or set replaceAll: true.`
        );
      }
      if (matchedLineIndices.length > 1 && replaceAll) {
        const newLines = newText.split(/\r?\n/);
        const rebuilt: string[] = [];
        let cursor = 0;
        for (const startIdx of matchedLineIndices) {
          if (startIdx < cursor) continue;
          rebuilt.push(...fileLines.slice(cursor, startIdx), ...newLines);
          cursor = startIdx + oldLines.length;
        }
        rebuilt.push(...fileLines.slice(cursor));
        return {
          updatedContent: rebuilt.join(eol),
          replacements: matchedLineIndices.length,
          lineNumber: matchedLineIndices[0] + 1,
        };
      }
    }
    throw new Error('EDIT_NOT_FOUND: Target "oldText" was not found in the file.');
  }

  if (offsets.length > 1 && !replaceAll) {
    const lineList = offsets
      .slice(0, 6)
      .map((off) => originalContent.slice(0, off).split(/\r?\n/).length)
      .join(', ');
    throw new Error(
      `EDIT_AMBIGUOUS: Found ${offsets.length} matches for "oldText" (lines ${lineList}). Include more surrounding lines or set replaceAll: true.`
    );
  }

  const firstLineNumber = originalContent.slice(0, offsets[0]).split(/\r?\n/).length;
  if (!replaceAll) {
    const idx = offsets[0];
    return {
      updatedContent: originalContent.slice(0, idx) + replacement + originalContent.slice(idx + needle.length),
      replacements: 1,
      lineNumber: firstLineNumber,
    };
  }

  return {
    updatedContent: originalContent.split(needle).join(replacement),
    replacements: offsets.length,
    lineNumber: firstLineNumber,
  };
}

export class WorkspaceManager {
  private runDiffs = new Map<string, WorkspaceDiffEntry[]>();
  private rollbackSnapshots = new Map<string, WorkspaceRollbackSnapshot>();
  private runSnapshotIds = new Map<string, string[]>();

  private mapRow(row: any): WorkspaceInfo {
    const rootPath = String(row.root_path);
    const entryType: 'directory' | 'file' = row.entry_type === 'file' ? 'file' : 'directory';
    let settings: WorkspaceInfo['settings'] = undefined;
    try {
      const parsed = JSON.parse(String(row.settings_json || '{}'));
      if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
        settings = parsed;
      }
    } catch {}
    return {
      id: String(row.id),
      name: String(row.name),
      rootPath,
      entryType,
      isActive: Boolean(row.is_active),
      selectedForTask: Boolean(row.selected_for_task),
      readOnly: Boolean(row.read_only),
      exists: fs.existsSync(rootPath),
      ...(settings ? { settings } : {}),
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at),
    };
  }

  public listWorkspaces(): WorkspaceInfo[] {
    const db = storageDb.getDatabase();
    const rows = db
      .prepare(
        `SELECT id, name, root_path, entry_type, is_active, selected_for_task, read_only, settings_json, created_at, updated_at
         FROM workspaces ORDER BY is_active DESC, selected_for_task DESC, updated_at DESC`
      )
      .all();
    return rows.map((r) => this.mapRow(r));
  }

  public getWorkspace(id: string): WorkspaceInfo | null {
    const db = storageDb.getDatabase();
    const row = db
      .prepare(
        `SELECT id, name, root_path, entry_type, is_active, selected_for_task, read_only, settings_json, created_at, updated_at
         FROM workspaces WHERE id = ?`
      )
      .get(id);
    return row ? this.mapRow(row) : null;
  }

  public getActiveWorkspace(): WorkspaceInfo | null {
    const db = storageDb.getDatabase();
    const row = db
      .prepare(
        `SELECT id, name, root_path, entry_type, is_active, selected_for_task, read_only, settings_json, created_at, updated_at
         FROM workspaces WHERE is_active = 1 ORDER BY updated_at DESC LIMIT 1`
      )
      .get();
    return row ? this.mapRow(row) : null;
  }

  public getSelectedWorkspaces(): WorkspaceInfo[] {
    const all = this.listWorkspaces();
    const selected = all.filter((w) => w.selectedForTask || w.isActive);
    return selected;
  }

  public setWorkspaceSelection(selectedIds: string[], primaryWorkspaceId?: string): WorkspaceInfo[] {
    const db = storageDb.getDatabase();
    const validSet = new Set(selectedIds.filter((s) => typeof s === 'string' && s.trim()));
    const all = this.listWorkspaces();
    const primaryValid =
      typeof primaryWorkspaceId === 'string' && primaryWorkspaceId.trim() && all.some((w) => w.id === primaryWorkspaceId.trim())
        ? primaryWorkspaceId.trim()
        : undefined;
    if (primaryValid) validSet.add(primaryValid);
    const now = Date.now();
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const w of all) {
        const isSel = validSet.has(w.id) ? 1 : 0;
        if (primaryValid) {
          const isPrim = w.id === primaryValid ? 1 : 0;
          db.prepare(`UPDATE workspaces SET selected_for_task = ?, is_active = ?, updated_at = ? WHERE id = ?`).run(
            isSel,
            isPrim,
            now,
            w.id
          );
        } else {
          db.prepare(`UPDATE workspaces SET selected_for_task = ?, updated_at = ? WHERE id = ?`).run(
            isSel,
            now,
            w.id
          );
        }
      }
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {}
      throw err;
    }
    return this.listWorkspaces();
  }

  public registerWorkspace(input: {
    name?: string;
    rootPath: string;
    readOnly?: boolean;
    activate?: boolean;
    selectedForTask?: boolean;
    settings?: WorkspaceInfo['settings'];
  }): WorkspaceInfo {
    const rawRoot = String(input.rootPath || '').trim();
    if (!rawRoot || rawRoot.includes('\0')) {
      throw new Error('Workspace rootPath is required');
    }
    const resolved = path.resolve(rawRoot);
    if (!fs.existsSync(resolved)) {
      throw new Error(`Workspace path does not exist: ${resolved}`);
    }
    const stat = fs.statSync(resolved);
    if (!stat.isDirectory() && !stat.isFile()) {
      throw new Error(`Workspace path must be a directory or regular file: ${resolved}`);
    }
    const entryType: 'directory' | 'file' = stat.isFile() ? 'file' : 'directory';
    const canonicalRoot = fs.realpathSync(resolved);
    if (FORBIDDEN_WORKSPACE_ROOTS.has(canonicalRoot)) {
      throw new Error(`System root directory "${canonicalRoot}" cannot be registered as a workspace`);
    }
    assertNotSensitiveWorkspacePath(canonicalRoot);

    const db = storageDb.getDatabase();
    const now = Date.now();
    const existing = db
      .prepare(
        `SELECT id, name, root_path, entry_type, is_active, selected_for_task, read_only, settings_json, created_at, updated_at
         FROM workspaces WHERE root_path = ?`
      )
      .get(canonicalRoot);

    const activate = input.activate !== false;
    if (activate) {
      db.prepare(`UPDATE workspaces SET is_active = 0`).run();
    }

    if (existing) {
      const nextName = input.name?.trim() || String(existing.name);
      const nextRo = input.readOnly !== undefined ? (input.readOnly ? 1 : 0) : Number(existing.read_only);
      const nextActive = activate ? 1 : Number(existing.is_active);
      const nextSelected =
        input.selectedForTask !== undefined
          ? input.selectedForTask ? 1 : 0
          : activate ? 1 : Number(existing.selected_for_task);
      const nextSettings = input.settings ? JSON.stringify(input.settings) : String(existing.settings_json || '{}');
      db.prepare(
        `UPDATE workspaces SET name = ?, entry_type = ?, is_active = ?, selected_for_task = ?, read_only = ?, settings_json = ?, updated_at = ? WHERE id = ?`
      ).run(nextName, entryType, nextActive, nextSelected, nextRo, nextSettings, now, existing.id);
      return this.getWorkspace(String(existing.id))!;
    }

    const id = `ws_${randomUUID().slice(0, 12)}`;
    const name = input.name?.trim() || path.basename(canonicalRoot) || 'Workspace';
    const selectedFlag = input.selectedForTask !== undefined ? (input.selectedForTask ? 1 : 0) : (activate ? 1 : 1);
    db.prepare(
      `INSERT INTO workspaces (id, name, root_path, entry_type, is_active, selected_for_task, read_only, settings_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      name,
      canonicalRoot,
      entryType,
      activate ? 1 : 0,
      selectedFlag,
      input.readOnly ? 1 : 0,
      JSON.stringify(input.settings || {}),
      now,
      now
    );

    return this.getWorkspace(id)!;
  }

  public updateWorkspace(
    id: string,
    patch: {
      name?: string;
      readOnly?: boolean;
      isActive?: boolean;
      selectedForTask?: boolean;
      settings?: WorkspaceInfo['settings'];
    }
  ): WorkspaceInfo | null {
    const existing = this.getWorkspace(id);
    if (!existing) return null;
    const db = storageDb.getDatabase();
    const now = Date.now();
    if (patch.isActive) {
      db.prepare(`UPDATE workspaces SET is_active = 0`).run();
    }
    const nextName = typeof patch.name === 'string' && patch.name.trim() ? patch.name.trim() : existing.name;
    const nextRo = typeof patch.readOnly === 'boolean' ? patch.readOnly : existing.readOnly;
    const nextActive = typeof patch.isActive === 'boolean' ? patch.isActive : existing.isActive;
    const nextSelected =
      typeof patch.selectedForTask === 'boolean' ? patch.selectedForTask : Boolean(existing.selectedForTask);
    const nextSettings =
      patch.settings !== undefined ? { ...(existing.settings || {}), ...patch.settings } : existing.settings || {};

    db.prepare(
      `UPDATE workspaces SET name = ?, read_only = ?, is_active = ?, selected_for_task = ?, settings_json = ?, updated_at = ? WHERE id = ?`
    ).run(nextName, nextRo ? 1 : 0, nextActive ? 1 : 0, nextSelected ? 1 : 0, JSON.stringify(nextSettings), now, id);
    return this.getWorkspace(id);
  }

  public deleteWorkspace(id: string): boolean {
    const db = storageDb.getDatabase();
    const info = db.prepare(`DELETE FROM workspaces WHERE id = ?`).run(id);
    return info.changes > 0;
  }

  public resolvePath(workspaceId: string, relOrAbsPath: string): {
    workspace: WorkspaceInfo;
    rootReal: string;
    canonicalPath: string;
    relPath: string;
  } {
    const ws = this.getWorkspace(workspaceId);
    if (!ws) {
      throw new Error(`WORKSPACE_NOT_FOUND: Workspace "${workspaceId}" not found`);
    }
    if (!fs.existsSync(ws.rootPath)) {
      throw new Error(`WORKSPACE_MISSING: Workspace root "${ws.rootPath}" does not exist on disk`);
    }
    const rootReal = fs.realpathSync(ws.rootPath);
    if (ws.entryType === 'file' || fs.statSync(rootReal).isFile()) {
      const base = path.basename(rootReal);
      const reqTrim = String(relOrAbsPath || '').trim();
      if (!reqTrim || reqTrim === '.' || reqTrim === base || path.resolve(reqTrim) === rootReal) {
        assertNotSensitiveWorkspacePath(base);
        return { workspace: ws, rootReal, canonicalPath: rootReal, relPath: base };
      }
      throw new Error(`WORKSPACE_ESCAPE_BLOCKED: Path "${relOrAbsPath}" is outside single-file workspace "${base}"`);
    }
    const resolved = resolveCanonicalTargetPath(rootReal, relOrAbsPath);
    assertNotSensitiveWorkspacePath(resolved.relPath);
    return { workspace: ws, rootReal, ...resolved };
  }

  public listFiles(
    workspaceId: string,
    options: { subPath?: string; query?: string; maxEntries?: number; includeHidden?: boolean } = {}
  ): Array<{ path: string; type: 'file' | 'dir'; sizeBytes: number }> {
    const ws = this.getWorkspace(workspaceId);
    if (!ws) throw new Error(`WORKSPACE_NOT_FOUND: Workspace "${workspaceId}" not found`);
    if (ws.entryType === 'file' || (fs.existsSync(ws.rootPath) && fs.statSync(ws.rootPath).isFile())) {
      const base = path.basename(ws.rootPath);
      const q = (options.query || '').trim().toLowerCase();
      if (q && !base.toLowerCase().includes(q)) return [];
      const sizeBytes = fs.existsSync(ws.rootPath) ? fs.statSync(ws.rootPath).size : 0;
      return [{ path: base, type: 'file', sizeBytes }];
    }

    const { rootReal, canonicalPath } = this.resolvePath(workspaceId, options.subPath || '.');
    if (!fs.existsSync(canonicalPath) || !fs.statSync(canonicalPath).isDirectory()) {
      throw new Error(`Directory not found: ${options.subPath || '.'}`);
    }
    const maxEntries = Math.min(1000, Math.max(10, options.maxEntries || 500));
    const q = (options.query || '').trim().toLowerCase();
    const includeHidden = options.includeHidden ?? (ws.settings?.allowHiddenFiles !== false);
    const results: Array<{ path: string; type: 'file' | 'dir'; sizeBytes: number }> = [];

    const walk = (dir: string, depth: number) => {
      if (results.length >= maxEntries || depth > 8) return;
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      entries.sort((a, b) => a.name.localeCompare(b.name));
      for (const ent of entries) {
        if (results.length >= maxEntries) break;
        if (ent.isSymbolicLink()) continue; // Never follow symlinks when enumerating workspace files
        if (!includeHidden && ent.name.startsWith('.') && ent.name !== '.env.example') continue;
        if (ent.isDirectory() && SKIP_DIRS.has(ent.name)) continue;

        const full = path.join(dir, ent.name);
        const rel = path.relative(rootReal, full).replace(/\\/g, '/');
        if (SENSITIVE_BASENAME_RE.test(ent.name) || SENSITIVE_PATH_SEGMENT_RE.test(rel)) continue;

        if (ent.isDirectory()) {
          if (!q || rel.toLowerCase().includes(q)) {
            results.push({ path: rel, type: 'dir', sizeBytes: 0 });
          }
          walk(full, depth + 1);
        } else if (ent.isFile()) {
          if (!q || rel.toLowerCase().includes(q)) {
            let sizeBytes = 0;
            try {
              sizeBytes = fs.statSync(full).size;
            } catch {}
            results.push({ path: rel, type: 'file', sizeBytes });
          }
        }
      }
    };

    walk(canonicalPath, 0);
    return results;
  }

  public searchFiles(
    workspaceId: string,
    query: string,
    options: { subPath?: string; regex?: boolean; maxMatches?: number } = {}
  ): Array<{ path: string; line: number; text: string }> {
    const cleanQ = String(query || '').trim();
    if (!cleanQ) throw new Error('Search query cannot be empty');
    const maxMatches = Math.min(120, Math.max(1, options.maxMatches || 60));
    const files = this.listFiles(workspaceId, { subPath: options.subPath, maxEntries: 600 }).filter(
      (f) => f.type === 'file' && f.sizeBytes <= 1024 * 1024
    );

    const matcher = options.regex ? compileSafeSearchRegex(cleanQ, 'i') : null;
    const lowerQ = cleanQ.toLowerCase();
    const matches: Array<{ path: string; line: number; text: string }> = [];
    const { workspace, rootReal } = this.resolvePath(workspaceId, '.');

    for (const f of files) {
      if (matches.length >= maxMatches) break;
      const full = workspace.entryType === 'file' ? rootReal : path.join(rootReal, f.path);
      try {
        const buf = fs.readFileSync(full);
        if (buf.includes(0)) continue; // Skip binary files
        const lines = buf.toString('utf8').split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
          const lineText = lines[i];
          const hit = matcher ? matcher.test(lineText) : lineText.toLowerCase().includes(lowerQ);
          if (hit) {
            matches.push({
              path: f.path,
              line: i + 1,
              text: lineText.slice(0, 240),
            });
            if (matches.length >= maxMatches) break;
          }
        }
      } catch {}
    }

    return matches;
  }

  public readFile(
    workspaceId: string,
    relOrAbsPath: string,
    startLine = 1,
    endLine?: number,
    options?: { maxLines?: number; maxBytes?: number; viewerMode?: boolean }
  ): {
    path: string;
    content: string;
    lines: Array<{ lineNumber: number; text: string }>;
    sha256: string;
    totalLines: number;
    startLine: number;
    endLine: number;
    nextStartLine: number | null;
    hasMore: boolean;
    truncated: boolean;
    sizeBytes: number;
    totalBytes: number;
    byteOffset: number;
    bytesRead: number;
    encoding: 'utf-8' | 'binary';
    isBinary: boolean;
  } {
    const { canonicalPath, relPath } = this.resolvePath(workspaceId, relOrAbsPath);
    if (!fs.existsSync(canonicalPath)) {
      throw new Error(`FILE_NOT_FOUND: "${relPath}" does not exist`);
    }
    const stat = fs.statSync(canonicalPath);
    if (!stat.isFile()) {
      throw new Error(`FILE_NOT_FOUND: "${relPath}" is not a regular file`);
    }
    const chunked = filesystemService.readChunkedTextFile(canonicalPath, stat.size, {
      startLine,
      endLine,
      maxLines: options?.maxLines ?? 300,
      maxBytes: options?.maxBytes,
      viewerMode: options?.viewerMode,
    });
    return {
      path: relPath,
      ...chunked,
    };
  }

  private recordChange(
    workspaceId: string,
    relPath: string,
    previousContent: string | null,
    nextContent: string,
    runId?: string
  ): { snapshotId: string; diffEntry: WorkspaceDiffEntry } {
    const prevText = previousContent ?? '';
    const diffText = createTwoFilesPatch(`a/${relPath}`, `b/${relPath}`, prevText, nextContent, '', '', {
      context: 3,
    });
    const { additions, deletions } = countDiffLines(diffText);
    const newSha = sha256Text(nextContent);
    const prevSha = previousContent !== null ? sha256Text(previousContent) : null;
    const snapshotId = `snap_${randomUUID().slice(0, 10)}`;
    const now = Date.now();
    const effectiveRunId = runId || 'manual';

    const snapshot: WorkspaceRollbackSnapshot = {
      snapshotId,
      runId: effectiveRunId,
      workspaceId,
      relPath,
      existedBefore: previousContent !== null,
      previousContent,
      previousSha256: prevSha,
      newSha256: newSha,
      diffText,
      additions,
      deletions,
      createdAt: now,
    };
    this.rollbackSnapshots.set(snapshotId, snapshot);

    const list = this.runSnapshotIds.get(effectiveRunId) || [];
    list.push(snapshotId);
    this.runSnapshotIds.set(effectiveRunId, list);

    const diffEntry: WorkspaceDiffEntry = {
      path: relPath,
      action: previousContent === null ? 'created' : 'modified',
      diff: diffText,
      additions,
      deletions,
      snapshotId,
      timestamp: now,
    };
    const existingDiffs = this.runDiffs.get(effectiveRunId) || [];
    const idx = existingDiffs.findIndex((d) => d.path === relPath);
    if (idx >= 0) existingDiffs[idx] = diffEntry;
    else existingDiffs.push(diffEntry);
    this.runDiffs.set(effectiveRunId, existingDiffs);

    return { snapshotId, diffEntry };
  }

  public writeFile(
    workspaceId: string,
    relOrAbsPath: string,
    content: string,
    options: { expectedSha256?: string; runId?: string } = {}
  ): {
    path: string;
    action: 'created' | 'modified';
    sha256: string;
    snapshotId: string;
    diff: string;
    additions: number;
    deletions: number;
  } {
    assertSandboxMutationAllowedSync('workspace_write_file');
    const { workspace, canonicalPath, relPath } = this.resolvePath(workspaceId, relOrAbsPath);
    if (workspace.readOnly) {
      throw new Error(`WORKSPACE_READ_ONLY: Workspace "${workspace.name}" is read-only`);
    }

    let previousContent: string | null = null;
    if (fs.existsSync(canonicalPath)) {
      if (!fs.statSync(canonicalPath).isFile()) {
        throw new Error(`Target "${relPath}" exists and is not a regular file`);
      }
      previousContent = fs.readFileSync(canonicalPath, 'utf8');
      if (options.expectedSha256 && sha256Text(previousContent) !== options.expectedSha256) {
        throw new Error(
          `CONFLICT_SHA256: "${relPath}" changed on disk since last read (expected ${options.expectedSha256.slice(0, 8)})`
        );
      }
    }

    fs.mkdirSync(path.dirname(canonicalPath), { recursive: true });
    fs.writeFileSync(canonicalPath, content, 'utf8');

    const { snapshotId, diffEntry } = this.recordChange(
      workspaceId,
      relPath,
      previousContent,
      content,
      options.runId
    );

    return {
      path: relPath,
      action: previousContent === null ? 'created' : 'modified',
      sha256: sha256Text(content),
      snapshotId,
      diff: diffEntry.diff,
      additions: diffEntry.additions,
      deletions: diffEntry.deletions,
    };
  }

  public applyUnifiedPatch(
    workspaceId: string,
    relOrAbsPath: string,
    unifiedPatch: string,
    options: { expectedSha256?: string; runId?: string } = {}
  ): {
    path: string;
    sha256: string;
    snapshotId: string;
    diff: string;
    additions: number;
    deletions: number;
  } {
    assertSandboxMutationAllowedSync('workspace_apply_patch');
    const { workspace, canonicalPath, relPath } = this.resolvePath(workspaceId, relOrAbsPath);
    if (workspace.readOnly) {
      throw new Error(`WORKSPACE_READ_ONLY: Workspace "${workspace.name}" is read-only`);
    }
    if (!fs.existsSync(canonicalPath) || !fs.statSync(canonicalPath).isFile()) {
      throw new Error(`FILE_NOT_FOUND: Cannot patch "${relPath}" because it does not exist`);
    }
    const previousContent = fs.readFileSync(canonicalPath, 'utf8');
    if (options.expectedSha256 && sha256Text(previousContent) !== options.expectedSha256) {
      throw new Error(
        `CONFLICT_SHA256: "${relPath}" changed on disk since last read`
      );
    }

    const patched = applyPatch(previousContent, unifiedPatch);
    if (patched === false) {
      throw new Error(`PATCH_FAILED: Unified diff could not be cleanly applied to "${relPath}"`);
    }

    fs.writeFileSync(canonicalPath, patched, 'utf8');
    const { snapshotId, diffEntry } = this.recordChange(
      workspaceId,
      relPath,
      previousContent,
      patched,
      options.runId
    );
    return {
      path: relPath,
      sha256: sha256Text(patched),
      snapshotId,
      diff: diffEntry.diff,
      additions: diffEntry.additions,
      deletions: diffEntry.deletions,
    };
  }

  public editFile(
    workspaceId: string,
    relOrAbsPath: string,
    options: {
      oldText: string;
      newText: string;
      replaceAll?: boolean;
      expectedSha256?: string;
      runId?: string;
    }
  ): {
    path: string;
    sha256: string;
    snapshotId: string;
    diff: string;
    additions: number;
    deletions: number;
    replacements: number;
    lineNumber: number;
  } {
    assertSandboxMutationAllowedSync('workspace_edit_file');
    const { workspace, canonicalPath, relPath } = this.resolvePath(workspaceId, relOrAbsPath);
    if (workspace.readOnly) {
      throw new Error(`WORKSPACE_READ_ONLY: Workspace "${workspace.name}" is read-only`);
    }
    if (!fs.existsSync(canonicalPath) || !fs.statSync(canonicalPath).isFile()) {
      throw new Error(`FILE_NOT_FOUND: Cannot edit "${relPath}" because it does not exist`);
    }
    const previousContent = fs.readFileSync(canonicalPath, 'utf8');
    if (options.expectedSha256 && sha256Text(previousContent) !== options.expectedSha256) {
      throw new Error(
        `CONFLICT_SHA256: "${relPath}" changed on disk since last read`
      );
    }

    const { updatedContent, replacements, lineNumber } = applySearchReplaceEdit(
      previousContent,
      options.oldText,
      options.newText,
      Boolean(options.replaceAll)
    );

    fs.writeFileSync(canonicalPath, updatedContent, 'utf8');
    const { snapshotId, diffEntry } = this.recordChange(
      workspaceId,
      relPath,
      previousContent,
      updatedContent,
      options.runId
    );
    return {
      path: relPath,
      sha256: sha256Text(updatedContent),
      snapshotId,
      diff: diffEntry.diff,
      additions: diffEntry.additions,
      deletions: diffEntry.deletions,
      replacements,
      lineNumber,
    };
  }

  public previewPatchDiff(
    workspaceId: string,
    relOrAbsPath: string,
    newContentOrPatch: string,
    mode: 'write' | 'patch' | 'edit',
    editOpts?: { oldText: string; newText: string; replaceAll?: boolean }
  ): string {
    try {
      const { canonicalPath, relPath } = this.resolvePath(workspaceId, relOrAbsPath);
      const prev = fs.existsSync(canonicalPath) && fs.statSync(canonicalPath).isFile()
        ? fs.readFileSync(canonicalPath, 'utf8')
        : '';
      let next = newContentOrPatch;
      if (mode === 'patch') {
        next = applyPatch(prev, newContentOrPatch) || newContentOrPatch;
      } else if (mode === 'edit' && editOpts) {
        next = applySearchReplaceEdit(prev, editOpts.oldText, editOpts.newText, Boolean(editOpts.replaceAll)).updatedContent;
      }
      return createTwoFilesPatch(`a/${relPath}`, `b/${relPath}`, prev, String(next), '', '', { context: 3 });
    } catch {
      return '';
    }
  }

  public rollbackSnapshot(snapshotId: string): { ok: boolean; path?: string; message: string } {
    assertSandboxMutationAllowedSync('workspace_rollback');
    const snap = this.rollbackSnapshots.get(snapshotId);
    if (!snap) {
      return { ok: false, message: `Rollback snapshot "${snapshotId}" not found` };
    }
    const { workspace, canonicalPath, relPath } = this.resolvePath(snap.workspaceId, snap.relPath);
    if (workspace.readOnly) {
      return { ok: false, message: `Workspace "${workspace.name}" is read-only` };
    }

    if (!snap.existedBefore || snap.previousContent === null) {
      if (fs.existsSync(canonicalPath)) {
        fs.unlinkSync(canonicalPath);
      }
      return { ok: true, path: relPath, message: `Removed newly created file ${relPath}` };
    }

    fs.mkdirSync(path.dirname(canonicalPath), { recursive: true });
    fs.writeFileSync(canonicalPath, snap.previousContent, 'utf8');
    return { ok: true, path: relPath, message: `Restored ${relPath} to pre-edit snapshot` };
  }

  public rollbackRun(runId: string): { restored: string[]; errors: string[] } {
    assertSandboxMutationAllowedSync('workspace_rollback_run');
    const ids = [...(this.runSnapshotIds.get(runId) || [])].reverse();
    const restored: string[] = [];
    const errors: string[] = [];
    for (const id of ids) {
      try {
        const res = this.rollbackSnapshot(id);
        if (res.ok && res.path) restored.push(res.path);
        else if (!res.ok) errors.push(res.message);
      } catch (e: any) {
        errors.push(e?.message || `Failed to rollback ${id}`);
      }
    }
    this.runDiffs.delete(runId);
    this.runSnapshotIds.delete(runId);
    return { restored, errors };
  }

  public getRunDiffs(runId: string): WorkspaceDiffEntry[] {
    return [...(this.runDiffs.get(runId) || [])];
  }

  public async gitStatus(workspaceId: string): Promise<{ ok: boolean; output: string }> {
    const { rootReal } = this.resolvePath(workspaceId, '.');
    try {
      const { stdout, stderr } = await execFileAsync('git', ['status', '--short', '--branch'], {
        cwd: rootReal,
        timeout: 5000,
      });
      return { ok: true, output: String(stdout || stderr || '').trim() || 'Clean working tree' };
    } catch (e: any) {
      return { ok: false, output: e?.stderr || e?.message || 'Not a git repository or git unavailable' };
    }
  }

  public async gitDiff(workspaceId: string, relPath?: string): Promise<{ ok: boolean; output: string }> {
    const { rootReal, relPath: safeRel } = this.resolvePath(workspaceId, relPath || '.');
    const args = ['diff', '--no-color'];
    if (safeRel && safeRel !== '.') args.push('--', safeRel);
    try {
      const { stdout, stderr } = await execFileAsync('git', args, {
        cwd: rootReal,
        timeout: 6000,
        maxBuffer: 1024 * 1024,
      });
      return {
        ok: true,
        output: String(stdout || stderr || '').slice(0, 64 * 1024) || '(no unstaged git diff)',
      };
    } catch (e: any) {
      return { ok: false, output: e?.stderr || e?.message || 'git diff failed' };
    }
  }
}

export const workspaceManager = new WorkspaceManager();
