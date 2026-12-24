import fs from 'node:fs';
import path from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { compileSafeSearchRegex, isSensitivePath } from './filesystemService';

const execFileAsync = promisify(execFile);

export interface ProjectOverviewResult {
  rootPath: string;
  projectType: string[];
  packageManager: string | null;
  name?: string;
  totalFiles: number;
  monorepoWorkspaces: string[];
  languageBreakdown: Array<{ language: string; files: number }>;
  moduleDirectoryMap: Array<{ directory: string; files: number }>;
  scripts: Record<string, string>;
  entryPoints: string[];
  topDirectories: string[];
  keyConfigFiles: string[];
  summaryLine: string;
  censusTruncated?: boolean;
  cachedAt: number;
}

export interface ProjectContentMatch {
  path: string;
  line: number;
  column?: number;
  preview: string;
}

export interface ProjectSearchContentResult {
  rootPath: string;
  query: string;
  engine: 'rg' | 'node';
  truncated: boolean;
  matches: ProjectContentMatch[];
}

export interface ProjectSymbolEntry {
  name: string;
  kind: 'function' | 'class' | 'interface' | 'type' | 'enum' | 'const' | 'method' | 'struct';
  path: string;
  line: number;
  signature: string;
}

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'coverage',
  '.cache',
  '.next',
  '.nuxt',
  '.turbo',
  '__pycache__',
  '.venv',
  'venv',
  'target',
  '.svelte-kit',
  'out',
]);

const CODE_EXTENSIONS = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
  '.py', '.go', '.rs', '.java', '.kt', '.rb',
  '.php', '.c', '.cpp', '.h', '.hpp', '.cs',
  '.json', '.yaml', '.yml', '.toml', '.md', '.sql', '.sh',
  '.css', '.scss', '.html', '.svelte', '.vue',
]);

const EXT_TO_LANGUAGE: Record<string, string> = {
  '.ts': 'TypeScript',
  '.tsx': 'TypeScript React',
  '.js': 'JavaScript',
  '.jsx': 'JavaScript React',
  '.mjs': 'JavaScript',
  '.cjs': 'JavaScript',
  '.py': 'Python',
  '.go': 'Go',
  '.rs': 'Rust',
  '.java': 'Java',
  '.kt': 'Kotlin',
  '.rb': 'Ruby',
  '.php': 'PHP',
  '.c': 'C',
  '.cpp': 'C++',
  '.h': 'C/C++ Header',
  '.hpp': 'C++ Header',
  '.cs': 'C#',
  '.sql': 'SQL',
  '.sh': 'Shell',
  '.css': 'CSS',
  '.scss': 'SCSS',
  '.html': 'HTML',
  '.svelte': 'Svelte',
  '.vue': 'Vue',
  '.json': 'JSON',
  '.yaml': 'YAML',
  '.yml': 'YAML',
  '.toml': 'TOML',
  '.md': 'Markdown',
};

function expandHome(inputPath: string): string {
  const raw = (inputPath || '').trim();
  if (!raw || raw === '~') return process.env.HOME || '/';
  if (raw.startsWith('~/')) return path.join(process.env.HOME || '/', raw.slice(2));
  return raw;
}

function safeCanonicalDir(rawPath: string): string {
  const expanded = expandHome(rawPath);
  const resolved = path.resolve(expanded);
  const real = fs.realpathSync(resolved);
  const st = fs.statSync(real);
  if (!st.isDirectory()) {
    throw new Error(`NOT_A_DIRECTORY: "${resolved}" is not a directory`);
  }
  return real;
}

function readJsonSafe(filePath: string): any | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

class ProjectIntelligenceService {
  private overviewCache = new Map<string, { mtimeMs: number; expiresAt: number; data: ProjectOverviewResult }>();
  private symbolCache = new Map<string, { mtimeMs: number; symbols: ProjectSymbolEntry[] }>();
  private rgAvailableCache: boolean | null = null;

