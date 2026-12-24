import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { applyPatch, createTwoFilesPatch } from 'diff';
import { assertSandboxMutationAllowedSync } from './executionService';
import type {
  FsEntryItem,
  FsListResult,
  FsReadResult,
  WorkspaceDiffEntry,
} from '../../src/types';

export const SENSITIVE_BASENAME_RE =
  /^(?:\.env(?:\.(?!example$|sample$|template$).*)?|.*\.pem|.*\.key|.*\.p12|.*\.pfx|.*\.jks|id_rsa.*|id_dsa.*|id_ed25519.*|id_ecdsa.*|authorized_keys|known_hosts|\.git-credentials|\.netrc|\.npmrc|\.pypirc|lorph\.db(?:-shm|-wal|-journal)?|master\.key)$/i;

export const SENSITIVE_PATH_SEGMENT_RE =
  /(?:^|\/)(?:\.ssh|\.gnupg|\.docker|\.kube|lorph\.db(?:\.bak[^/]*)?)(?:\/|$)/i;

const PROTECTED_SYSTEM_WRITE_PREFIXES = [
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
];

const VIRTUAL_FS_PREFIXES = ['/proc', '/sys', '/dev'];

const DEFAULT_CACHE_TTL_MS = 5000;

interface CachedDirListing {
  entries: FsEntryItem[];
  cachedAt: number;
  includeHidden: boolean;
}

export interface ExternalRollbackSnapshot {
  snapshotId: string;
  runId: string;
  filePath: string;
  existedBefore: boolean;
  previousContent: string | null;
  newSha256: string;
  diffText: string;
  additions: number;
  deletions: number;
  createdAt: number;
}

