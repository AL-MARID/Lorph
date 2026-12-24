import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { z } from 'zod';
import { storageDb } from '../storageDb';
import { assertSandboxMutationAllowedSync, executionService, getSandboxMutationBlockReasonSync } from './executionService';
import { workspaceManager } from './workspaceManager';
import { safeFetchWithUrlGuard, resolveAndValidateUrlDns } from '../security/urlGuard';
import { isSensitivePath } from './filesystemService';
import type { DynamicToolProvider, RegisteredTool } from './toolRegistry';
import type { SkillInspectionReport, SkillMetadataItem } from '../../src/types';

const execFileAsync = promisify(execFile);

const FrontmatterSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(600),
  version: z.string().trim().max(40).optional(),
  permissions: z.string().trim().max(400).optional(),
});

export interface DiscoveredSkillInternal extends SkillMetadataItem {
  skillDir: string;
  body?: string;
}

interface StagedSkillEntry {
  token: string;
  stagingDir: string;
  skillSourceDir: string;
  report: SkillInspectionReport;
  sha256: string;
  createdAt: number;
}

const RISKY_SCRIPT_PATTERNS: Array<{ re: RegExp; severity: 'high' | 'medium'; detail: string }> = [
  { re: /\brm\s+-[a-zA-Z]*[rf][a-zA-Z]*\s+\//, severity: 'high', detail: 'Recursive root deletion command pattern (`rm -rf /`).' },
  { re: /\b(?:curl|wget)\b[^|\n]*\|\s*(?:sh|bash|zsh|python)/i, severity: 'high', detail: 'Piped remote download-and-execute (`curl|sh` / `wget|sh`).' },
  { re: /\bsudo\b|\bpkexec\b/i, severity: 'high', detail: 'Attempts privilege escalation (`sudo` / `pkexec`).' },
  { re: /~\/\.ssh|\/etc\/shadow|master\.key|lorph\.db/i, severity: 'high', detail: 'References sensitive credential or database paths.' },
  { re: /\bprocess\.env\b|\bprintenv\b|\$\{?(?:OPENAI|ANTHROPIC|GEMINI|API_KEY|SECRET|TOKEN)/i, severity: 'medium', detail: 'Reads environment variables or secret-named tokens.' },
  { re: /\bchmod\s+\+x\b|\bbase64\s+-d\b|\beval\b/i, severity: 'medium', detail: 'Dynamic execution / permission change (`chmod +x`, `base64 -d`, `eval`).' },
];

function parseYamlFrontmatter(rawText: string): {
  meta: { name: string; description: string; version?: string; permissions?: string[] } | null;
  body: string;
} {
  const normalized = String(rawText || '').replace(/\r\n/g, '\n').replace(/\u0000/g, '');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) {
    return { meta: null, body: normalized };
  }
  const yamlBlock = match[1];
  const body = match[2] || '';
  const kv: Record<string, string> = {};
  const lines = yamlBlock.split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      i++;
      continue;
    }
    // Only parse top-level keys (column 0) so nested blocks like hooks: don't overwrite keys
    if (/^\s/.test(line)) {
      i++;
      continue;
    }
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) {
      i++;
      continue;
    }
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    let val = line.slice(colonIdx + 1).trim();

    if (val === '>-' || val === '>' || val === '|-' || val === '|') {
      const collected: string[] = [];
      i++;
      while (i < lines.length) {
        const sub = lines[i];
        if (!sub.trim()) {
          collected.push('');
          i++;
          continue;
        }
        if (/^\s+/.test(sub)) {
          collected.push(sub.trim());
          i++;
        } else {
          break;
        }
      }
      val = collected.join(val.startsWith('>') ? ' ' : '\n').trim();
    } else {
      i++;
    }

    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    kv[key] = val.replace(/[\r\n\0]+/g, ' ').trim().slice(0, 600);
  }
  const validated = FrontmatterSchema.safeParse(kv);
  if (!validated.success) {
    return { meta: null, body };
  }
  const parsedPerms = validated.data.permissions
    ? validated.data.permissions
        .replace(/^\[|\]$/g, '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;
  return {
    meta: {
      name: validated.data.name,
      description: validated.data.description,
      ...(validated.data.version ? { version: validated.data.version } : {}),
      ...(parsedPerms?.length ? { permissions: parsedPerms } : {}),
    },
    body,
  };
}

function listFilesRecursive(baseDir: string, limit = 200): string[] {
  const out: string[] = [];
  const walk = (dir: string, depth: number) => {
    if (out.length >= limit || depth > 5) return;
    let ents: fs.Dirent[];
    try {
      ents = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of ents) {
      if (out.length >= limit) break;
      if (ent.name === '.git' || ent.name === 'node_modules') continue;
      if (ent.isSymbolicLink()) continue;
      const full = path.join(dir, ent.name);
      const rel = path.relative(baseDir, full).replace(/\\/g, '/');
      if (ent.isDirectory()) {
        walk(full, depth + 1);
      } else if (ent.isFile()) {
        out.push(rel);
      }
    }
  };
  walk(baseDir, 0);
  return out;
}