  private isRipgrepAvailableSync(): boolean {
    if (this.rgAvailableCache !== null) return this.rgAvailableCache;
    try {
      execFileSync('rg', ['--version'], { timeout: 1500, stdio: 'ignore' });
      this.rgAvailableCache = true;
    } catch {
      this.rgAvailableCache = false;
    }
    return this.rgAvailableCache;
  }

  private async isRipgrepAvailable(): Promise<boolean> {
    return this.isRipgrepAvailableSync();
  }

  /**
   * Collects relative file paths rapidly using ripgrep (--files) across huge repos (100k+ files)
   * with a fast bounded Node traversal fallback.
   */
  private collectProjectRelativeFilesSync(rootPath: string, limit = 120_000): {
    relPaths: string[];
    truncated: boolean;
  } {
    if (this.isRipgrepAvailableSync()) {
      try {
        const stdout = execFileSync(
          'rg',
          [
            '--files',
            '--no-messages',
            '--glob', '!.git/**',
            '--glob', '!node_modules/**',
            '--glob', '!dist/**',
            '--glob', '!build/**',
            '--glob', '!coverage/**',
            '--glob', '!.next/**',
            '--glob', '!.nuxt/**',
            '--glob', '!target/**',
            '--glob', '!__pycache__/**',
            '--glob', '!.venv/**',
            '--glob', '!venv/**',
          ],
          {
            cwd: rootPath,
            encoding: 'utf8',
            timeout: 2500,
            maxBuffer: 16 * 1024 * 1024,
          }
        );
        const lines = String(stdout || '')
          .split(/\r?\n/)
          .filter(Boolean);
        const truncated = lines.length > limit;
        return {
          relPaths: truncated ? lines.slice(0, limit) : lines,
          truncated,
        };
      } catch {
        // Fall back smoothly to bounded Node directory walk
      }
    }

    const absFiles = this.walkSourceFiles(rootPath, Math.min(limit, 30_000), 1200);
    return {
      relPaths: absFiles.map((abs) => path.relative(rootPath, abs) || path.basename(abs)),
      truncated: absFiles.length >= Math.min(limit, 30_000),
    };
  }