function sha256Text(text: string): string {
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

export function isSensitivePath(targetPath: string): boolean {
  const normalized = targetPath.replace(/\\/g, '/');
  const base = path.posix.basename(normalized);
  if (SENSITIVE_BASENAME_RE.test(base) || SENSITIVE_PATH_SEGMENT_RE.test(normalized)) {
    return true;
  }
  if (/^\/etc\/(?:shadow|gshadow|sudoers(?:\.d\/.*)?)$/i.test(normalized)) {
    return true;
  }
  return false;
}

const NESTED_QUANTIFIER_RE = /\((?:[^()\\]|\\.)*[+*][^()]*\)[+*{]/;
const ADJACENT_QUANTIFIER_RE = /(?:[+*]|\{\d+,?\d*\})\s*[+*?]/;

export function compileSafeSearchRegex(pattern: string, flags = 'i'): RegExp {
  const clean = String(pattern || '');
  if (!clean) {
    throw new Error('INVALID_REGEX: Search pattern cannot be empty');
  }
  if (clean.length > 200) {
    throw new Error('REGEX_TOO_LONG: Regular expression search pattern must be <= 200 characters');
  }
  if (NESTED_QUANTIFIER_RE.test(clean) || ADJACENT_QUANTIFIER_RE.test(clean)) {
    throw new Error('UNSAFE_REGEX: Nested or stacked quantifiers in regular expression are blocked');
  }
  try {
    return new RegExp(clean, flags);
  } catch (err: any) {
    throw new Error(`INVALID_REGEX: ${err?.message || 'Invalid regular expression'}`);
  }
}

function expandHome(inputPath: string): string {
  const trimmed = String(inputPath || '').trim();
  if (!trimmed || trimmed === '~') return os.homedir();
  if (trimmed.startsWith('~/') || trimmed.startsWith('~\\')) {
    return path.join(os.homedir(), trimmed.slice(2));
  }
  return trimmed;
}

function isVirtualFsPath(p: string): boolean {
  return VIRTUAL_FS_PREFIXES.some((prefix) => p === prefix || p.startsWith(`${prefix}/`));
}

function canAccessMode(targetPath: string, mode: number): boolean {
  try {
    fs.accessSync(targetPath, mode);
    return true;
  } catch {
    return false;
  }
}

function safeExtension(name: string): string {
  const ext = path.extname(name).toLowerCase();
  return ext.startsWith('.') ? ext.slice(1) : ext;
}

function validateExternalWritePath(targetPath: string): string {
  if (!targetPath || typeof targetPath !== 'string' || targetPath.includes('\0')) {
    throw new Error('INVALID_PATH: Path must be a non-empty string without null bytes');
  }
  const expanded = expandHome(targetPath);
  const candidate = path.resolve(expanded);

  // Walk upward to resolve symlinks on deepest existing ancestor
  const trailing: string[] = [];
  let cursor = candidate;
  while (!fs.existsSync(cursor)) {
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    trailing.unshift(path.basename(cursor));
    cursor = parent;
  }

  let existingReal = cursor;
  try {
    existingReal = fs.realpathSync(cursor);
  } catch {
    throw new Error(`PATH_RESOLUTION_FAILED: Cannot resolve ancestor directory for "${targetPath}"`);
  }

  const canonical = trailing.length > 0 ? path.join(existingReal, ...trailing) : existingReal;

  if (canonical === '/') {
    throw new Error('PROTECTED_SYSTEM_PATH: Cannot directly overwrite "/"');
  }
  if (isSensitivePath(canonical)) {
    throw new Error(`SENSITIVE_FILE_BLOCKED: Writing to sensitive path "${canonical}" is prohibited.`);
  }
  for (const sysPrefix of PROTECTED_SYSTEM_WRITE_PREFIXES) {
    if (canonical === sysPrefix || canonical.startsWith(`${sysPrefix}/`)) {
      throw new Error(
        `PROTECTED_SYSTEM_PATH: Direct modification of system directory "${sysPrefix}" is blocked for standard file tools.`
      );
    }
  }
  return canonical;
}

export class FilesystemService {
  private dirCache = new Map<string, CachedDirListing>();
  private externalDiffs = new Map<string, WorkspaceDiffEntry[]>();
  private externalSnapshots = new Map<string, ExternalRollbackSnapshot>();

  public getDefaultRoots(): Array<{ label: string; path: string; exists: boolean; readable: boolean }> {
    const home = os.homedir();
    const candidates = [
      { label: 'Home (~)', path: home },
      { label: 'Desktop', path: path.join(home, 'Desktop') },
      { label: 'Root (/)', path: '/' },
      { label: '/home', path: '/home' },
      { label: '/tmp', path: '/tmp' },
      { label: '/opt', path: '/opt' },
      { label: '/var', path: '/var' },
      { label: '/usr', path: '/usr' },
    ];
    const seen = new Set<string>();
    const out: Array<{ label: string; path: string; exists: boolean; readable: boolean }> = [];
    for (const c of candidates) {
      const resolved = path.resolve(c.path);
      if (seen.has(resolved)) continue;
      seen.add(resolved);
      const exists = fs.existsSync(resolved);
      const readable = exists ? canAccessMode(resolved, fs.constants.R_OK) : false;
      out.push({ label: c.label, path: resolved, exists, readable });
    }
    return out;
  }

  public listDirectory(options: {
    dirPath?: string;
    includeHidden?: boolean;
    query?: string;
    cursor?: number;
    limit?: number;
    baseRootForRel?: string;
    signal?: AbortSignal;
  } = {}): FsListResult {
    if (options.signal?.aborted) {
      throw new Error('FS_ABORTED');
    }

    const rawPath = options.dirPath?.trim() ? expandHome(options.dirPath) : os.homedir();
    if (rawPath.includes('\0')) {
      throw new Error('INVALID_PATH: Null byte in path');
    }
    const targetPath = path.resolve(rawPath);
    const includeHidden = Boolean(options.includeHidden);

    let stat: fs.Stats;
    try {
      stat = fs.statSync(targetPath);
    } catch (err: any) {
      if (err?.code === 'ENOENT') {
        throw new Error(`PATH_NOT_FOUND: Path does not exist: ${targetPath}`);
      }
      if (err?.code === 'EACCES' || err?.code === 'EPERM') {
        return {
          currentPath: targetPath,
          parentPath: targetPath === '/' ? null : path.dirname(targetPath),
          entries: [],
          nextCursor: null,
          totalCount: 0,
          includeHidden,
          permissionError: `PERMISSION_DENIED: ${targetPath} requires elevated privileges or read permissions.`,
        };
      }
      if (err?.code === 'ELOOP') {
        throw new Error(`SYMLINK_LOOP: Symbolic link loop detected at ${targetPath}`);
      }
      throw new Error(`FS_ERROR: ${err?.message || 'Unable to access path'}`);
    }

    if (!stat.isDirectory()) {
      throw new Error(`NOT_A_DIRECTORY: "${targetPath}" is not a directory`);
    }

    const cacheKey = `${targetPath}::${includeHidden ? '1' : '0'}`;
    const cached = this.dirCache.get(cacheKey);
    let allEntries: FsEntryItem[] | null =
      cached && Date.now() - cached.cachedAt < DEFAULT_CACHE_TTL_MS ? cached.entries : null;

    if (!allEntries) {
      let dirents: fs.Dirent[];
      try {
        dirents = fs.readdirSync(targetPath, { withFileTypes: true });
      } catch (err: any) {
        if (err?.code === 'EACCES' || err?.code === 'EPERM') {
          return {
            currentPath: targetPath,
            parentPath: targetPath === '/' ? null : path.dirname(targetPath),
            entries: [],
            nextCursor: null,
            totalCount: 0,
            includeHidden,
            permissionError: `PERMISSION_DENIED: Cannot read directory "${targetPath}" as current user.`,
          };
        }
        throw new Error(`FS_READDIR_FAILED: ${err?.message || 'Unable to list directory'}`);
      }

      const items: FsEntryItem[] = [];
      for (const ent of dirents) {
        if (options.signal?.aborted) {
          throw new Error('FS_ABORTED');
        }
        const isHidden = ent.name.startsWith('.');
        if (!includeHidden && isHidden) continue;

        const fullPath = path.join(targetPath, ent.name);
        const relPath = options.baseRootForRel
          ? path.relative(options.baseRootForRel, fullPath).replace(/\\/g, '/')
          : fullPath;

        if (isSensitivePath(fullPath)) {
          items.push({
            name: ent.name,
            path: fullPath,
            relPath,
            type: ent.isDirectory() ? 'dir' : ent.isSymbolicLink() ? 'symlink' : 'file',
            extension: safeExtension(ent.name),
            sizeBytes: 0,
            modifiedAt: 0,
            isHidden,
            readable: false,
            writable: false,
            restricted: true,
            restrictionReason: 'Protected secret/credential path',
          });
          continue;
        }

        let itemType: 'file' | 'dir' | 'symlink' = 'file';
        let targetType: 'file' | 'dir' | 'other' | undefined;
        let sizeBytes = 0;
        let modifiedAt = 0;
        let readable = false;
        let writable = false;
        let restricted = false;
        let restrictionReason: string | undefined;

        if (ent.isSymbolicLink()) {
          itemType = 'symlink';
          try {
            const st = fs.statSync(fullPath);
            targetType = st.isDirectory() ? 'dir' : st.isFile() ? 'file' : 'other';
            sizeBytes = st.isFile() ? st.size : 0;
            modifiedAt = Math.round(st.mtimeMs || 0);
            readable = canAccessMode(fullPath, fs.constants.R_OK);
            writable = canAccessMode(fullPath, fs.constants.W_OK);
          } catch (symErr: any) {
            targetType = 'other';
            restricted = symErr?.code === 'EACCES' || symErr?.code === 'ELOOP';
            restrictionReason = symErr?.code === 'ELOOP' ? 'Symlink loop' : symErr?.message;
          }
        } else if (ent.isDirectory()) {
          itemType = 'dir';
          try {
            const st = fs.lstatSync(fullPath);
            modifiedAt = Math.round(st.mtimeMs || 0);
            readable = canAccessMode(fullPath, fs.constants.R_OK);
            writable = canAccessMode(fullPath, fs.constants.W_OK);
          } catch {
            readable = false;
          }
        } else {
          itemType = 'file';
          try {
            const st = fs.lstatSync(fullPath);
            sizeBytes = st.size;
            modifiedAt = Math.round(st.mtimeMs || 0);
            readable = canAccessMode(fullPath, fs.constants.R_OK);
            writable = canAccessMode(fullPath, fs.constants.W_OK);
          } catch {
            readable = false;
          }
        }

        items.push({
          name: ent.name,
          path: fullPath,
          relPath,
          type: itemType,
          ...(targetType ? { targetType } : {}),
          extension: itemType === 'dir' ? '' : safeExtension(ent.name),
          sizeBytes,
          modifiedAt,
          isHidden,
          readable,
          writable,
          ...(restricted ? { restricted, restrictionReason } : {}),
        });
      }

      // Directories first, then alphabetical case-insensitive
      items.sort((a, b) => {
        const aIsDir = a.type === 'dir' || (a.type === 'symlink' && a.targetType === 'dir');
        const bIsDir = b.type === 'dir' || (b.type === 'symlink' && b.targetType === 'dir');
        if (aIsDir !== bIsDir) return aIsDir ? -1 : 1;
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      });

      allEntries = items;
      this.dirCache.set(cacheKey, {
        entries: items,
        cachedAt: Date.now(),
        includeHidden,
      });
    }

    const q = (options.query || '').trim().toLowerCase();
    const filtered = q
      ? allEntries.filter(
          (e) => e.name.toLowerCase().includes(q) || e.path.toLowerCase().includes(q)
        )
      : allEntries;

    const offset = Math.max(0, Math.round(options.cursor || 0));
    const limit = Math.min(500, Math.max(10, Math.round(options.limit || 120)));
    const page = filtered.slice(offset, offset + limit);
    const nextCursor = offset + page.length < filtered.length ? offset + page.length : null;

    return {
      currentPath: targetPath,
      parentPath: targetPath === '/' ? null : path.dirname(targetPath),
      entries: page,
      nextCursor,
      totalCount: filtered.length,
      includeHidden,
    };
  }

  public searchEntries(options: {
    rootPath?: string;
    query: string;
    includeHidden?: boolean;
    maxEntries?: number;
    maxDepth?: number;
    signal?: AbortSignal;
  }): { entries: FsEntryItem[]; truncated: boolean; permissionWarnings: string[] } {
    const cleanQ = String(options.query || '').trim().toLowerCase();
    const startPath = path.resolve(expandHome(options.rootPath || os.homedir()));
    if (!fs.existsSync(startPath)) {
      throw new Error(`PATH_NOT_FOUND: Search root does not exist: ${startPath}`);
    }

    const includeHidden = Boolean(options.includeHidden);
    const maxEntries = Math.min(300, Math.max(10, options.maxEntries || 120));
    const maxDepth = Math.min(8, Math.max(1, options.maxDepth || 5));

    // Avoid deep recursive scans into virtual kernel filesystems
    if (isVirtualFsPath(startPath)) {
      const listing = this.listDirectory({
        dirPath: startPath,
        includeHidden,
        query: cleanQ,
        limit: maxEntries,
        signal: options.signal,
      });
      return {
        entries: listing.entries,
        truncated: listing.nextCursor !== null,
        permissionWarnings: listing.permissionError ? [listing.permissionError] : [],
      };
    }

    const results: FsEntryItem[] = [];
    const warnings: string[] = [];
    const visitedInodes = new Set<string>();
    const queue: Array<{ dir: string; depth: number }> = [{ dir: startPath, depth: 0 }];
    const skipRecursiveDirs = new Set(['node_modules', '.git', '__pycache__', '.cache']);

    let truncated = false;
    while (queue.length > 0 && results.length < maxEntries) {
      if (options.signal?.aborted) {
        throw new Error('FS_ABORTED');
      }
      const next = queue.shift()!;
      if (isVirtualFsPath(next.dir)) continue;

      try {
        const real = fs.realpathSync(next.dir);
        const st = fs.statSync(real);
        const key = `${st.dev}:${st.ino}`;
        if (visitedInodes.has(key)) continue; // Symlink loop prevention
        visitedInodes.add(key);
      } catch (err: any) {
        if (err?.code === 'EACCES' || err?.code === 'EPERM') {
          warnings.push(`Permission denied: ${next.dir}`);
        }
        continue;
      }

      let listing: FsListResult;
      try {
        listing = this.listDirectory({
          dirPath: next.dir,
          includeHidden,
          limit: 500,
          baseRootForRel: startPath,
          signal: options.signal,
        });
      } catch {
        continue;
      }

      if (listing.permissionError) {
        warnings.push(listing.permissionError);
        continue;
      }

      for (const entry of listing.entries) {
        if (results.length >= maxEntries) {
          truncated = true;
          break;
        }
        const hay = `${entry.name} ${entry.relPath || entry.path}`.toLowerCase();
        if (!cleanQ || hay.includes(cleanQ)) {
          results.push(entry);
        }
        const isDir = entry.type === 'dir' || (entry.type === 'symlink' && entry.targetType === 'dir');
        if (
          isDir &&
          !entry.restricted &&
          entry.readable &&
          next.depth < maxDepth &&
          !isVirtualFsPath(entry.path) &&
          !(skipRecursiveDirs.has(entry.name) && cleanQ && !entry.name.toLowerCase().includes(cleanQ))
        ) {
          queue.push({ dir: entry.path, depth: next.depth + 1 });
        }
      }
    }

    if (queue.length > 0 && results.length >= maxEntries) {
      truncated = true;
    }

    return { entries: results, truncated, permissionWarnings: warnings.slice(0, 10) };
  }

  public readChunkedTextFile(
    realPath: string,
    statSize: number,
    options: {
      startLine?: number;
      endLine?: number;
      maxLines?: number;
      maxBytes?: number;
      viewerMode?: boolean;
    } = {}
  ): {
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
    const fd = fs.openSync(realPath, 'r');
    try {
      const sampleLen = Math.min(8192, statSize);
      if (sampleLen > 0) {
        const probe = Buffer.allocUnsafe(sampleLen);
        const readProbe = fs.readSync(fd, probe, 0, sampleLen, 0);
        if (probe.subarray(0, readProbe).includes(0)) {
          if (options.viewerMode) {
            return {
              content: '',
              lines: [],
              sha256: '',
              totalLines: 0,
              startLine: 0,
              endLine: 0,
              nextStartLine: null,
              hasMore: false,
              truncated: false,
              sizeBytes: statSize,
              totalBytes: statSize,
              byteOffset: 0,
              bytesRead: 0,
              encoding: 'binary',
              isBinary: true,
            };
          }
          throw new Error(`BINARY_FILE_BLOCKED: "${realPath}" appears to be binary`);
        }
      }

      const maxWindow = Math.max(20, Math.min(2000, Math.round(options.maxLines || (options.viewerMode ? 500 : 400))));
      const maxSliceBytes = Math.max(8192, Math.min(1024 * 1024, Math.round(options.maxBytes || 384 * 1024)));
      const reqStart = Math.max(1, Math.round(options.startLine || 1));

      if (statSize === 0) {
        return {
          content: '',
          lines: [{ lineNumber: 1, text: '' }],
          sha256: sha256Text(''),
          totalLines: 1,
          startLine: 1,
          endLine: 1,
          nextStartLine: null,
          hasMore: false,
          truncated: false,
          sizeBytes: 0,
          totalBytes: 0,
          byteOffset: 0,
          bytesRead: 0,
          encoding: 'utf-8',
          isBinary: false,
        };
      }

      // Fast path <= 4MB
      if (statSize <= 4 * 1024 * 1024) {
        const rawBuf = Buffer.allocUnsafe(statSize);
        let pos = 0;
        while (pos < statSize) {
          const n = fs.readSync(fd, rawBuf, pos, statSize - pos, pos);
          if (n <= 0) break;
          pos += n;
        }
        const sliceBuf = pos === statSize ? rawBuf : rawBuf.subarray(0, pos);
        const fullText = sliceBuf.toString('utf8');
        const sha256 = sha256Text(fullText);
        const allLines = fullText.split(/\r?\n/);
        const totalLines = allLines.length;
        const s = Math.max(1, Math.min(totalLines, reqStart));
        const reqEnd =
          typeof options.endLine === 'number' && options.endLine >= s
            ? Math.round(options.endLine)
            : s + maxWindow - 1;
        const maxEnd = Math.min(totalLines, reqEnd, s + maxWindow - 1);

        const picked: string[] = [];
        let accBytes = 0;
        for (let idx = s - 1; idx < maxEnd; idx++) {
          const lineStr = allLines[idx];
          const addLen = Buffer.byteLength(lineStr, 'utf8') + 1;
          if (picked.length > 0 && accBytes + addLen > maxSliceBytes) break;
          picked.push(lineStr);
          accBytes += addLen;
        }
        const e = s + picked.length - 1;
        const content = picked.join('\n');
        const hasMore = e < totalLines;
        return {
          content,
          lines: picked.map((text, idx) => ({ lineNumber: s + idx, text })),
          sha256,
          totalLines,
          startLine: s,
          endLine: e,
          nextStartLine: hasMore ? e + 1 : null,
          hasMore,
          truncated: hasMore || s > 1,
          sizeBytes: statSize,
          totalBytes: statSize,
          byteOffset: Buffer.byteLength(allLines.slice(0, s - 1).join('\n'), 'utf8'),
          bytesRead: Buffer.byteLength(content, 'utf8'),
          encoding: 'utf-8',
          isBinary: false,
        };
      }

      // Chunked streaming scanner for >4MB files without loading entire file into string memory
      const hash = statSize <= 24 * 1024 * 1024 ? createHash('sha256') : null;
      const CHUNK_SIZE = 256 * 1024;
      const buf = Buffer.allocUnsafe(CHUNK_SIZE);
      const reqEndLine =
        typeof options.endLine === 'number' && options.endLine >= reqStart
          ? Math.min(Math.round(options.endLine), reqStart + maxWindow - 1)
          : reqStart + maxWindow - 1;

      let fileOffset = 0;
      let currentLineNum = 1;
      let leftover = Buffer.alloc(0);
      let sliceStartByteOffset = 0;
      const pickedLines: string[] = [];
      let pickedBytes = 0;
      let sliceFull = false;

      const processLine = (lineText: string, lineByteOffset: number) => {
        if (currentLineNum === reqStart) {
          sliceStartByteOffset = lineByteOffset;
        }
        if (currentLineNum >= reqStart && currentLineNum <= reqEndLine && !sliceFull) {
          const lineBytes = Buffer.byteLength(lineText, 'utf8') + 1;
          if (pickedLines.length > 0 && pickedBytes + lineBytes > maxSliceBytes) {
            sliceFull = true;
          } else {
            pickedLines.push(lineText);
            pickedBytes += lineBytes;
          }
        }
        currentLineNum += 1;
      };

      let lineBaseByteOffset = 0;
      while (true) {
        const bytes = fs.readSync(fd, buf, 0, CHUNK_SIZE, fileOffset);
        if (bytes <= 0) break;
        const slice = buf.subarray(0, bytes);
        if (hash) hash.update(slice);
        fileOffset += bytes;

        const combined = leftover.length > 0 ? Buffer.concat([leftover, slice]) : slice;
        let lineStart = 0;
        for (let i = 0; i < combined.length; i++) {
          if (combined[i] === 0x0a) {
            const end = i > lineStart && combined[i - 1] === 0x0d ? i - 1 : i;
            processLine(combined.subarray(lineStart, end).toString('utf8'), lineBaseByteOffset);
            lineBaseByteOffset += i - lineStart + 1;
            lineStart = i + 1;
          }
        }
        leftover = combined.subarray(lineStart);
      }
      if (leftover.length > 0) {
        const trimmedEnd = leftover[leftover.length - 1] === 0x0d ? leftover.length - 1 : leftover.length;
        processLine(leftover.subarray(0, trimmedEnd).toString('utf8'), lineBaseByteOffset);
      }

      const totalLines = Math.max(1, currentLineNum - 1);
      const s = Math.max(1, Math.min(totalLines, reqStart));
      const e = pickedLines.length > 0 ? s + pickedLines.length - 1 : s;
      const content = pickedLines.join('\n');
      const hasMore = e < totalLines;

      return {
        content,
        lines: pickedLines.map((text, idx) => ({ lineNumber: s + idx, text })),
        sha256: hash ? hash.digest('hex') : '',
        totalLines,
        startLine: s,
        endLine: e,
        nextStartLine: hasMore ? e + 1 : null,
        hasMore,
        truncated: hasMore || s > 1,
        sizeBytes: statSize,
        totalBytes: statSize,
        byteOffset: sliceStartByteOffset,
        bytesRead: Buffer.byteLength(content, 'utf8'),
        encoding: 'utf-8',
        isBinary: false,
      };
    } finally {
      try {
        fs.closeSync(fd);
      } catch {}
    }
  }

  public readSystemFile(options: {
    filePath: string;
    startLine?: number;
    endLine?: number;
    maxLines?: number;
    maxBytes?: number;
    viewerMode?: boolean;
  }): FsReadResult {
    const raw = expandHome(options.filePath || '');
    if (!raw || raw.includes('\0')) {
      throw new Error('INVALID_PATH: filePath is required');
    }
    const candidate = path.resolve(raw);
    let realPath: string;
    try {
      realPath = fs.realpathSync(candidate);
    } catch (err: any) {
      if (err?.code === 'ENOENT') throw new Error(`FILE_NOT_FOUND: "${candidate}" does not exist`);
      if (err?.code === 'EACCES' || err?.code === 'EPERM') {
        throw new Error(`PERMISSION_DENIED: Access denied reading "${candidate}"`);
      }
      if (err?.code === 'ELOOP') throw new Error(`SYMLINK_LOOP: "${candidate}" contains a symlink loop`);
      throw new Error(`FILE_READ_FAILED: ${err?.message || candidate}`);
    }

    if (isSensitivePath(candidate) || isSensitivePath(realPath)) {
      throw new Error(`SENSITIVE_FILE_BLOCKED: Reading sensitive credential or secret file "${candidate}" is blocked.`);
    }

    let stat: fs.Stats;
    try {
      stat = fs.statSync(realPath);
    } catch (err: any) {
      if (err?.code === 'EACCES' || err?.code === 'EPERM') {
        throw new Error(`PERMISSION_DENIED: Access denied inspecting "${candidate}"`);
      }
      throw new Error(`FILE_STAT_FAILED: ${err?.message || candidate}`);
    }

    if (!stat.isFile()) {
      throw new Error(`NOT_A_FILE: "${candidate}" is not a regular file`);
    }

    let chunked;
    try {
      chunked = this.readChunkedTextFile(realPath, stat.size, options);
    } catch (err: any) {
      if (err?.code === 'EACCES' || err?.code === 'EPERM') {
        throw new Error(`PERMISSION_DENIED: Insufficient OS permissions to read "${candidate}"`);
      }
      throw err;
    }

    return {
      path: realPath,
      name: path.basename(realPath),
      ...chunked,
      extension: safeExtension(realPath),
    };
  }

  public createExternalDirectory(dirPath: string): { path: string; created: boolean } {
    assertSandboxMutationAllowedSync('fs_mkdir');
    const canonical = validateExternalWritePath(dirPath);
    const existed = fs.existsSync(canonical);
    if (existed) {
      const st = fs.statSync(canonical);
      if (!st.isDirectory()) {
        throw new Error(`TARGET_EXISTS_NOT_DIR: "${canonical}" already exists and is not a directory`);
      }
      return { path: canonical, created: false };
    }
    try {
      fs.mkdirSync(canonical, { recursive: true });
      this.invalidateCacheFor(path.dirname(canonical));
      return { path: canonical, created: true };
    } catch (err: any) {
      if (err?.code === 'EACCES' || err?.code === 'EPERM') {
        throw new Error(`PERMISSION_DENIED: OS denied directory creation at "${canonical}"`);
      }
      throw new Error(`MKDIR_FAILED: ${err?.message || canonical}`);
    }
  }

  public writeExternalFile(options: {
    filePath: string;
    content: string;
    expectedSha256?: string;
    runId?: string;
  }): {
    path: string;
    action: 'created' | 'modified';
    sha256: string;
    snapshotId: string;
    diff: string;
    additions: number;
    deletions: number;
  } {
    assertSandboxMutationAllowedSync('fs_write_file');
    const canonical = validateExternalWritePath(options.filePath);
    let previousContent: string | null = null;
    if (fs.existsSync(canonical)) {
      if (!fs.statSync(canonical).isFile()) {
        throw new Error(`NOT_A_FILE: "${canonical}" exists and is not a regular file`);
      }
      previousContent = fs.readFileSync(canonical, 'utf8');
      if (options.expectedSha256 && sha256Text(previousContent) !== options.expectedSha256) {
        throw new Error(
          `CONFLICT_SHA256: "${canonical}" changed on disk since last read`
        );
      }
    }

    try {
      fs.mkdirSync(path.dirname(canonical), { recursive: true });
      fs.writeFileSync(canonical, options.content, 'utf8');
      this.invalidateCacheFor(path.dirname(canonical));
    } catch (err: any) {
      if (err?.code === 'EACCES' || err?.code === 'EPERM') {
        throw new Error(`PERMISSION_DENIED: OS denied writing "${canonical}"`);
      }
      throw new Error(`WRITE_FAILED: ${err?.message || canonical}`);
    }

    const prevText = previousContent ?? '';
    const diffText = createTwoFilesPatch(`a/${canonical}`, `b/${canonical}`, prevText, options.content, '', '', {
      context: 3,
    });
    const { additions, deletions } = countDiffLines(diffText);
    const snapshotId = `extsnap_${randomUUID().slice(0, 10)}`;
    const now = Date.now();
    const runKey = options.runId || 'manual';

    this.externalSnapshots.set(snapshotId, {
      snapshotId,
      runId: runKey,
      filePath: canonical,
      existedBefore: previousContent !== null,
      previousContent,
      newSha256: sha256Text(options.content),
      diffText,
      additions,
      deletions,
      createdAt: now,
    });

    const diffEntry: WorkspaceDiffEntry = {
      path: canonical,
      action: previousContent === null ? 'created' : 'modified',
      diff: diffText,
      additions,
      deletions,
      snapshotId,
      timestamp: now,
    };
    const arr = this.externalDiffs.get(runKey) || [];
    const idx = arr.findIndex((d) => d.path === canonical);
    if (idx >= 0) arr[idx] = diffEntry;
    else arr.push(diffEntry);
    this.externalDiffs.set(runKey, arr);

    return {
      path: canonical,
      action: previousContent === null ? 'created' : 'modified',
      sha256: sha256Text(options.content),
      snapshotId,
      diff: diffText,
      additions,
      deletions,
    };
  }

  public deleteExternalPath(options: {
    targetPath: string;
    recursive?: boolean;
    runId?: string;
  }): { path: string; deleted: boolean; kind: 'file' | 'dir'; diff: string; deletions: number; snapshotId?: string } {
    assertSandboxMutationAllowedSync('fs_delete');
    const canonical = validateExternalWritePath(options.targetPath);
    if (!fs.existsSync(canonical)) {
      throw new Error(`PATH_NOT_FOUND: "${canonical}" does not exist`);
    }
    const stat = fs.lstatSync(canonical);
    const kind: 'file' | 'dir' = stat.isDirectory() ? 'dir' : 'file';
    let prevText = '';
    let snapshotId: string | undefined;
    let deletions = 0;

    if (kind === 'file' && stat.size <= 512 * 1024) {
      try {
        prevText = fs.readFileSync(canonical, 'utf8');
      } catch {
        prevText = '';
      }
    }

    const diffText =
      kind === 'file'
        ? createTwoFilesPatch(`a/${canonical}`, '/dev/null', prevText, '', '', '', { context: 3 })
        : `--- a/${canonical}\n+++ /dev/null\n@@ -1,1 +0,0 @@\n-[Directory removed: ${canonical}]`;
    deletions = Math.max(1, countDiffLines(diffText).deletions);

    try {
      if (kind === 'dir') {
        if (!options.recursive) {
          fs.rmdirSync(canonical);
        } else {
          fs.rmSync(canonical, { recursive: true, force: true });
        }
      } else {
        fs.unlinkSync(canonical);
      }
      this.invalidateCacheFor(path.dirname(canonical));
    } catch (err: any) {
      if (err?.code === 'EACCES' || err?.code === 'EPERM') {
        throw new Error(`PERMISSION_DENIED: OS denied deleting "${canonical}"`);
      }
      throw new Error(`DELETE_FAILED: ${err?.message || canonical}`);
    }

    const now = Date.now();
    const runKey = options.runId || 'manual';
    if (kind === 'file') {
      snapshotId = `extsnap_${randomUUID().slice(0, 10)}`;
      this.externalSnapshots.set(snapshotId, {
        snapshotId,
        runId: runKey,
        filePath: canonical,
        existedBefore: true,
        previousContent: prevText,
        newSha256: '',
        diffText,
        additions: 0,
        deletions,
        createdAt: now,
      });
    }

    const diffEntry: WorkspaceDiffEntry = {
      path: canonical,
      action: 'deleted',
      diff: diffText,
      additions: 0,
      deletions,
      ...(snapshotId ? { snapshotId } : {}),
      timestamp: now,
    };
    const arr = this.externalDiffs.get(runKey) || [];
    arr.push(diffEntry);
    this.externalDiffs.set(runKey, arr);

    return {
      path: canonical,
      deleted: true,
      kind,
      diff: diffText,
      deletions,
      ...(snapshotId ? { snapshotId } : {}),
    };
  }

  public previewExternalDiff(filePath: string, nextContentOrPatch: string, mode: 'write' | 'patch'): string {
    try {
      const canonical = validateExternalWritePath(filePath);
      const prev = fs.existsSync(canonical) && fs.statSync(canonical).isFile()
        ? fs.readFileSync(canonical, 'utf8')
        : '';
      const next = mode === 'patch' ? applyPatch(prev, nextContentOrPatch) || nextContentOrPatch : nextContentOrPatch;
      return createTwoFilesPatch(`a/${canonical}`, `b/${canonical}`, prev, String(next), '', '', { context: 3 });
    } catch {
      return '';
    }
  }

  public getExternalDiffs(runId: string): WorkspaceDiffEntry[] {
    return [...(this.externalDiffs.get(runId) || [])];
  }

  public invalidateCacheFor(dirPath?: string): void {
    if (!dirPath) {
      this.dirCache.clear();
      return;
    }
    const target = path.resolve(dirPath);
    for (const key of this.dirCache.keys()) {
      if (key.startsWith(`${target}::`)) {
        this.dirCache.delete(key);
      }
    }
  }
}

export const filesystemService = new FilesystemService();
