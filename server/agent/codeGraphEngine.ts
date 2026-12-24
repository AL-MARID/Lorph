import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseSync } from 'vite';
import type { CodeGraphEdge, CodeGraphNode, LiveWorkspaceGraphState } from '../../src/types';
import { isSensitivePath } from './filesystemService';

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.cache',
  '.playwright-cli',
  'coverage',
]);

const CODE_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.py', '.html', '.htm', '.css']);

interface CachedGraph {
  fingerprint: string;
  state: LiveWorkspaceGraphState;
  cachedAt: number;
}

const graphCache = new Map<string, CachedGraph>();

function walkCodeFiles(rootPath: string, maxFiles = 250): Array<{ abs: string; rel: string; mtimeMs: number }> {
  const results: Array<{ abs: string; rel: string; mtimeMs: number }> = [];
  const walk = (dir: string, depth: number) => {
    if (results.length >= maxFiles || depth > 8) return;
    let ents: fs.Dirent[];
    try {
      ents = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of ents) {
      if (results.length >= maxFiles) break;
      if (IGNORED_DIRS.has(ent.name) || ent.isSymbolicLink()) continue;
      const full = path.join(dir, ent.name);
      if (isSensitivePath(full)) continue;
      if (ent.isDirectory()) {
        walk(full, depth + 1);
      } else if (ent.isFile()) {
        const ext = path.extname(ent.name).toLowerCase();
        if (!CODE_EXTS.has(ext)) continue;
        try {
          const st = fs.statSync(full);
          if (st.size > 512 * 1024) continue;
          results.push({
            abs: full,
            rel: path.relative(rootPath, full).replace(/\\/g, '/'),
            mtimeMs: st.mtimeMs,
          });
        } catch {}
      }
    }
  };
  walk(rootPath, 0);
  return results;
}

function resolveImportPath(fromRel: string, spec: string, relSet: Set<string>): string | null {
  if (!spec.startsWith('.')) return null;
  const baseDir = path.posix.dirname(fromRel);
  const rawJoined = path.posix.normalize(path.posix.join(baseDir, spec));
  const candidates = [
    rawJoined,
    `${rawJoined}.ts`,
    `${rawJoined}.tsx`,
    `${rawJoined}.js`,
    `${rawJoined}.jsx`,
    `${rawJoined}/index.ts`,
    `${rawJoined}/index.tsx`,
    `${rawJoined}/index.js`,
  ];
  for (const c of candidates) {
    if (relSet.has(c)) return c;
  }
  return null;
}

function computeLineStarts(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) starts.push(i + 1);
  }
  return starts;
}

function offsetToLine(lineStarts: number[], offset: number): number {
  let lo = 0;
  let hi = lineStarts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lineStarts[mid] <= offset) lo = mid + 1;
    else hi = mid - 1;
  }
  return Math.max(1, lo);
}