  public inspectProjectOverview(rootPathInput: string): ProjectOverviewResult {
    const rootPath = safeCanonicalDir(rootPathInput);
    const st = fs.statSync(rootPath);
    const cached = this.overviewCache.get(rootPath);
    if (cached && cached.mtimeMs === st.mtimeMs && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const entries = fs.readdirSync(rootPath, { withFileTypes: true });
    const entryNames = new Set(entries.map((e) => e.name));
    const topDirectories = entries
      .filter((e) => e.isDirectory() && !e.name.startsWith('.') && !IGNORED_DIRS.has(e.name))
      .map((e) => e.name)
      .sort()
      .slice(0, 30);

    const projectType: string[] = [];
    let packageManager: string | null = null;
    let projectName: string | undefined;
    let scripts: Record<string, string> = {};
    const keyConfigFiles: string[] = [];
    const monorepoWorkspaces: string[] = [];

    const pkgPath = path.join(rootPath, 'package.json');
    const pkg = readJsonSafe(pkgPath);
    if (pkg && typeof pkg === 'object') {
      projectType.push('Node/JS');
      keyConfigFiles.push('package.json');
      if (typeof pkg.name === 'string') projectName = pkg.name;
      if (pkg.scripts && typeof pkg.scripts === 'object') {
        scripts = Object.fromEntries(
          Object.entries(pkg.scripts).slice(0, 20).map(([k, v]) => [k, String(v)])
        );
      }
      if (Array.isArray(pkg.workspaces)) {
        monorepoWorkspaces.push(...pkg.workspaces.map((w: unknown) => String(w)).slice(0, 20));
      } else if (pkg.workspaces && Array.isArray(pkg.workspaces.packages)) {
        monorepoWorkspaces.push(...pkg.workspaces.packages.map((w: unknown) => String(w)).slice(0, 20));
      }
      const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
      if (deps.typescript) projectType.push('TypeScript');
      if (deps.react) projectType.push('React');
      if (deps.next) projectType.push('Next.js');
      if (deps.vite) projectType.push('Vite');
      if (deps.vue) projectType.push('Vue');
      if (deps.svelte) projectType.push('Svelte');
      if (deps.express || deps.fastify || deps.hono || deps['@nestjs/core']) projectType.push('Backend API');
      if (deps.vitest || deps.jest || deps.mocha) projectType.push('Tested');

      if (typeof pkg.packageManager === 'string') {
        packageManager = pkg.packageManager.split('@')[0];
      }
    }

    if (!packageManager) {
      if (entryNames.has('pnpm-lock.yaml')) packageManager = 'pnpm';
      else if (entryNames.has('package-lock.json')) packageManager = 'npm';
      else if (entryNames.has('yarn.lock')) packageManager = 'yarn';
      else if (entryNames.has('bun.lockb') || entryNames.has('bun.lock')) packageManager = 'bun';
      else if (entryNames.has('uv.lock')) packageManager = 'uv';
      else if (entryNames.has('poetry.lock')) packageManager = 'poetry';
    }

    const configCandidates = [
      'tsconfig.json',
      'pnpm-workspace.yaml',
      'turbo.json',
      'nx.json',
      'vite.config.ts',
      'vite.config.js',
      'next.config.mjs',
      'next.config.ts',
      'pyproject.toml',
      'requirements.txt',
      'Cargo.toml',
      'go.mod',
      'Makefile',
      'Dockerfile',
      'docker-compose.yml',
      '.env.example',
    ];
    for (const c of configCandidates) {
      if (entryNames.has(c)) {
        keyConfigFiles.push(c);
        if (c === 'pyproject.toml' || c === 'requirements.txt') projectType.push('Python');
        if (c === 'Cargo.toml') projectType.push('Rust');
        if (c === 'go.mod') projectType.push('Go');
        if (c === 'pnpm-workspace.yaml' || c === 'turbo.json' || c === 'nx.json') {
          if (!monorepoWorkspaces.includes(c)) monorepoWorkspaces.push(c);
        }
      }
    }

    // Fast recursive file census for deep module map & language breakdown
    const census = this.collectProjectRelativeFilesSync(rootPath, 120_000);
    const langCounts = new Map<string, number>();
    const dirCounts = new Map<string, number>();
    const discoveredEntries: string[] = [];
    const entryNameSet = new Set([
      'server.ts',
      'server.js',
      'main.tsx',
      'main.ts',
      'main.js',
      'App.tsx',
      'index.ts',
      'index.js',
      'app.py',
      'main.py',
      'main.go',
      'main.rs',
      'lib.rs',
    ]);

    for (const rawRel of census.relPaths) {
      const rel = rawRel.replace(/\\/g, '/');
      const ext = path.extname(rel).toLowerCase();
      const lang = EXT_TO_LANGUAGE[ext];
      if (lang) {
        langCounts.set(lang, (langCounts.get(lang) || 0) + 1);
        if (!['JSON', 'YAML', 'TOML', 'Markdown'].includes(lang) && !projectType.includes(lang)) {
          if (langCounts.get(lang)! >= 3) {
            projectType.push(lang);
          }
        }
      }

      const parts = rel.split('/').filter(Boolean);
      if (parts.length >= 2) {
        const key = parts.length >= 3 && ['src', 'server', 'apps', 'packages', 'services', 'cmd', 'internal', 'lib'].includes(parts[0])
          ? `${parts[0]}/${parts[1]}`
          : parts[0];
        dirCounts.set(key, (dirCounts.get(key) || 0) + 1);
      } else {
        dirCounts.set('.', (dirCounts.get('.') || 0) + 1);
      }

      const base = parts[parts.length - 1];
      if (parts.length <= 3 && entryNameSet.has(base)) {
        discoveredEntries.push(rel);
      }

      if (parts.length === 2 && ['apps', 'packages', 'services', 'crates', 'modules'].includes(parts[0])) {
        if (['package.json', 'Cargo.toml', 'pyproject.toml', 'go.mod'].includes(base)) {
          monorepoWorkspaces.push(parts[0] + '/*');
        }
      }
    }

    const entryCandidates = [
      'server.ts',
      'server.js',
      'src/main.tsx',
      'src/main.ts',
      'src/App.tsx',
      'src/index.ts',
      'src/index.js',
      'index.ts',
      'index.js',
      'app.py',
      'main.py',
      'main.go',
      'src/main.rs',
    ];
    const staticEntries = entryCandidates.filter((rel) => {
      try {
        return fs.existsSync(path.join(rootPath, rel));
      } catch {
        return false;
      }
    });
    const entryPoints = Array.from(new Set([...staticEntries, ...discoveredEntries])).slice(0, 16);

    const languageBreakdown = Array.from(langCounts.entries())
      .map(([language, files]) => ({ language, files }))
      .sort((a, b) => b.files - a.files)
      .slice(0, 12);

    const moduleDirectoryMap = Array.from(dirCounts.entries())
      .map(([directory, files]) => ({ directory, files }))
      .sort((a, b) => b.files - a.files)
      .slice(0, 24);

    const uniqueTypes = Array.from(new Set(projectType));
    const uniqueWorkspaces = Array.from(new Set(monorepoWorkspaces)).slice(0, 20);
    const scriptKeys = Object.keys(scripts);
    const summaryLine = `${projectName || path.basename(rootPath)} [${uniqueTypes.join(', ') || 'Generic'}]${
      packageManager ? ` via ${packageManager}` : ''
    } · ${census.relPaths.length}${census.truncated ? '+' : ''} files${
      moduleDirectoryMap.length
        ? `; modules: ${moduleDirectoryMap.slice(0, 6).map((m) => `${m.directory}(${m.files})`).join(', ')}`
        : ''
    }${entryPoints.length ? `; entries: ${entryPoints.slice(0, 4).join(', ')}` : ''}${
      scriptKeys.length ? `; scripts: ${scriptKeys.slice(0, 6).join(', ')}` : ''
    }`;

    const data: ProjectOverviewResult = {
      rootPath,
      projectType: uniqueTypes,
      packageManager,
      ...(projectName ? { name: projectName } : {}),
      totalFiles: census.relPaths.length,
      monorepoWorkspaces: uniqueWorkspaces,
      languageBreakdown,
      moduleDirectoryMap,
      scripts,
      entryPoints,
      topDirectories,
      keyConfigFiles: Array.from(new Set(keyConfigFiles)),
      summaryLine,
      ...(census.truncated ? { censusTruncated: true } : {}),
      cachedAt: Date.now(),
    };

    this.overviewCache.set(rootPath, { mtimeMs: st.mtimeMs, expiresAt: Date.now() + 30_000, data });
    return data;
  }

  public async searchProjectContent(options: {
    rootPath: string;
    query: string;
    regex?: boolean;
    caseSensitive?: boolean;
    subPath?: string;
    maxMatches?: number;
  }): Promise<ProjectSearchContentResult> {
    const baseRoot = safeCanonicalDir(options.rootPath);
    const searchRoot = options.subPath
      ? path.resolve(baseRoot, options.subPath)
      : baseRoot;
    const realSearchRoot = fs.realpathSync(searchRoot);
    if (realSearchRoot !== baseRoot && !realSearchRoot.startsWith(baseRoot + path.sep)) {
      throw new Error('PATH_TRAVERSAL_BLOCKED: subPath escapes project root');
    }

    const query = String(options.query || '').trim();
    if (!query) throw new Error('Search query cannot be empty');

    const compiledRegex = options.regex
      ? compileSafeSearchRegex(query, options.caseSensitive ? '' : 'i')
      : null;

    const maxMatches = Math.min(200, Math.max(1, options.maxMatches || 60));

    if (await this.isRipgrepAvailable()) {
      try {
        const rgArgs = [
          '--json',
          '--no-messages',
          '--max-filesize',
          '2M',
          ...(options.regex ? [] : ['--fixed-strings']),
          ...(options.caseSensitive ? [] : ['--ignore-case']),
          '--glob', '!.git/**',
          '--glob', '!node_modules/**',
          '--glob', '!dist/**',
          '--glob', '!build/**',
          '--glob', '!coverage/**',
          '--glob', '!.env',
          '--glob', '!.env.*',
          '--',
          query,
          realSearchRoot,
        ];
        const { stdout } = await execFileAsync('rg', rgArgs, {
          timeout: 10000,
          maxBuffer: 6 * 1024 * 1024,
        }).catch((err: any) => {
          // rg exits with status 1 when zero matches are found
          if (err && typeof err.code === 'number' && err.code === 1) {
            return { stdout: err.stdout || '' };
          }
          throw err;
        });

        const matches: ProjectContentMatch[] = [];
        for (const rawLine of String(stdout || '').split(/\r?\n/)) {
          if (!rawLine) continue;
          try {
            const parsed = JSON.parse(rawLine);
            if (parsed.type === 'match' && parsed.data) {
              const absFile = String(parsed.data.path?.text || '');
              if (!absFile || isSensitivePath(absFile)) continue;
              const rel = path.relative(baseRoot, absFile) || path.basename(absFile);
              const lineNum = Number(parsed.data.line_number || 1);
              const text = String(parsed.data.lines?.text || '').replace(/\r?\n$/, '').slice(0, 240);
              const col = parsed.data.submatches?.[0]?.start;
              matches.push({
                path: rel,
                line: lineNum,
                ...(typeof col === 'number' ? { column: col + 1 } : {}),
                preview: text,
              });
              if (matches.length >= maxMatches) {
                return { rootPath: baseRoot, query, engine: 'rg', truncated: true, matches };
              }
            }
          } catch {}
        }
        return { rootPath: baseRoot, query, engine: 'rg', truncated: false, matches };
      } catch {
        // Fallback smoothly to Node search below
      }
    }

    const matcher = compiledRegex;
    const needle = options.caseSensitive ? query : query.toLowerCase();
    const matches: ProjectContentMatch[] = [];
    let truncated = false;

    const files = this.walkSourceFiles(realSearchRoot, 12000, 3000);
    for (const fileAbs of files) {
      if (isSensitivePath(fileAbs)) continue;
      let buf: Buffer;
      try {
        const st = fs.statSync(fileAbs);
        if (st.size > 2 * 1024 * 1024) continue;
        buf = fs.readFileSync(fileAbs);
      } catch {
        continue;
      }
      if (buf.subarray(0, 8192).includes(0)) continue;
      const lines = buf.toString('utf8').split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const lineText = lines[i];
        const hit = matcher
          ? matcher.test(lineText)
          : (options.caseSensitive ? lineText : lineText.toLowerCase()).includes(needle);
        if (hit) {
          matches.push({
            path: path.relative(baseRoot, fileAbs) || path.basename(fileAbs),
            line: i + 1,
            preview: lineText.slice(0, 240),
          });
          if (matches.length >= maxMatches) {
            truncated = true;
            return { rootPath: baseRoot, query, engine: 'node', truncated, matches };
          }
        }
      }
    }

    return { rootPath: baseRoot, query, engine: 'node', truncated, matches };
  }