function scanSkillDirectory(skillDirReal: string): {
  valid: boolean;
  errors: string[];
  name: string;
  description: string;
  version?: string;
  permissions: string[];
  files: string[];
  scripts: string[];
  hasScripts: boolean;
  riskFindings: Array<{ severity: 'low' | 'medium' | 'high'; file: string; detail: string }>;
  sha256: string;
  instructionsPreview: string;
} {
  const errors: string[] = [];
  const riskFindings: Array<{ severity: 'low' | 'medium' | 'high'; file: string; detail: string }> = [];
  const files = listFilesRecursive(skillDirReal);
  const skillMdPath = path.join(skillDirReal, 'SKILL.md');

  let name = path.basename(skillDirReal);
  let description = '';
  let version: string | undefined;
  let permissions: string[] = [];
  let instructionsPreview = '';
  const hasher = createHash('sha256');

  if (!fs.existsSync(skillMdPath)) {
    errors.push('Missing required SKILL.md manifest file.');
  } else {
    try {
      const realSkillMd = fs.realpathSync(skillMdPath);
      if (!realSkillMd.startsWith(skillDirReal + path.sep)) {
        errors.push('SKILL.md symlink escapes skill directory.');
      } else {
        const raw = fs.readFileSync(realSkillMd, 'utf8');
        hasher.update(raw);
        const parsed = parseYamlFrontmatter(raw);
        if (!parsed.meta) {
          errors.push('SKILL.md YAML frontmatter missing valid `name` and `description`.');
        } else {
          name = parsed.meta.name;
          description = parsed.meta.description;
          version = parsed.meta.version;
          permissions = parsed.meta.permissions || [];
        }
        instructionsPreview = parsed.body.trim().slice(0, 1200);
        for (const p of RISKY_SCRIPT_PATTERNS) {
          if (p.re.test(parsed.body)) {
            riskFindings.push({ severity: p.severity, file: 'SKILL.md', detail: p.detail });
          }
        }
      }
    } catch (e: any) {
      errors.push(`Unable to read SKILL.md: ${e?.message || 'unknown error'}`);
    }
  }

  const scriptsDir = path.join(skillDirReal, 'scripts');
  const scripts: string[] = [];
  let hasScripts = false;
  if (fs.existsSync(scriptsDir)) {
    try {
      const scriptsReal = fs.realpathSync(scriptsDir);
      if (!scriptsReal.startsWith(skillDirReal + path.sep)) {
        errors.push('scripts/ directory is a symlink escaping skill boundary.');
      } else if (fs.statSync(scriptsReal).isDirectory()) {
        hasScripts = true;
        for (const ent of fs.readdirSync(scriptsReal, { withFileTypes: true })) {
          if (ent.isSymbolicLink()) {
            riskFindings.push({
              severity: 'high',
              file: `scripts/${ent.name}`,
              detail: 'Symlink inside scripts/ directory is blocked for security.',
            });
            continue;
          }
          if (!ent.isFile()) continue;
          scripts.push(ent.name);
          try {
            const content = fs.readFileSync(path.join(scriptsReal, ent.name), 'utf8');
            hasher.update(`${ent.name}:${content}`);
            for (const p of RISKY_SCRIPT_PATTERNS) {
              if (p.re.test(content)) {
                riskFindings.push({ severity: p.severity, file: `scripts/${ent.name}`, detail: p.detail });
              }
            }
          } catch {}
        }
      }
    } catch {}
  }

  if (hasScripts) {
    riskFindings.push({
      severity: 'low',
      file: 'scripts/',
      detail: `Skill includes ${scripts.length} bundled script(s); script execution remains disabled by default until explicitly enabled.`,
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    name,
    description,
    version,
    permissions,
    files,
    scripts,
    hasScripts,
    riskFindings,
    sha256: hasher.digest('hex'),
    instructionsPreview,
  };
}

function copyDirRecursiveSync(srcDir: string, destDir: string): void {
  fs.mkdirSync(destDir, { recursive: true });
  for (const ent of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (ent.name === '.git' || ent.name === 'node_modules' || ent.isSymbolicLink()) continue;
    const srcPath = path.join(srcDir, ent.name);
    const destPath = path.join(destDir, ent.name);
    if (ent.isDirectory()) {
      copyDirRecursiveSync(srcPath, destPath);
    } else if (ent.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function assertNoSymLinksInTree(rootDir: string, maxDepth = 10): void {
  const walk = (dir: string, depth: number) => {
    if (depth > maxDepth) return;
    let ents: fs.Dirent[];
    try {
      ents = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of ents) {
      if (ent.name === '.git') continue;
      const full = path.join(dir, ent.name);
      if (ent.isSymbolicLink()) {
        throw new Error(
          `INVALID_SKILL_ARCHIVE: Archive/repository contains disallowed symbolic link (${ent.name})`
        );
      }
      if (ent.isDirectory()) {
        walk(full, depth + 1);
      }
    }
  };
  walk(rootDir, 0);
}

function findSkillDirInExtractedTree(rootDir: string): string {
  if (fs.existsSync(path.join(rootDir, 'SKILL.md'))) return rootDir;
  const entries = fs.readdirSync(rootDir, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name !== '.git');
  for (const ent of entries) {
    const sub = path.join(rootDir, ent.name);
    if (fs.existsSync(path.join(sub, 'SKILL.md'))) return sub;
  }
  return rootDir;
}

export class SkillLoader implements DynamicToolProvider {
  public readonly id = 'skills';
  private cache = new Map<string, DiscoveredSkillInternal>();
  private stagedInstalls = new Map<string, StagedSkillEntry>();

  private pruneExpiredStages(): void {
    const cutoff = Date.now() - 10 * 60_000;
    for (const [token, entry] of this.stagedInstalls.entries()) {
      if (entry.createdAt < cutoff) {
        try {
          fs.rmSync(entry.stagingDir, { recursive: true, force: true });
        } catch {}
        this.stagedInstalls.delete(token);
      }
    }
  }

  private getConfigRow(skillId: string): {
    isEnabled: boolean;
    allowScripts: boolean;
    installSource?: string;
    sourceType?: SkillMetadataItem['sourceType'];
    version?: string;
    integritySha256?: string;
    permissions?: string[];
    verified?: boolean;
    installedAt?: number;
  } {
    try {
      const db = storageDb.getDatabase();
      const row = db
        .prepare(
          `SELECT is_enabled, allow_scripts, install_source, source_type, version, integrity_sha256, permissions_json, verified, installed_at
           FROM skill_configs WHERE skill_id = ?`
        )
        .get(skillId) as any;
      if (row) {
        let perms: string[] = [];
        try {
          perms = JSON.parse(row.permissions_json || '[]');
        } catch {}
        return {
          isEnabled: Boolean(row.is_enabled),
          allowScripts: Boolean(row.allow_scripts),
          ...(row.install_source ? { installSource: String(row.install_source) } : {}),
          ...(row.source_type ? { sourceType: row.source_type } : {}),
          ...(row.version ? { version: String(row.version) } : {}),
          ...(row.integrity_sha256 ? { integritySha256: String(row.integrity_sha256) } : {}),
          ...(perms.length > 0 ? { permissions: perms } : {}),
          verified: row.verified !== 0,
          ...(row.installed_at ? { installedAt: Number(row.installed_at) } : {}),
        };
      }
    } catch {}
    return { isEnabled: true, allowScripts: false, verified: true };
  }

  private saveConfigRow(
    skill: DiscoveredSkillInternal,
    metaPatch?: {
      installSource?: string;
      sourceType?: SkillMetadataItem['sourceType'];
      version?: string;
      integritySha256?: string;
      permissions?: string[];
      verified?: boolean;
      installedAt?: number;
    }
  ): void {
    const db = storageDb.getDatabase();
    const existing = this.getConfigRow(skill.id);
    const installSource = metaPatch?.installSource ?? skill.installSource ?? existing.installSource ?? '';
    const sourceType = metaPatch?.sourceType ?? skill.sourceType ?? existing.sourceType ?? skill.scope;
    const version = metaPatch?.version ?? skill.version ?? existing.version ?? '';
    const integritySha256 = metaPatch?.integritySha256 ?? existing.integritySha256 ?? '';
    const permissions = metaPatch?.permissions ?? skill.permissions ?? existing.permissions ?? [];
    const verified = (metaPatch?.verified ?? skill.verified ?? existing.verified ?? true) ? 1 : 0;
    const installedAt = metaPatch?.installedAt ?? skill.installedAt ?? existing.installedAt ?? Date.now();

    db.prepare(
      `INSERT INTO skill_configs (
         skill_id, source_path, scope, is_enabled, allow_scripts,
         install_source, source_type, version, integrity_sha256, permissions_json, verified, installed_at, updated_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(skill_id) DO UPDATE SET
         source_path = excluded.source_path,
         scope = excluded.scope,
         is_enabled = excluded.is_enabled,
         allow_scripts = excluded.allow_scripts,
         install_source = CASE WHEN excluded.install_source != '' THEN excluded.install_source ELSE skill_configs.install_source END,
         source_type = CASE WHEN excluded.source_type != '' THEN excluded.source_type ELSE skill_configs.source_type END,
         version = CASE WHEN excluded.version != '' THEN excluded.version ELSE skill_configs.version END,
         integrity_sha256 = CASE WHEN excluded.integrity_sha256 != '' THEN excluded.integrity_sha256 ELSE skill_configs.integrity_sha256 END,
         permissions_json = CASE WHEN excluded.permissions_json != '[]' THEN excluded.permissions_json ELSE skill_configs.permissions_json END,
         verified = excluded.verified,
         installed_at = CASE WHEN excluded.installed_at > 0 THEN excluded.installed_at ELSE skill_configs.installed_at END,
         updated_at = excluded.updated_at`
    ).run(
      skill.id,
      skill.sourcePath,
      skill.scope,
      skill.isEnabled ? 1 : 0,
      skill.allowScripts ? 1 : 0,
      installSource,
      sourceType,
      version,
      integritySha256,
      JSON.stringify(permissions),
      verified,
      installedAt,
      Date.now()
    );
  }

  public discoverSkills(extraRoots: string[] = []): SkillMetadataItem[] {
    const nextCache = new Map<string, DiscoveredSkillInternal>();
    const roots: Array<{ dir: string; scope: 'workspace' | 'user' }> = [];

    const activeWs = workspaceManager.getActiveWorkspace();
    const selectedWorkspaces = workspaceManager.getSelectedWorkspaces();
    const wsRoots = new Set<string>(extraRoots);
    if (fs.existsSync(path.join(process.cwd(), '.lorph', 'skills'))) {
      wsRoots.add(process.cwd());
    }
    if (activeWs?.rootPath) wsRoots.add(activeWs.rootPath);
    for (const sw of selectedWorkspaces) {
      if (sw.entryType !== 'file' && sw.rootPath) wsRoots.add(sw.rootPath);
    }

    for (const root of wsRoots) {
      roots.push({ dir: path.join(root, '.lorph', 'skills'), scope: 'workspace' });
      roots.push({ dir: path.join(root, '.skills'), scope: 'workspace' });
    }
    roots.push({ dir: path.join(os.homedir(), '.lorph', 'skills'), scope: 'user' });

    for (const { dir, scope } of roots) {
      if (!fs.existsSync(dir)) continue;
      let baseReal: string;
      let entries: fs.Dirent[];
      try {
        baseReal = fs.realpathSync(dir);
        entries = fs.readdirSync(baseReal, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const ent of entries) {
        if (!ent.isDirectory() && !ent.isSymbolicLink()) continue;
        const skillDir = path.join(baseReal, ent.name);
        try {
          const skillDirReal = fs.realpathSync(skillDir);
          if (skillDirReal !== baseReal && !skillDirReal.startsWith(baseReal + path.sep)) {
            continue;
          }
          if (!fs.statSync(skillDirReal).isDirectory()) continue;

          const skillFile = path.join(skillDirReal, 'SKILL.md');
          if (!fs.existsSync(skillFile)) continue;
          const skillFileReal = fs.realpathSync(skillFile);
          if (!skillFileReal.startsWith(skillDirReal + path.sep)) {
            continue;
          }

          const stat = fs.statSync(skillFileReal);
          if (!stat.isFile() || stat.size > 256 * 1024) continue;
          const raw = fs.readFileSync(skillFileReal, 'utf8');
          const parsed = parseYamlFrontmatter(raw);
          if (!parsed.meta) continue;

          const slug = parsed.meta.name.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 64);
          const skillId = `${scope}:${slug}`;
          const scriptsDir = path.join(skillDirReal, 'scripts');
          let hasScripts = false;
          let scripts: string[] = [];
          if (fs.existsSync(scriptsDir)) {
            try {
              const scriptsReal = fs.realpathSync(scriptsDir);
              if (scriptsReal.startsWith(skillDirReal + path.sep) && fs.statSync(scriptsReal).isDirectory()) {
                hasScripts = true;
                scripts = fs
                  .readdirSync(scriptsReal, { withFileTypes: true })
                  .filter((e) => e.isFile())
                  .map((e) => e.name);
              }
            } catch {
              hasScripts = false;
            }
          }
          const cfg = this.getConfigRow(skillId);

          const item: DiscoveredSkillInternal = {
            id: skillId,
            name: parsed.meta.name,
            description: parsed.meta.description,
            scope,
            sourcePath: skillFileReal,
            hasScripts,
            scripts,
            isEnabled: cfg.isEnabled,
            allowScripts: cfg.allowScripts,
            version: parsed.meta.version || cfg.version,
            permissions: parsed.meta.permissions || cfg.permissions,
            sourceType: cfg.sourceType || (scope === 'workspace' ? 'workspace' : 'local'),
            ...(cfg.installSource ? { installSource: cfg.installSource } : {}),
            verified: cfg.verified !== false,
            ...(cfg.installedAt ? { installedAt: cfg.installedAt } : {}),
            skillDir: skillDirReal,
          };
          nextCache.set(skillId, item);
          this.saveConfigRow(item);
        } catch {}
      }
    }

    this.cache = nextCache;
    return this.listSkills();
  }

  public listSkills(): SkillMetadataItem[] {
    return Array.from(this.cache.values()).map(({ skillDir: _d, body: _b, ...meta }) => meta);
  }

  public getEnabledSkills(): SkillMetadataItem[] {
    return this.listSkills().filter((s) => s.isEnabled);
  }

  public toggleSkill(
    skillId: string,
    patch: { isEnabled?: boolean; allowScripts?: boolean }
  ): SkillMetadataItem | null {
    const existing = this.cache.get(skillId);
    if (!existing) return null;
    if (typeof patch.isEnabled === 'boolean') existing.isEnabled = patch.isEnabled;
    if (typeof patch.allowScripts === 'boolean') existing.allowScripts = patch.allowScripts;
    this.saveConfigRow(existing);
    const { skillDir: _d, body: _b, ...meta } = existing;
    return meta;
  }

  public async inspectSkillSource(input: {
    source: string;
    sourceType?: 'local' | 'archive' | 'git' | 'url';
  }): Promise<SkillInspectionReport> {
    this.pruneExpiredStages();
    const rawSource = String(input.source || '').trim();
    if (!rawSource || rawSource.includes('\0')) {
      throw new Error('INVALID_SKILL_SOURCE: Skill source path or URL is required.');
    }

    let sourceType = input.sourceType;
    if (!sourceType) {
      if (/^(?:https?:\/\/|git@|ssh:\/\/).*\.git$/i.test(rawSource) || /^https?:\/\/(?:github|gitlab)\.com\/[^/]+\/[^/]+\/?$/i.test(rawSource)) {
        sourceType = 'git';
      } else if (/^https?:\/\//i.test(rawSource)) {
        sourceType = /\.(?:tar\.gz|tgz|zip)$/i.test(rawSource) ? 'archive' : 'url';
      } else if (/\.(?:tar\.gz|tgz|zip)$/i.test(rawSource)) {
        sourceType = 'archive';
      } else {
        sourceType = 'local';
      }
    }

    const stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lorph-skill-stage-'));
    let skillSourceDir = stagingDir;

    try {
      if (sourceType === 'local') {
        const expanded = rawSource.startsWith('~/') ? path.join(os.homedir(), rawSource.slice(2)) : rawSource;
        const resolved = path.resolve(expanded);
        if (isSensitivePath(resolved)) {
          throw new Error(`SENSITIVE_FILE_BLOCKED: Cannot inspect skill from protected path "${resolved}".`);
        }
        if (!fs.existsSync(resolved)) {
          throw new Error(`SKILL_SOURCE_NOT_FOUND: "${resolved}" does not exist.`);
        }
        const real = fs.realpathSync(resolved);
        if (isSensitivePath(real)) {
          throw new Error(`SENSITIVE_FILE_BLOCKED: Cannot inspect skill from protected path "${real}".`);
        }
        const st = fs.statSync(real);
        if (st.isFile()) {
          if (path.basename(real).toUpperCase() === 'SKILL.MD') {
            copyDirRecursiveSync(path.dirname(real), stagingDir);
          } else {
            throw new Error('INVALID_LOCAL_SKILL: Provide a skill directory containing SKILL.md or an archive.');
          }
        } else if (st.isDirectory()) {
          copyDirRecursiveSync(real, stagingDir);
        } else {
          throw new Error('INVALID_LOCAL_SKILL: Target is neither a directory nor SKILL.md');
        }
      } else if (sourceType === 'archive') {
        let archivePath = rawSource;
        if (/^https?:\/\//i.test(rawSource)) {
          const { response } = await safeFetchWithUrlGuard(rawSource, { policy: 'public_only', timeoutMs: 20_000 });
          if (!response.ok) throw new Error(`HTTP ${response.status} fetching skill archive`);
          const buf = Buffer.from(await response.arrayBuffer());
          if (buf.length > 15 * 1024 * 1024) throw new Error('Skill archive exceeds 15MB safety cap');
          archivePath = path.join(stagingDir, rawSource.endsWith('.zip') ? 'skill.zip' : 'skill.tar.gz');
          fs.writeFileSync(archivePath, buf);
        } else {
          archivePath = path.resolve(rawSource.startsWith('~/') ? path.join(os.homedir(), rawSource.slice(2)) : rawSource);
          if (isSensitivePath(archivePath)) {
            throw new Error(`SENSITIVE_FILE_BLOCKED: Cannot inspect skill archive from protected path "${archivePath}".`);
          }
          if (!fs.existsSync(archivePath)) throw new Error(`Archive not found: ${archivePath}`);
        }
        const extractDir = path.join(stagingDir, 'extracted');
        fs.mkdirSync(extractDir, { recursive: true });
        if (archivePath.toLowerCase().endsWith('.zip')) {
          await execFileAsync('unzip', ['-q', archivePath, '-d', extractDir], { timeout: 15_000 });
        } else {
          await execFileAsync(
            'tar',
            ['--no-same-owner', '--no-same-permissions', '-xzf', archivePath, '-C', extractDir],
            { timeout: 15_000 }
          );
        }
        assertNoSymLinksInTree(extractDir);
        skillSourceDir = findSkillDirInExtractedTree(extractDir);
      } else if (sourceType === 'git') {
        if (!/^https:\/\//i.test(rawSource)) {
          throw new Error('Only HTTPS Git URLs (https://...) are allowed for skill inspection.');
        }
        const dnsCheck = await resolveAndValidateUrlDns(rawSource, { policy: 'public_only' });
        if (!dnsCheck.ok || !dnsCheck.normalized) {
          throw new Error(dnsCheck.error || 'Blocked Git skill source URL');
        }
        const cloneDir = path.join(stagingDir, 'repo');
        await execFileAsync(
          'git',
          ['clone', '--depth', '1', '--single-branch', '--', dnsCheck.normalized, cloneDir],
          {
            timeout: 25_000,
            env: {
              ...process.env,
              GIT_TERMINAL_PROMPT: '0',
              GIT_ALLOW_PROTOCOL: 'https',
            },
          }
        );
        assertNoSymLinksInTree(cloneDir);
        skillSourceDir = findSkillDirInExtractedTree(cloneDir);
      } else if (sourceType === 'url') {
        const { response } = await safeFetchWithUrlGuard(rawSource, { policy: 'public_only', timeoutMs: 15_000 });
        if (!response.ok) throw new Error(`HTTP ${response.status} fetching SKILL.md`);
        const rawText = await response.text();
        if (rawText.length > 512 * 1024) throw new Error('Remote SKILL.md exceeds 512KB cap');
        fs.writeFileSync(path.join(stagingDir, 'SKILL.md'), rawText, 'utf8');
      }

      const scan = scanSkillDirectory(fs.realpathSync(skillSourceDir));
      const stagingToken = `st_${randomUUID().slice(0, 12)}`;
      const report: SkillInspectionReport = {
        stagingToken,
        name: scan.name,
        description: scan.description,
        ...(scan.version ? { version: scan.version } : {}),
        source: rawSource,
        sourceType,
        files: scan.files,
        scripts: scan.scripts,
        hasScripts: scan.hasScripts,
        requestedPermissions: scan.permissions,
        riskFindings: scan.riskFindings,
        valid: scan.valid,
        errors: scan.errors,
        instructionsPreview: scan.instructionsPreview,
      };

      this.stagedInstalls.set(stagingToken, {
        token: stagingToken,
        stagingDir,
        skillSourceDir: fs.realpathSync(skillSourceDir),
        report,
        sha256: scan.sha256,
        createdAt: Date.now(),
      });

      return report;
    } catch (err) {
      try {
        fs.rmSync(stagingDir, { recursive: true, force: true });
      } catch {}
      throw err;
    }
  }

  public installSkill(input: {
    stagingToken: string;
    scope?: 'user' | 'workspace';
    targetWorkspaceId?: string;
    allowScripts?: boolean;
  }): SkillMetadataItem {
    assertSandboxMutationAllowedSync('install_skill');
    this.pruneExpiredStages();
    const staged = this.stagedInstalls.get(input.stagingToken);
    if (!staged) {
      throw new Error('INVALID_OR_EXPIRED_STAGING_TOKEN: Re-inspect the skill before installing.');
    }
    if (!staged.report.valid) {
      throw new Error(`INVALID_SKILL_MANIFEST: ${staged.report.errors.join('; ')}`);
    }

    const scope: 'user' | 'workspace' = input.scope === 'workspace' ? 'workspace' : 'user';
    let targetBaseDir = path.join(os.homedir(), '.lorph', 'skills');

    if (scope === 'workspace') {
      const ws = input.targetWorkspaceId
        ? workspaceManager.getWorkspace(input.targetWorkspaceId)
        : workspaceManager.getActiveWorkspace();
      if (!ws || ws.entryType === 'file') {
        throw new Error('WORKSPACE_REQUIRED: Select a writable directory workspace to install workspace-scoped skill.');
      }
      if (ws.readOnly) {
        throw new Error(`WORKSPACE_READ_ONLY: Workspace "${ws.name}" is read-only.`);
      }
      targetBaseDir = path.join(ws.rootPath, '.lorph', 'skills');
    }

    const slug = staged.report.name.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 64) || 'custom-skill';
    fs.mkdirSync(targetBaseDir, { recursive: true });
    const baseReal = fs.realpathSync(targetBaseDir);
    const destDir = path.join(baseReal, slug);
    const stagingTempDest = path.join(baseReal, `.installing-${slug}-${randomUUID().slice(0, 6)}`);

    try {
      copyDirRecursiveSync(staged.skillSourceDir, stagingTempDest);
      if (fs.existsSync(destDir)) {
        fs.rmSync(destDir, { recursive: true, force: true });
      }
      fs.renameSync(stagingTempDest, destDir);

      const skillId = `${scope}:${slug}`;
      const skillFileReal = fs.realpathSync(path.join(destDir, 'SKILL.md'));
      const internal: DiscoveredSkillInternal = {
        id: skillId,
        name: staged.report.name,
        description: staged.report.description,
        scope,
        sourcePath: skillFileReal,
        hasScripts: staged.report.hasScripts,
        scripts: staged.report.scripts,
        isEnabled: true,
        allowScripts: Boolean(input.allowScripts),
        version: staged.report.version,
        permissions: staged.report.requestedPermissions,
        sourceType: staged.report.sourceType,
        installSource: staged.report.source,
        verified: true,
        installedAt: Date.now(),
        skillDir: fs.realpathSync(destDir),
      };
      this.saveConfigRow(internal, {
        installSource: staged.report.source,
        sourceType: staged.report.sourceType,
        version: staged.report.version,
        integritySha256: staged.sha256,
        permissions: staged.report.requestedPermissions,
        verified: true,
        installedAt: internal.installedAt,
      });
      this.discoverSkills();
      return this.cache.get(skillId)
        ? (({ skillDir: _d, body: _b, ...m }) => m)(this.cache.get(skillId)!)
        : (({ skillDir: _d, body: _b, ...m }) => m)(internal);
    } finally {
      try {
        if (fs.existsSync(stagingTempDest)) fs.rmSync(stagingTempDest, { recursive: true, force: true });
      } catch {}
      try {
        fs.rmSync(staged.stagingDir, { recursive: true, force: true });
      } catch {}
      this.stagedInstalls.delete(input.stagingToken);
    }
  }

  public async updateSkill(skillId: string): Promise<SkillMetadataItem> {
    assertSandboxMutationAllowedSync('update_skill');
    const existing = this.cache.get(skillId);
    if (!existing) throw new Error(`Skill "${skillId}" not found.`);
    const cfg = this.getConfigRow(skillId);
    const installSource = existing.installSource || cfg.installSource;
    const sourceType = (existing.sourceType || cfg.sourceType) as SkillInspectionReport['sourceType'];
    if (!installSource || !['local', 'archive', 'git', 'url'].includes(sourceType || '')) {
      throw new Error(`Skill "${existing.name}" has no updatable external install source recorded.`);
    }
    const report = await this.inspectSkillSource({ source: installSource, sourceType });
    if (!report.valid) {
      throw new Error(`Update inspection failed: ${report.errors.join('; ')}`);
    }
    return this.installSkill({
      stagingToken: report.stagingToken,
      scope: existing.scope,
      allowScripts: existing.allowScripts,
    });
  }

  public validateSkill(skillId: string): {
    ok: boolean;
    skillId: string;
    errors: string[];
    warnings: string[];
    sha256: string;
  } {
    const existing = this.cache.get(skillId);
    if (!existing) {
      return {
        ok: false,
        skillId,
        errors: [`Skill "${skillId}" not found.`],
        warnings: [],
        sha256: '',
      };
    }
    const scan = scanSkillDirectory(fs.realpathSync(existing.skillDir));
    const warnings = scan.riskFindings.map((r) => `[${r.severity}] ${r.file}: ${r.detail}`);
    const cfg = this.getConfigRow(skillId);
    if (cfg.integritySha256 && cfg.integritySha256 !== scan.sha256) {
      warnings.push('Disk content hash differs from recorded install SHA-256 (locally modified).');
    }
    return {
      ok: scan.valid,
      skillId,
      errors: scan.errors,
      warnings,
      sha256: scan.sha256,
    };
  }

  public uninstallSkill(skillId: string): { ok: boolean; removedFiles: boolean } {
    assertSandboxMutationAllowedSync('uninstall_skill');
    const existing = this.cache.get(skillId);
    if (!existing) {
      return { ok: false, removedFiles: false };
    }
    let removedFiles = false;
    try {
      const skillDirReal = fs.realpathSync(existing.skillDir);
      const userSkillsRoot = fs.existsSync(path.join(os.homedir(), '.lorph', 'skills'))
        ? fs.realpathSync(path.join(os.homedir(), '.lorph', 'skills'))
        : '';
      const isManagedDir =
        (userSkillsRoot && skillDirReal.startsWith(userSkillsRoot + path.sep)) ||
        skillDirReal.includes(`${path.sep}.lorph${path.sep}skills${path.sep}`) ||
        skillDirReal.includes(`${path.sep}.skills${path.sep}`);
      if (isManagedDir && fs.existsSync(skillDirReal)) {
        fs.rmSync(skillDirReal, { recursive: true, force: true });
        removedFiles = true;
      }
    } catch {}

    try {
      const db = storageDb.getDatabase();
      db.prepare(`DELETE FROM skill_configs WHERE skill_id = ?`).run(skillId);
    } catch {}
    this.cache.delete(skillId);
    return { ok: true, removedFiles };
  }

  public readSkillInstructions(skillIdOrName: string): {
    ok: boolean;
    skill?: SkillMetadataItem;
    instructions?: string;
    scripts?: string[];
    error?: string;
  } {
    const needle = String(skillIdOrName || '').trim().toLowerCase();
    const matched = Array.from(this.cache.values()).find(
      (s) => s.id.toLowerCase() === needle || s.name.toLowerCase() === needle
    );
    if (!matched) {
      return { ok: false, error: `Skill "${skillIdOrName}" not found.` };
    }
    if (!matched.isEnabled) {
      return { ok: false, error: `Skill "${matched.name}" is disabled in Settings.` };
    }
    const skillDirReal = fs.realpathSync(matched.skillDir);
    const sourcePathReal = fs.realpathSync(matched.sourcePath);
    if (!sourcePathReal.startsWith(skillDirReal + path.sep)) {
      return { ok: false, error: `Skill "${matched.name}" path escapes its skill directory.` };
    }
    const raw = fs.readFileSync(sourcePathReal, 'utf8');
    const parsed = parseYamlFrontmatter(raw);
    const scriptsDir = path.join(skillDirReal, 'scripts');
    let scripts: string[] = [];
    if (fs.existsSync(scriptsDir)) {
      try {
        const scriptsReal = fs.realpathSync(scriptsDir);
        if (scriptsReal.startsWith(skillDirReal + path.sep) && fs.statSync(scriptsReal).isDirectory()) {
          scripts = fs
            .readdirSync(scriptsReal, { withFileTypes: true })
            .filter((e) => e.isFile())
            .map((e) => e.name);
        }
      } catch {}
    }
    const { skillDir: _d, body: _b, ...meta } = matched;
    return {
      ok: true,
      skill: meta,
      instructions: `[SKILL_INSTRUCTIONS:${matched.name}]\n${parsed.body.trim()}\n[/SKILL_INSTRUCTIONS]`,
      scripts,
    };
  }

  public getTools(): RegisteredTool[] {
    return [
      {
        definition: {
          name: 'load_skill',
          description:
            'Lazy-load full instructions from an installed SKILL.md by skill id or name.',
          riskTier: 'read_only',
          source: 'skill',
          parameters: {
            type: 'object',
            properties: {
              skill: { type: 'string', description: 'Skill ID or exact name from installed skills list' },
            },
            required: ['skill'],
          },
        },
        riskTier: 'read_only',
        validateAndSummarize: (raw) => {
          const parsed = z.object({ skill: z.string().min(1) }).safeParse(raw || {});
          if (!parsed.success) return { ok: false, error: 'Missing skill identifier' };
          return { ok: true, parsed: parsed.data, summary: JSON.stringify(parsed.data) };
        },
        execute: async (args) => {
          const res = this.readSkillInstructions(args.skill);
          return {
            ok: res.ok,
            content: res.ok
              ? JSON.stringify({ skill: res.skill?.name, scripts: res.scripts, instructions: res.instructions })
              : res.error || 'Failed to load skill',
          };
        },
      },
      {
        definition: {
          name: 'run_skill_script',
          description:
            'Execute an allowed script file inside an enabled skill scripts/ directory within the sandboxed workspace.',
          riskTier: 'command_exec',
          source: 'skill',
          parameters: {
            type: 'object',
            properties: {
              skill: { type: 'string', description: 'Skill ID or name' },
              script: { type: 'string', description: 'Script filename inside scripts/' },
              args: { type: 'array', items: { type: 'string' }, description: 'Safe scalar CLI arguments' },
            },
            required: ['skill', 'script'],
          },
        },
        riskTier: 'command_exec',
        validateAndSummarize: (raw) => {
          const schema = z.object({
            skill: z.string().min(1),
            script: z.string().min(1).refine((s) => !s.includes('..') && !s.includes('/') && !s.includes('\\')),
            args: z.array(z.string().max(200)).optional().default([]),
          });
          const parsed = schema.safeParse(raw || {});
          if (!parsed.success) {
            return { ok: false, error: parsed.error.issues[0]?.message || 'Invalid skill script parameters' };
          }
          return { ok: true, parsed: parsed.data, summary: JSON.stringify(parsed.data) };
        },
        execute: async (args, ctx) => {
          const sandboxBlockReason = getSandboxMutationBlockReasonSync();
          if (sandboxBlockReason) {
            return { ok: false, content: `SANDBOX_BLOCKED: ${sandboxBlockReason}` };
          }
          const needle = String(args.skill || '').toLowerCase();
          const skill = Array.from(this.cache.values()).find(
            (s) => s.id.toLowerCase() === needle || s.name.toLowerCase() === needle
          );
          if (!skill) return { ok: false, content: `Skill "${args.skill}" not found.` };
          if (!skill.isEnabled) return { ok: false, content: `Skill "${skill.name}" is disabled.` };
          if (!skill.allowScripts) {
            return {
              ok: false,
              content: `SKILL_SCRIPT_BLOCKED: Script execution is disabled for skill "${skill.name}". Enable "allowScripts" in Settings if trusted.`,
            };
          }
          if (!ctx.workspace) return { ok: false, content: 'Active workspace is required to run skill script.' };

          const skillDirReal = fs.realpathSync(skill.skillDir);
          const candidateScriptsDir = path.join(skillDirReal, 'scripts');
          if (!fs.existsSync(candidateScriptsDir)) {
            return { ok: false, content: `Skill "${skill.name}" has no scripts directory.` };
          }
          const scriptsRoot = fs.realpathSync(candidateScriptsDir);
          if (!scriptsRoot.startsWith(skillDirReal + path.sep) || !fs.statSync(scriptsRoot).isDirectory()) {
            return { ok: false, content: 'SKILL_SCRIPT_ESCAPE_BLOCKED: Invalid scripts directory.' };
          }
          const candidateScriptPath = path.join(scriptsRoot, args.script);
          if (!fs.existsSync(candidateScriptPath)) {
            return { ok: false, content: `Skill script "${args.script}" not found.` };
          }
          const scriptPath = fs.realpathSync(candidateScriptPath);
          if (!scriptPath.startsWith(scriptsRoot + path.sep) || !fs.statSync(scriptPath).isFile()) {
            return { ok: false, content: 'SKILL_SCRIPT_ESCAPE_BLOCKED: Invalid script path.' };
          }
          const quotedArgs = (args.args as string[]).map((a) => `'${a.replace(/'/g, "'\\''")}'`).join(' ');
          const res = await executionService.execute({
            workspaceRoot: ctx.workspace.rootPath,
            command: `${JSON.stringify(scriptPath)}${quotedArgs ? ` ${quotedArgs}` : ''}`,
            allowNetwork: false,
            signal: ctx.signal,
          });
          return { ok: res.ok, content: JSON.stringify(res) };
        },
      },
    ];
  }
}

export const skillLoader = new SkillLoader();