function parseFileSymbolsAndImports(
  absPath: string,
  relPath: string,
  relSet: Set<string>
): {
  extraNodes: CodeGraphNode[];
  edges: CodeGraphEdge[];
} {
  const extraNodes: CodeGraphNode[] = [];
  const edges: CodeGraphEdge[] = [];
  let sourceText = '';
  try {
    sourceText = fs.readFileSync(absPath, 'utf8');
  } catch {
    return { extraNodes, edges };
  }

  const ext = path.extname(relPath).toLowerCase();
  if (ext === '.html' || ext === '.htm') {
    const lineStartsHtml = computeLineStarts(sourceText);
    const assetRe = /<(?:script[^>]+src|link[^>]+href)=['"]([^'"#?]+)(?:[?#][^'"]*)?['"]/gi;
    let hm: RegExpExecArray | null;
    while ((hm = assetRe.exec(sourceText)) !== null) {
      const ref = hm[1].trim();
      if (!ref || /^https?:\/\//i.test(ref) || ref.startsWith('data:')) continue;
      const normalized = ref.startsWith('/')
        ? ref.replace(/^\/+/, '')
        : path.posix.normalize(path.posix.join(path.posix.dirname(relPath), ref));
      const candidates = [normalized, `public/${normalized}`, `src/${normalized}`];
      const matched = candidates.find((c) => relSet.has(c));
      if (matched) {
        edges.push({
          from: `file:${relPath}`,
          to: `file:${matched}`,
          relation: 'imports',
          provenance: 'extracted',
          confidence: 0.98,
        });
      }
      const line = offsetToLine(lineStartsHtml, hm.index);
      if (ref.endsWith('.js') || ref.endsWith('.ts') || ref.endsWith('.css')) {
        void line;
      }
    }
    return { extraNodes, edges };
  }

  if (ext === '.css') {
    const cssImportRe = /@import\s+(?:url\()?['"]([^'"]+)['"]\)?/gi;
    let cm: RegExpExecArray | null;
    while ((cm = cssImportRe.exec(sourceText)) !== null) {
      const targetRel = resolveImportPath(relPath, cm[1].trim().startsWith('.') ? cm[1].trim() : `./${cm[1].trim()}`, relSet);
      if (targetRel) {
        edges.push({
          from: `file:${relPath}`,
          to: `file:${targetRel}`,
          relation: 'imports',
          provenance: 'extracted',
          confidence: 0.95,
        });
      }
    }
    return { extraNodes, edges };
  }

  if (ext === '.py') {
    const lineStartsPy = computeLineStarts(sourceText);
    const pyImportRe = /^(?:from\s+([\w.]+)\s+import|import\s+([\w., ]+))/gm;
    let m: RegExpExecArray | null;
    while ((m = pyImportRe.exec(sourceText)) !== null) {
      const targetMod = (m[1] || m[2] || '').split(',')[0].trim().replace(/^\.+/, '').replace(/\./g, '/');
      if (!targetMod) continue;
      const baseDir = path.posix.dirname(relPath);
      const candidates = [`${targetMod}.py`, path.posix.normalize(path.posix.join(baseDir, `${targetMod}.py`))];
      const resolvedPy = candidates.find((c) => relSet.has(c)) || null;
      if (resolvedPy) {
        edges.push({
          from: `file:${relPath}`,
          to: `file:${resolvedPy}`,
          relation: 'imports',
          provenance: 'extracted',
          confidence: 0.92,
        });
      }
    }
    const pyDefRe = /^(?:class|def)\s+([A-Za-z_][A-Za-z0-9_]*)/gm;
    let dm: RegExpExecArray | null;
    while ((dm = pyDefRe.exec(sourceText)) !== null) {
      const name = dm[1];
      const symId = `sym:${relPath}#${name}`;
      extraNodes.push({
        id: symId,
        label: name,
        kind: 'symbol',
        path: relPath,
        line: offsetToLine(lineStartsPy, dm.index),
        provenance: 'extracted',
        confidence: 0.95,
      });
      edges.push({
        from: `file:${relPath}`,
        to: symId,
        relation: 'exports',
        provenance: 'extracted',
        confidence: 0.95,
      });
    }
    return { extraNodes, edges };
  }

  const lineStarts = computeLineStarts(sourceText);

  try {
    const parsed = parseSync(relPath, sourceText);

    // 1. Static ES/TS imports via Oxc AST module analyzer
    for (const imp of parsed.module?.staticImports || []) {
      const spec = imp.moduleRequest?.value;
      if (!spec) continue;
      const targetRel = resolveImportPath(relPath, spec, relSet);
      if (targetRel) {
        edges.push({
          from: `file:${relPath}`,
          to: `file:${targetRel}`,
          relation: 'imports',
          provenance: 'extracted',
          confidence: 1.0,
        });
      }
    }

    // 2. Top-level exported symbols via Oxc AST
    const seenSymbols = new Set<string>();
    const addExportedSymbol = (name: string, startOffset: number) => {
      if (!name || seenSymbols.has(name)) return;
      seenSymbols.add(name);
      const line = offsetToLine(lineStarts, startOffset);
      const symId = `sym:${relPath}#${name}`;
      extraNodes.push({
        id: symId,
        label: name,
        kind: 'symbol',
        path: relPath,
        line,
        provenance: 'extracted',
        confidence: 1.0,
      });
      edges.push({
        from: `file:${relPath}`,
        to: symId,
        relation: 'exports',
        provenance: 'extracted',
        confidence: 1.0,
      });
    };

    for (const exp of parsed.module?.staticExports || []) {
      for (const entry of exp.entries || []) {
        const name =
          entry.exportName?.name ||
          entry.localName?.name ||
          (entry.exportName?.kind === 'Default' ? 'default' : undefined);
        if (name && name !== 'default') {
          addExportedSymbol(name, entry.exportName?.start ?? exp.start ?? 0);
        }
      }
    }

    // 3. Express API route registrations via AST walk on program
    const visit = (node: unknown) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        for (const child of node) visit(child);
        return;
      }
      const rec = node as Record<string, any>;
      if (
        rec.type === 'CallExpression' &&
        rec.callee?.type === 'MemberExpression' &&
        rec.callee?.property?.type === 'Identifier'
      ) {
        const method = String(rec.callee.property.name || '').toLowerCase();
        const firstArg = Array.isArray(rec.arguments) ? rec.arguments[0] : null;
        if (
          ['get', 'post', 'put', 'patch', 'delete', 'use'].includes(method) &&
          firstArg?.type === 'Literal' &&
          typeof firstArg.value === 'string' &&
          firstArg.value.startsWith('/api')
        ) {
          const routePath = firstArg.value;
          const line = offsetToLine(lineStarts, typeof rec.start === 'number' ? rec.start : 0);
          const routeId = `route:${method.toUpperCase()} ${routePath}`;
          extraNodes.push({
            id: routeId,
            label: `${method.toUpperCase()} ${routePath}`,
            kind: 'route',
            path: relPath,
            line,
            provenance: 'extracted',
            confidence: 0.96,
          });
          edges.push({
            from: `file:${relPath}`,
            to: routeId,
            relation: 'routes_to',
            provenance: 'extracted',
            confidence: 0.96,
          });
        }
      }
      for (const val of Object.values(rec)) {
        if (val && typeof val === 'object') visit(val);
      }
    };

    if (parsed.program) visit(parsed.program);
  } catch {
    // Non-fatal parse skip for malformed snippets
  }

  // CommonJS require('./...') and dynamic import('./...') edges for Node/Express apps
  const cjsReqRe = /(?:require|import)\(\s*['"`](\.\.?\/[^'"`]+)['"`]\s*\)/g;
  let rm: RegExpExecArray | null;
  while ((rm = cjsReqRe.exec(sourceText)) !== null) {
    const targetRel = resolveImportPath(relPath, rm[1], relSet);
    if (targetRel && !edges.some((e) => e.from === `file:${relPath}` && e.to === `file:${targetRel}` && e.relation === 'imports')) {
      edges.push({
        from: `file:${relPath}`,
        to: `file:${targetRel}`,
        relation: 'imports',
        provenance: 'extracted',
        confidence: 0.98,
      });
    }
  }

  // Inferred architectural dependency hints when dynamic imports or fetch('/api/...') strings exist
  const fetchRouteRe = /fetch\(\s*['"`](\/api\/[a-zA-Z0-9_/:${}-]+)['"`]/g;
  let fm: RegExpExecArray | null;
  while ((fm = fetchRouteRe.exec(sourceText)) !== null) {
    const rawRoute = fm[1].replace(/\$\{[^}]+\}/g, ':param').split('?')[0];
    const line = offsetToLine(lineStarts, fm.index);
    const inferredTargetId = `route:INFERRED ${rawRoute}`;
    extraNodes.push({
      id: inferredTargetId,
      label: `Client Call ${rawRoute}`,
      kind: 'route',
      path: relPath,
      line,
      provenance: 'inferred',
      confidence: 0.72,
    });
    edges.push({
      from: `file:${relPath}`,
      to: inferredTargetId,
      relation: 'calls',
      provenance: 'inferred',
      confidence: 0.72,
    });
  }

  return { extraNodes, edges };
}

