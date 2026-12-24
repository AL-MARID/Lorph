import fs from 'node:fs';
import path from 'node:path';
import type { LiveWorkspaceSitemapState, SitemapFlowEdge, SitemapNode } from '../../src/types';

// Standalone Sitemap & User Flow Engine: zero imports from codeGraphEngine.ts
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.playwright-cli']);
const SENSITIVE_NAME_RE =
  /^(?:\.env(?:\.(?!example$|sample$|template$)[a-z0-9_.-]+)?|master\.key|lorph\.db(?:-wal|-shm|-journal)?|id_(?:rsa|dsa|ed25519|ecdsa)(?:\.pub)?|\.git-credentials|\.netrc|\.npmrc|\.pypirc)$/i;
const SENSITIVE_DIR_RE = /^(?:\.ssh|\.gnupg|\.docker|\.kube)$/i;

interface SitemapCacheEntry {
  state: LiveWorkspaceSitemapState;
  watcher?: fs.FSWatcher;
  dirty: boolean;
  debounceTimer?: ReturnType<typeof setTimeout>;
}

const sitemapCache = new Map<string, SitemapCacheEntry>();

function isExcludedSensitiveName(name: string): boolean {
  return SENSITIVE_NAME_RE.test(name) || SENSITIVE_DIR_RE.test(name);
}

function scanWorkspaceSync(rootPath: string): LiveWorkspaceSitemapState {
  const resolvedRoot = path.resolve(rootPath || process.cwd());
  const nodes: SitemapNode[] = [];
  const flows: SitemapFlowEdge[] = [];
  const nodeIds = new Set<string>();
  let excludedSensitiveCount = 0;
  const excludedSet = new Set<string>();

  const addNode = (node: SitemapNode) => {
    if (nodeIds.has(node.id)) return;
    nodeIds.add(node.id);
    nodes.push(node);
  };

  const addFlow = (from: string, to: string, trigger: string) => {
    if (!flows.some((f) => f.from === from && f.to === to && f.trigger === trigger)) {
      flows.push({ from, to, trigger });
    }
  };

  const filesToScan: Array<{ abs: string; rel: string }> = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 5 || filesToScan.length >= 260) return;
    let ents: fs.Dirent[];
    try {
      ents = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of ents) {
      if (SKIP_DIRS.has(ent.name) || ent.isSymbolicLink()) continue;
      if (isExcludedSensitiveName(ent.name)) {
        excludedSensitiveCount++;
        excludedSet.add(ent.name.startsWith('.env') ? '.env*' : ent.name);
        continue;
      }
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(full, depth + 1);
      } else if (ent.isFile() && /\.(?:tsx|ts|jsx|js)$/.test(ent.name)) {
        filesToScan.push({ abs: full, rel: path.relative(resolvedRoot, full).replace(/\\/g, '/') });
      }
    }
  };

  walk(resolvedRoot, 0);

  // Core app entry node
  addNode({
    id: 'view:AppRoot',
    label: 'LORPH Workspace',
    kind: 'view',
    path: '/',
    sourceFile: 'src/App.tsx',
    line: 1,
  });

  const modalTriggerMap = new Map<string, string>();

  for (const f of filesToScan) {
    let text = '';
    try {
      const st = fs.statSync(f.abs);
      if (st.size > 400 * 1024) continue;
      text = fs.readFileSync(f.abs, 'utf8');
    } catch {
      continue;
    }

    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Express HTTP API endpoints -> api_route nodes
      const apiMatch = line.match(/\bapp\.(get|post|put|patch|delete)\(\s*["'`](\/api\/[^"'`]+)["'`]/i);
      if (apiMatch) {
        const method = apiMatch[1].toUpperCase();
        const route = apiMatch[2];
        const routeId = `api:${method} ${route}`;
        addNode({
          id: routeId,
          label: `${method} ${route}`,
          kind: 'api_route',
          path: route,
          sourceFile: f.rel,
          line: i + 1,
        });
      }

      // Frontend Modal / Panel components mounted in JSX
      const jsxCompMatch = line.match(/<([A-Z][A-Za-z0-9]*(?:Modal|Panel|Widget|Sidebar|Dialog|Viewport))\b/);
      if (jsxCompMatch && f.rel.startsWith('src/')) {
        const compName = jsxCompMatch[1];
        const kind = compName.includes('Modal') || compName.includes('Dialog') ? 'modal' : 'view';
        const compId = `${kind}:${compName}`;
        addNode({
          id: compId,
          label: compName.replace(/(Modal|Panel|Widget|Dialog)$/, ' $1').trim(),
          kind,
          path: `#${compName.toLowerCase()}`,
          sourceFile: f.rel,
          line: i + 1,
        });
        const parentId =
          f.rel === 'src/App.tsx'
            ? 'view:AppRoot'
            : `view:${path.posix.basename(f.rel, path.posix.extname(f.rel))}`;
        if (parentId !== compId) {
          addFlow(parentId, compId, kind === 'modal' ? 'User opens dialog' : 'Renders view');
        }
        modalTriggerMap.set(compName, compId);
      }

      // Client API calls inside src/ -> user-to-API transition edges
      const clientApiMatch = line.match(/fetch\(\s*[`'"](\/api\/[^`'"]+)[`'"]/);
      if (clientApiMatch && f.rel.startsWith('src/')) {
        const rawApi = clientApiMatch[1].replace(/\$\{[^}]+\}/g, ':id').split('?')[0];
        const srcViewId = `view:${path.posix.basename(f.rel, path.posix.extname(f.rel))}`;
        addNode({
          id: srcViewId,
          label: path.posix.basename(f.rel, path.posix.extname(f.rel)),
          kind: 'view',
          path: `#${path.posix.basename(f.rel, path.posix.extname(f.rel)).toLowerCase()}`,
          sourceFile: f.rel,
          line: 1,
        });
        const matchingApiNode = nodes.find((n) => n.kind === 'api_route' && n.path === rawApi);
        const apiId = matchingApiNode?.id || `api:CALL ${rawApi}`;
        if (!matchingApiNode) {
          addNode({
            id: apiId,
            label: rawApi,
            kind: 'api_route',
            path: rawApi,
            sourceFile: f.rel,
            line: i + 1,
          });
        }
        addFlow(srcViewId, apiId, 'Client action request');
      }
    }
  }

  return {
    engine: 'LORPH Sitemap & User Flow Engine',
    rootPath: resolvedRoot,
    nodes: nodes.slice(0, 120),
    flows: flows.slice(0, 160),
    excludedSensitiveCount,
    excludedPatterns: Array.from(excludedSet),
    scannedAt: Date.now(),
  };
}

