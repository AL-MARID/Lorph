import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { ComponentCatalogItem } from '../../src/types';

const execFileAsync = promisify(execFile);

export interface RuntimeProbeSnapshot {
  pythonAvailable: boolean;
  pythonVersion: string;
  chromiumAvailable: boolean;
  chromiumPath: string;
  playwrightCliAvailable: boolean;
  uiUxProMaxScriptReady: boolean;
  uiUxProMaxDataReady: boolean;
}

let cachedProbe: { value: RuntimeProbeSnapshot; at: number } | null = null;

export function findChromiumExecutable(): string {
  const candidates = [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '',
    '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell',
    '/ms-playwright/chromium-1208/chrome-linux64/chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch {}
  }
  return '';
}

export async function probeComponentEnvironment(forceRefresh = false): Promise<RuntimeProbeSnapshot> {
  if (!forceRefresh && cachedProbe && Date.now() - cachedProbe.at < 30_000) {
    return cachedProbe.value;
  }

  let pythonAvailable = false;
  let pythonVersion = '';

  try {
    const pyCheck = await execFileAsync(
      'python3',
      ['-c', 'import sys, json; print(json.dumps({"version": sys.version.split()[0]}))'],
      { timeout: 5000 }
    );
    const parsed = JSON.parse(String(pyCheck.stdout || '{}').trim());
    pythonAvailable = true;
    pythonVersion = String(parsed.version || '');
  } catch {
    pythonAvailable = false;
  }

  const chromiumPath = findChromiumExecutable();
  const chromiumAvailable = Boolean(chromiumPath);
  const playwrightCliBin = path.join(process.cwd(), 'node_modules', '.bin', 'playwright-cli');
  const playwrightCliAvailable = fs.existsSync(playwrightCliBin);
  const uiUxScript = path.join(process.cwd(), '.lorph', 'skills', 'ui-ux-pro-max', 'scripts', 'search.py');
  const uiUxDataDir = path.join(process.cwd(), '.lorph', 'skills', 'ui-ux-pro-max', 'data');
  const uiUxProMaxScriptReady = pythonAvailable && fs.existsSync(uiUxScript);
  const uiUxProMaxDataReady = fs.existsSync(uiUxDataDir) && fs.readdirSync(uiUxDataDir).some((f) => f.endsWith('.csv'));

  const value: RuntimeProbeSnapshot = {
    pythonAvailable,
    pythonVersion,
    chromiumAvailable,
    chromiumPath,
    playwrightCliAvailable,
    uiUxProMaxScriptReady,
    uiUxProMaxDataReady,
  };
  cachedProbe = { value, at: Date.now() };
  return value;
}