  public findProjectSymbols(options: {
    rootPath: string;
    query: string;
    kind?: ProjectSymbolEntry['kind'];
    maxResults?: number;
  }): { rootPath: string; query: string; totalIndexedFiles: number; symbols: ProjectSymbolEntry[] } {
    const baseRoot = safeCanonicalDir(options.rootPath);
    const query = String(options.query || '').trim().toLowerCase();
    if (!query) throw new Error('Symbol query cannot be empty');
    const maxResults = Math.min(120, Math.max(1, options.maxResults || 40));

    let candidateFiles: string[] = [];
    let totalIndexedFiles = 0;

    // Fast path: use ripgrep across 100k+ files to locate only candidate files containing the query token!
    if (this.isRipgrepAvailableSync()) {
      try {
        const stdout = execFileSync(
          'rg',
          [
            '--files-with-matches',
            '--ignore-case',
            '--fixed-strings',
            '--no-messages',
            '--max-filesize', '1M',
            '--glob', '!.git/**',
            '--glob', '!node_modules/**',
            '--glob', '!dist/**',
            '--glob', '!build/**',
            '--glob', '!coverage/**',
            '--glob', '*.{ts,tsx,js,jsx,mjs,cjs,py,go,rs,java,kt,cs,cpp,c,php,rb}',
            options.query.trim(),
            baseRoot,
          ],
          {
            encoding: 'utf8',
            timeout: 4000,
            maxBuffer: 4 * 1024 * 1024,
          }
        );
        candidateFiles = String(stdout || '')
          .split(/\r?\n/)
          .filter(Boolean)
          .slice(0, 600);
        totalIndexedFiles = candidateFiles.length;
      } catch (err: any) {
        if (err && typeof err.code === 'number' && err.code === 1) {
          candidateFiles = [];
          totalIndexedFiles = 0;
        } else {
          candidateFiles = this.walkSourceFiles(baseRoot, 15000, 1500);
          totalIndexedFiles = candidateFiles.length;
        }
      }
    } else {
      candidateFiles = this.walkSourceFiles(baseRoot, 15000, 1500);
      totalIndexedFiles = candidateFiles.length;
    }

    const allMatches: ProjectSymbolEntry[] = [];

    for (const fileAbs of candidateFiles) {
      if (isSensitivePath(fileAbs)) continue;
      const ext = path.extname(fileAbs).toLowerCase();
      if (!['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.py', '.go', '.rs', '.java', '.kt', '.cs', '.cpp', '.c', '.php', '.rb'].includes(ext)) continue;

      let st: fs.Stats;
      try {
        st = fs.statSync(fileAbs);
        if (st.size > 1024 * 1024) continue;
      } catch {
        continue;
      }

      const symbols = this.extractFileSymbols(baseRoot, fileAbs, st.mtimeMs);
      for (const sym of symbols) {
        if (options.kind && sym.kind !== options.kind) continue;
        if (sym.name.toLowerCase().includes(query) || sym.signature.toLowerCase().includes(query)) {
          allMatches.push(sym);
          if (allMatches.length >= maxResults * 2) break;
        }
      }
      if (allMatches.length >= maxResults * 2) break;
    }

    allMatches.sort((a, b) => {
      const aExact = a.name.toLowerCase() === query ? 0 : 1;
      const bExact = b.name.toLowerCase() === query ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;
      const aStarts = a.name.toLowerCase().startsWith(query) ? 0 : 1;
      const bStarts = b.name.toLowerCase().startsWith(query) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return a.name.localeCompare(b.name);
    });

    return {
      rootPath: baseRoot,
      query: options.query,
      totalIndexedFiles,
      symbols: allMatches.slice(0, maxResults),
    };
  }