function ensureWatcher(rootPath: string, entry: SitemapCacheEntry): void {
  if (entry.watcher) return;
  try {
    const srcDir = fs.existsSync(path.join(rootPath, 'src')) ? path.join(rootPath, 'src') : rootPath;
    const watcher = fs.watch(srcDir, { recursive: false }, (_event, filename) => {
      if (filename && isExcludedSensitiveName(String(filename))) return;
      entry.dirty = true;
      if (entry.debounceTimer) clearTimeout(entry.debounceTimer);
      entry.debounceTimer = setTimeout(() => {
        try {
          entry.state = scanWorkspaceSync(rootPath);
          entry.dirty = false;
        } catch {}
      }, 600);
      entry.debounceTimer.unref?.();
    });
    watcher.on('error', () => {});
    watcher.unref?.();
    entry.watcher = watcher;
  } catch {}
}

export function scanSitemapAndUserFlow(rootPath = process.cwd(), force = false): LiveWorkspaceSitemapState {
  const resolvedRoot = path.resolve(rootPath || process.cwd());
  let entry = sitemapCache.get(resolvedRoot);
  if (!entry || force || entry.dirty || Date.now() - entry.state.scannedAt > 60_000) {
    const state = scanWorkspaceSync(resolvedRoot);
    if (!entry) {
      entry = { state, dirty: false };
      sitemapCache.set(resolvedRoot, entry);
      ensureWatcher(resolvedRoot, entry);
    } else {
      entry.state = state;
      entry.dirty = false;
    }
  }
  return entry.state;
}