export async function analyzeCodeGraph(input: {
  rootPath: string;
  focusTarget?: string;
  maxFiles?: number;
}): Promise<LiveWorkspaceGraphState> {
  const rootPath = path.resolve(input.rootPath || process.cwd());
  if (isSensitivePath(rootPath)) {
    throw new Error(`SENSITIVE_FILE_BLOCKED: Refused graph scan on "${rootPath}".`);
  }
  const engine: LiveWorkspaceGraphState['engine'] = 'LORPH Internal Graph Engine';
  const engineReason =
    'LORPH Native Code Graph Engine active (Oxc AST + CommonJS require + HTML/CSS + Python symbols + reverse dependency graph + cycle detection). Zero external Python dependencies required.';

  const files = walkCodeFiles(rootPath, Math.min(300, Math.max(20, input.maxFiles || 220)));
  const fpHash = createHash('sha256')
    .update(files.map((f) => `${f.rel}:${Math.round(f.mtimeMs)}`).join('|'))
    .digest('hex')
    .slice(0, 16);

  const cacheKey = `${rootPath}:${fpHash}`;
  let baseState = graphCache.get(cacheKey)?.state;

  if (!baseState) {
    const relSet = new Set(files.map((f) => f.rel));
    const nodeMap = new Map<string, CodeGraphNode>();
    const edgeList: CodeGraphEdge[] = [];

    for (const f of files) {
      nodeMap.set(`file:${f.rel}`, {
        id: `file:${f.rel}`,
        label: path.posix.basename(f.rel),
        kind: 'file',
        path: f.rel,
        provenance: 'extracted',
        confidence: 1.0,
      });
    }

    for (const f of files) {
      const { extraNodes, edges } = parseFileSymbolsAndImports(f.abs, f.rel, relSet);
      for (const n of extraNodes) {
        if (!nodeMap.has(n.id)) nodeMap.set(n.id, n);
      }
      edgeList.push(...edges);
    }

    const allNodes = Array.from(nodeMap.values());
    const prioritizedNodes = [
      ...allNodes.filter((n) => n.kind === 'file' || n.kind === 'route' || n.provenance === 'inferred'),
      ...allNodes.filter((n) => n.kind !== 'file' && n.kind !== 'route' && n.provenance !== 'inferred'),
    ].slice(0, 800);
    const prioritizedEdges = [
      ...edgeList.filter((e) => e.provenance === 'inferred' || e.relation === 'imports' || e.relation === 'routes_to'),
      ...edgeList.filter((e) => e.provenance !== 'inferred' && e.relation !== 'imports' && e.relation !== 'routes_to'),
    ].slice(0, 1200);

    // Compute native architectural metrics: hubs, orphans, and circular dependency cycles
    const fileNodes = allNodes.filter((n) => n.kind === 'file');
    const inboundCounts = new Map<string, number>();
    const outboundMap = new Map<string, string[]>();
    for (const fn of fileNodes) {
      inboundCounts.set(fn.id, 0);
      outboundMap.set(fn.id, []);
    }
    for (const e of edgeList) {
      if (e.relation === 'imports' && inboundCounts.has(e.to) && outboundMap.has(e.from)) {
        inboundCounts.set(e.to, (inboundCounts.get(e.to) || 0) + 1);
        outboundMap.get(e.from)!.push(e.to);
      }
    }
    const hubFiles = Array.from(inboundCounts.entries())
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([id, inboundCount]) => ({ path: id.replace(/^file:/, ''), inboundCount }));
    const orphanFiles = fileNodes
      .filter(
        (fn) =>
          (inboundCounts.get(fn.id) || 0) === 0 &&
          (outboundMap.get(fn.id)?.length || 0) === 0 &&
          !edgeList.some((e) => e.from === fn.id && e.relation === 'routes_to')
      )
      .map((fn) => fn.path)
      .slice(0, 20);
    const circularDependencies: string[][] = [];
    const seenCycles = new Set<string>();
    const visitColor = new Map<string, number>();
    const stack: string[] = [];
    const dfs = (u: string) => {
      if (circularDependencies.length >= 10) return;
      visitColor.set(u, 1);
      stack.push(u);
      for (const v of outboundMap.get(u) || []) {
        const c = visitColor.get(v) || 0;
        if (c === 1) {
          const idx = stack.indexOf(v);
          if (idx >= 0) {
            const cycle = [...stack.slice(idx), v].map((id) => id.replace(/^file:/, ''));
            const key = [...cycle].sort().join('>');
            if (!seenCycles.has(key)) {
              seenCycles.add(key);
              circularDependencies.push(cycle);
            }
          }
        } else if (c === 0) {
          dfs(v);
        }
      }
      stack.pop();
      visitColor.set(u, 2);
    };
    for (const fn of fileNodes) {
      if ((visitColor.get(fn.id) || 0) === 0) dfs(fn.id);
    }

    const summaryMetrics = {
      fileCount: fileNodes.length,
      symbolCount: allNodes.filter((n) => n.kind === 'symbol').length,
      routeCount: allNodes.filter((n) => n.kind === 'route').length,
      edgeCount: edgeList.length,
      hubFiles,
      orphanFiles,
      circularDependencies,
    };

    baseState = {
      engine,
      engineReason,
      rootPath,
      totalFilesScanned: files.length,
      nodes: prioritizedNodes,
      edges: prioritizedEdges,
      summaryMetrics,
      updatedAt: Date.now(),
    };
    graphCache.set(cacheKey, { fingerprint: fpHash, state: baseState, cachedAt: Date.now() });
    if (graphCache.size > 16) {
      const oldest = graphCache.keys().next().value;
      if (oldest) graphCache.delete(oldest);
    }
  }

  let blastRadius: LiveWorkspaceGraphState['blastRadius'] | undefined;
  const rawTarget = (input.focusTarget || '').trim();
  if (rawTarget) {
    const normTarget = rawTarget.replace(/^file:/, '').replace(/^\.\//, '');
    const matchedFileNode = baseState.nodes.find(
      (n) =>
        n.kind === 'file' &&
        (n.path === normTarget || n.path.endsWith(`/${normTarget}`) || n.label === normTarget)
    );
    const startNodeId = matchedFileNode?.id || `file:${normTarget}`;
    const reverseAdj = new Map<string, string[]>();
    for (const e of baseState.edges) {
      if (e.relation === 'imports' || e.relation === 'calls') {
        const list = reverseAdj.get(e.to) || [];
        if (!list.includes(e.from)) list.push(e.from);
        reverseAdj.set(e.to, list);
      }
    }
    const directDependents = (reverseAdj.get(startNodeId) || []).map((id) => id.replace(/^file:/, ''));
    const visited = new Set<string>([startNodeId]);
    const queue = [startNodeId];
    const transitive: string[] = [];
    while (queue.length > 0 && transitive.length < 60) {
      const curr = queue.shift()!;
      for (const parent of reverseAdj.get(curr) || []) {
        if (!visited.has(parent)) {
          visited.add(parent);
          transitive.push(parent.replace(/^file:/, ''));
          queue.push(parent);
        }
      }
    }
    const impactedRoutes = baseState.edges
      .filter((e) => e.relation === 'routes_to' && (e.from === startNodeId || visited.has(e.from)))
      .map((e) => e.to.replace(/^route:/, ''))
      .slice(0, 30);

    blastRadius = {
      target: matchedFileNode?.path || normTarget,
      directDependents,
      transitiveDependents: transitive,
      impactedRoutes: Array.from(new Set(impactedRoutes)),
    };
  }

  return {
    ...baseState,
    engine,
    engineReason,
    ...(blastRadius ? { blastRadius } : {}),
    updatedAt: Date.now(),
  };
}