  private extractFileSymbols(baseRoot: string, fileAbs: string, mtimeMs: number): ProjectSymbolEntry[] {
    const cached = this.symbolCache.get(fileAbs);
    if (cached && cached.mtimeMs === mtimeMs) {
      return cached.symbols;
    }

    let text = '';
    try {
      text = fs.readFileSync(fileAbs, 'utf8');
    } catch {
      return [];
    }

    const relPath = path.relative(baseRoot, fileAbs) || path.basename(fileAbs);
    const lines = text.split(/\r?\n/);
    const out: ProjectSymbolEntry[] = [];
    const ext = path.extname(fileAbs).toLowerCase();

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('*')) continue;

      if (ext === '.py') {
        const fnMatch = /^(?:async\s+)?def\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/.exec(trimmed);
        if (fnMatch) {
          out.push({ name: fnMatch[1], kind: 'function', path: relPath, line: i + 1, signature: trimmed.slice(0, 160) });
          continue;
        }
        const clsMatch = /^class\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(trimmed);
        if (clsMatch) {
          out.push({ name: clsMatch[1], kind: 'class', path: relPath, line: i + 1, signature: trimmed.slice(0, 160) });
        }
        continue;
      }

      if (ext === '.go') {
        const fnMatch = /^func\s+(?:\([^)]+\)\s*)?([A-Za-z_][A-Za-z0-9_]*)\s*\(/.exec(trimmed);
        if (fnMatch) {
          out.push({ name: fnMatch[1], kind: 'function', path: relPath, line: i + 1, signature: trimmed.slice(0, 160) });
          continue;
        }
        const typeMatch = /^type\s+([A-Za-z_][A-Za-z0-9_]*)\s+(struct|interface)/.exec(trimmed);
        if (typeMatch) {
          out.push({
            name: typeMatch[1],
            kind: typeMatch[2] === 'interface' ? 'interface' : 'struct',
            path: relPath,
            line: i + 1,
            signature: trimmed.slice(0, 160),
          });
        }
        continue;
      }