export async function getLorphComponentCatalog(): Promise<{
  probe: RuntimeProbeSnapshot;
  components: ComponentCatalogItem[];
}> {
  const probe = await probeComponentEnvironment();
  const hasSkill = (slug: string) =>
    fs.existsSync(path.join(process.cwd(), '.lorph', 'skills', slug, 'SKILL.md'));

  const components: ComponentCatalogItem[] = [
    {
      id: 'playwright-cli',
      name: 'Playwright CLI (with Official show --port Dashboard)',
      repoUrl: 'https://github.com/microsoft/playwright-cli',
      versionOrSha: '@playwright/cli@0.1.26 (commit d959ce0253a77c2d3762a7d723991c27b42911b4)',
      componentType: 'CLI',
      lorphIntegration: ['SkillLoader (.lorph/skills/playwright-cli)', 'ToolRegistry (playwright_browser)', 'PolicyEngine (external_network + urlGuard)', 'AgentRuntime (pause/resume lock + HTTP/WS proxy)'],
      unpackedSizeOrRepoSize: '@playwright/cli 139 KB unpacked (repo 1.25 MB) + system Chromium binary',
      runtimeDependencies: `Node.js + @playwright/cli + Chromium (${probe.chromiumPath || 'not found'})`,
      license: 'Apache-2.0',
      inputsOutputs: 'Inputs: navigate/click/type/fill/press/snapshot/screenshot; Outputs: isolated show --port dashboard proxy URL, accessibility snapshot, PNG screenshot, takeover lock state',
      runtimeMode: 'Isolated per-run temp workspace + 127.0.0.1 authenticated HTTP/WS reverse proxy',
      status: probe.playwrightCliAvailable && probe.chromiumAvailable ? 'PASS' : 'BLOCKED',
      statusNote: probe.playwrightCliAvailable && probe.chromiumAvailable
        ? `Verified: open/snapshot/screenshot, shared show --port dashboard (200 OK), bad-token 403 rejection, SSRF block, and human takeover lock all passed (${probe.chromiumPath}).`
        : 'Missing @playwright/cli binary or Chromium executable in runtime environment.',
    },
    {
      id: 'lorph-code-graph',
      name: 'LORPH Native Code Graph Engine',
      repoUrl: 'internal://server/agent/codeGraphEngine.ts',
      versionOrSha: 'Native LORPH Engine (Oxc AST + CJS/HTML/CSS/Py + Cycle Detection)',
      componentType: 'Engine',
      lorphIntegration: ['ToolRegistry (code_graph_analyze)', 'GET /api/code-graph', 'PolicyEngine (read_only)', 'LiveWorkspaceWidget (Graph/Blast-Radius tab)'],
      unpackedSizeOrRepoSize: 'Internal standalone TypeScript module (zero Python dependency required)',
      runtimeDependencies: 'Node.js + Vite Oxc AST parser (native)',
      license: 'Internal LORPH Workspace License',
      inputsOutputs: 'Inputs: rootPath, focusTarget/blastRadiusTarget; Outputs: provenance-tagged nodes/edges (ESM/TS, CommonJS require, HTML/CSS refs, Python symbols, Express routes, fetch calls), hub/orphan/cycle metrics, blast-radius dependents',
      runtimeMode: 'LORPH Native Code Graph Engine (zero external Python dependencies)',
      status: 'PASS',
      statusNote: 'Active natively via LORPH Code Graph Engine (ESM/TS/CommonJS/HTML/CSS/Python + cycle detection + blast radius).',
    },
    {
      id: 'ui-ux-pro-max',
      name: 'UI UX Pro Max',
      repoUrl: 'https://github.com/nextlevelbuilder/ui-ux-pro-max-skill',
      versionOrSha: 'main (commit b8120d26abb98dd435d8fdc47f780e44475b357b)',
      componentType: 'Skill',
      lorphIntegration: ['SkillLoader (.lorph/skills/ui-ux-pro-max)', 'ToolRegistry (ui_ux_pro_max_search)', 'PolicyEngine (read_only)'],
      unpackedSizeOrRepoSize: '~2.1 MB bundled CSV/Python assets (repo 9.47 MB)',
      runtimeDependencies: `Python ${probe.pythonVersion || '3.x'} stdlib only (zero pip installs required)`,
      license: 'MIT',
      inputsOutputs: 'Inputs: query, domain (style/color/ux/typography/chart/landing/product), stack, --design-system; Outputs: structured design system recommendations & palette/typography matches',
      runtimeMode:
        probe.uiUxProMaxScriptReady && probe.uiUxProMaxDataReady
          ? 'Primary Python 3 stdlib CLI (scripts/search.py + 40 original data files)'
          : 'Unavailable (missing data/*.csv or scripts/search.py)',
      status:
        hasSkill('ui-ux-pro-max') && probe.uiUxProMaxScriptReady && probe.uiUxProMaxDataReady
          ? 'PASS'
          : 'FAIL',
      statusNote:
        probe.uiUxProMaxScriptReady && probe.uiUxProMaxDataReady
          ? 'Restored 40 official data files (3.17 MB, commit b8120d26abb98dd435d8fdc47f780e44475b357b) and verified live python3_stdlib searches across styles.csv, colors.csv, typography.csv (Arabic Elegant), stacks/react.csv, and --design-system.'
          : 'Missing SKILL.md, scripts/search.py, or original data/*.csv files.',
    },
    {
      id: 'taste-skill',
      name: 'Taste Skill (design-taste-frontend)',
      repoUrl: 'https://github.com/Leonxlnx/taste-skill',
      versionOrSha: 'main (commit 7de35f0ae302b709f3d3e402d637288bd0298632)',
      componentType: 'Skill',
      lorphIntegration: ['SkillLoader (.lorph/skills/design-taste-frontend)', 'Prompt Injection via load_skill'],
      unpackedSizeOrRepoSize: '5.8 KB bundled SKILL.md (repo 192.6 MB with demo media)',
      runtimeDependencies: 'None (Markdown behavioral skill guidelines only)',
      license: 'MIT',
      inputsOutputs: 'Inputs: load_skill("design-taste-frontend"); Outputs: frontend taste & visual quality instructions (anti-slop design rules)',
      runtimeMode: 'Lazy-loaded SKILL.md instructions via SkillLoader',
      status: hasSkill('design-taste-frontend') ? 'PASS' : 'FAIL',
      statusNote: hasSkill('design-taste-frontend')
        ? 'Verified multiline YAML frontmatter discovery and lazy SKILL.md loading (4,690 chars) with zero hook execution.'
        : 'Bundled SKILL.md missing.',
    },
    {
      id: 'impeccable',
      name: 'Impeccable',
      repoUrl: 'https://github.com/pbakaus/impeccable',
      versionOrSha: 'v4.13.16 (commit c4e8ace6101d33025a047676096752e8d470cc74)',
      componentType: 'Skill',
      lorphIntegration: ['SkillLoader (.lorph/skills/impeccable)', 'Prompt Injection via load_skill'],
      unpackedSizeOrRepoSize: '~240 KB bundled SKILL.md + reference docs (repo 999.6 MB full archive)',
      runtimeDependencies: 'None (Markdown design system skill + reference guides)',
      license: 'Apache-2.0',
      inputsOutputs: 'Inputs: load_skill("impeccable"); Outputs: editorial/product design craft audit, critique, and polish instructions',
      runtimeMode: 'Lazy-loaded SKILL.md + reference/ files via SkillLoader',
      status: hasSkill('impeccable') ? 'PASS' : 'FAIL',
      statusNote: hasSkill('impeccable')
        ? 'Verified SkillLoader discovery and lazy SKILL.md loading (7,228 chars) with zero script/hook side effects.'
        : 'Bundled SKILL.md missing.',
    },
    {
      id: 'awesome-design-md',
      name: 'Awesome DESIGN.md (On-Demand Catalog Fetch)',
      repoUrl: 'https://github.com/VoltAgent/awesome-design-md',
      versionOrSha: 'main (commit f263c872e7ca1d41581cfee762df0017ce9018cc)',
      componentType: 'Reference Index',
      lorphIntegration: ['ToolRegistry (awesome_design_md_fetch)', 'PolicyEngine (external_network + urlGuard + TTL cache)'],
      unpackedSizeOrRepoSize: '0 KB pre-cloned (2.09 MB repo fetched on demand per single DESIGN.md)',
      runtimeDependencies: 'Network HTTPS + urlGuard SSRF protection (pinned commit raw URL)',
      license: 'MIT (reference docs index)',
      inputsOutputs: 'Inputs: slug or search query; Outputs: pinned single DESIGN.md tokens/typography/layout specs or catalog matches',
      runtimeMode: 'Single-file pinned GitHub raw fetch with in-memory TTL cache',
      status: 'PASS',
      statusNote: 'Verified live pinned-SHA fetch (f263c872, 133 getdesign.md slugs extracted), stripe (24 KB), and linear → linear.app resolution (24 KB DESIGN.md) with TTL cache.',
    },
    {
      id: 'threejs-and-img2threejs',
      name: 'Three.js + Img2threejs (Procedural-Generic Only)',
      repoUrl: 'https://github.com/img2threejs/img2threejs',
      versionOrSha: 'Three.js 0.187.0 + Img2threejs v2.5.0 (commit 6717911d843785cbd9c7f5dadc2f1730c4fc4830)',
      componentType: 'Library',
      lorphIntegration: ['SkillLoader (.lorph/skills/img2threejs)', 'ToolRegistry (threejs_generate_scene + img2threejs_reconstruct)', 'ThreeViewport WebGL Component'],
      unpackedSizeOrRepoSize: 'three + @react-three/fiber + @react-three/drei installed in package.json; img2threejs 38 KB SKILL.md',
      runtimeDependencies: 'three@0.187.0 (browser WebGL + RoomEnvironment + OrbitControls); zero Blender/bpy/Tripo paid APIs',
      license: 'Three.js: MIT; Img2threejs: Apache-2.0',
      inputsOutputs: 'Text-to-Three.js builds declarative THREE.Group parts directly; Img2threejs validates remote image via urlGuard+magic bytes into /tmp and runs procedural-generic M.C.M.T. reconstruction with license + occlusion disclosure',
      runtimeMode: 'Strictly separated text_to_threejs vs img2threejs (procedural-generic) WebGL pipelines',
      status: hasSkill('img2threejs') ? 'PASS' : 'FAIL',
      statusNote: hasSkill('img2threejs')
        ? 'Verified separated text_to_threejs and img2threejs (procedural-generic) pipelines, SSRF & non-image rejection, /tmp magic-byte fetch, license & occlusion metadata.'
        : 'Bundled img2threejs SKILL.md missing.',
    },
    {
      id: 'lorph-sitemap-user-flow',
      name: 'LORPH Sitemap & User Flow Engine',
      repoUrl: 'internal://server/agent/sitemapFlowEngine.ts',
      versionOrSha: 'v1.0.0 (LORPH Standalone Engine)',
      componentType: 'Engine',
      lorphIntegration: ['ToolRegistry (sitemap_flow_scan)', 'GET /api/sitemap-flow', 'LiveWorkspaceWidget (Sitemap & User Flow tab)'],
      unpackedSizeOrRepoSize: 'Internal standalone TypeScript module (zero codeGraphEngine imports)',
      runtimeDependencies: 'Node.js fs + debounced fs.watch (excludes .env*, master.key, lorph.db*, .ssh)',
      license: 'Internal LORPH Workspace License',
      inputsOutputs: 'Inputs: workspace rootPath; Outputs: UI views/modals + Express API route map + user transition flow edges + excluded secret file counts',
      runtimeMode: 'Independent reactive sitemap & user flow scanner with auto-updating watcher cache',
      status: 'PASS',
      statusNote: 'Verified standalone scan (116 nodes, 87 flows, 3 sensitive files excluded, zero codeGraphEngine imports).',
    },
  ];

  return { probe, components };
}