      if (ext === '.rs') {
        const rsMatch = /^(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(fn|struct|enum|trait|type)\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(trimmed);
        if (rsMatch) {
          const k = rsMatch[1] === 'fn' ? 'function' : rsMatch[1] === 'trait' ? 'interface' : (rsMatch[1] as ProjectSymbolEntry['kind']);
          out.push({ name: rsMatch[2], kind: k, path: relPath, line: i + 1, signature: trimmed.slice(0, 160) });
        }
        continue;
      }

      // TS / JS patterns
      const fnMatch = /^(?:export\s+(?:default\s+)?)?(?:async\s+)?function\s+([A-Za-z_$][A-Za-z0-9_$]*)/.exec(trimmed);
      if (fnMatch) {
        out.push({ name: fnMatch[1], kind: 'function', path: relPath, line: i + 1, signature: trimmed.slice(0, 160) });
        continue;
      }
      const declMatch = /^(?:export\s+(?:declare\s+|abstract\s+)?)?(class|interface|type|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)/.exec(trimmed);
      if (declMatch) {
        out.push({
          name: declMatch[2],
          kind: declMatch[1] as ProjectSymbolEntry['kind'],
          path: relPath,
          line: i + 1,
          signature: trimmed.slice(0, 160),
        });
        continue;
      }
      const constMatch = /^export\s+(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=/.exec(trimmed);
      if (constMatch) {
        out.push({
          name: constMatch[1],
          kind: 'const',
          path: relPath,
          line: i + 1,
          signature: trimmed.slice(0, 160),
        });
        continue;
      }
      const methodMatch = /^(?:public|private|protected)?\s*(?:async\s+)?([A-Za-z_$][A-Za-z0-9_$]*)\s*\([^)]*\)\s*(?::\s*[^{]+)?\{$/.exec(trimmed);
      if (methodMatch && !['if', 'for', 'while', 'switch', 'catch', 'constructor'].includes(methodMatch[1])) {
        out.push({
          name: methodMatch[1],
          kind: 'method',
          path: relPath,
          line: i + 1,
          signature: trimmed.slice(0, 160),
        });
      }
    }

    if (this.symbolCache.size > 1500) {
      const oldest = this.symbolCache.keys().next().value;
      if (oldest) this.symbolCache.delete(oldest);
    }
    this.symbolCache.set(fileAbs, { mtimeMs, symbols: out });
    return out;
  }

  private walkSourceFiles(rootDir: string, limit: number, maxDurationMs = 1500): string[] {
    const out: string[] = [];
    const stack: string[] = [rootDir];
    const visited = new Set<string>();
    const deadline = Date.now() + maxDurationMs;

    while (stack.length > 0 && out.length < limit) {
      if (out.length % 250 === 0 && Date.now() > deadline) break;
      const dir = stack.pop()!;
      if (visited.has(dir)) continue;
      visited.add(dir);

      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        continue;
      }

      for (const entry of entries) {
        if (out.length >= limit) break;
        if (IGNORED_DIRS.has(entry.name)) continue;
        if (entry.name.startsWith('.') && entry.name !== '.env.example') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase();
          if (CODE_EXTENSIONS.has(ext) || !ext) {
            out.push(full);
          }
        }
      }
    }
    return out;
  }
}

export const projectIntelligence = new ProjectIntelligenceService();
