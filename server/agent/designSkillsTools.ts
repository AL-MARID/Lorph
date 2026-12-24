import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { safeFetchWithUrlGuard } from '../security/urlGuard';

const execFileAsync = promisify(execFile);

const AWESOME_DESIGN_SHA = 'f263c872e7ca1d41581cfee762df0017ce9018cc';
const designCache = new Map<string, { content: string; fetchedAt: number }>();

const ALLOWED_DOMAINS = new Set([
  'style',
  'color',
  'chart',
  'landing',
  'product',
  'ux',
  'typography',
  'icons',
  'gsap',
  'react',
  'web',
  'google-fonts',
]);

const ALLOWED_STACKS = new Set([
  'react',
  'nextjs',
  'vue',
  'svelte',
  'astro',
  'html-tailwind',
  'shadcn',
  'threejs',
  'angular',
]);

export async function runUiUxProMaxSearch(input: {
  query: string;
  domain?: string;
  stack?: string;
  designSystem?: boolean;
  projectName?: string;
  direction?: 'ltr' | 'rtl';
  maxResults?: number;
}): Promise<{
  ok: boolean;
  runtime: 'python3_stdlib' | 'ts_csv_fallback' | 'ts_references_fallback';
  query: string;
  output: string;
  error?: string;
}> {
  const skillRoot = path.join(process.cwd(), '.lorph', 'skills', 'ui-ux-pro-max');
  const scriptPath = path.join(skillRoot, 'scripts', 'search.py');
  const dataDir = path.join(skillRoot, 'data');
  const refsDir = path.join(skillRoot, 'references');

  const searchReferencesFallback = (reason: string) => {
    try {
      const tokens = String(input.query || '')
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length >= 2);
      const matches: string[] = [];
      if (fs.existsSync(refsDir)) {
        for (const file of fs.readdirSync(refsDir).sort()) {
          if (!file.endsWith('.md')) continue;
          const lines = fs.readFileSync(path.join(refsDir, file), 'utf8').split(/\r?\n/);
          for (let idx = 0; idx < lines.length && matches.length < 15; idx++) {
            const line = lines[idx].trim();
            if (!line) continue;
            const lower = line.toLowerCase();
            if (tokens.length === 0 || tokens.some((tok) => lower.includes(tok))) {
              matches.push(`[references/${file}:${idx + 1}] ${line.slice(0, 320)}`);
            }
          }
        }
      }
      if (matches.length > 0) {
        return {
          ok: true,
          runtime: 'ts_references_fallback' as const,
          query: input.query,
          output: matches.join('\n'),
          error: reason,
        };
      }
      return {
        ok: false,
        runtime: 'ts_references_fallback' as const,
        query: input.query,
        output: '',
        error: `${reason} No matching lines found in bundled references/*.md.`,
      };
    } catch (refErr: any) {
      return {
        ok: false,
        runtime: 'ts_references_fallback' as const,
        query: input.query,
        output: '',
        error: `${reason} (${refErr?.message || 'failed reading references'})`,
      };
    }
  };

  const searchCsvOrRefsFallback = (reason: string) => {
    if (fs.existsSync(dataDir)) {
      try {
        const tokens = String(input.query || '')
          .toLowerCase()
          .split(/\s+/)
          .filter((t) => t.length >= 2);
        const matches: string[] = [];
        for (const file of fs.readdirSync(dataDir)) {
          if (!file.endsWith('.csv')) continue;
          const lines = fs.readFileSync(path.join(dataDir, file), 'utf8').split(/\r?\n/);
          for (let idx = 1; idx < lines.length && matches.length < 10; idx++) {
            const lower = lines[idx].toLowerCase();
            if (tokens.some((tok) => lower.includes(tok))) {
              matches.push(`[${file}] ${lines[idx].slice(0, 320)}`);
            }
          }
        }
        return {
          ok: matches.length > 0,
          runtime: 'ts_csv_fallback' as const,
          query: input.query,
          output: matches.join('\n') || 'No matching CSV design records found.',
          error: reason,
        };
      } catch {
        // Fall through to bundled references
      }
    }
    return searchReferencesFallback(reason);
  };

  if (!fs.existsSync(scriptPath)) {
    return {
      ok: false,
      runtime: 'ts_references_fallback',
      query: input.query,
      output: '',
      error: 'Bundled ui-ux-pro-max scripts/search.py not found.',
    };
  }

  const cleanQuery = String(input.query || '').trim();
  const clampedMax =
    typeof input.maxResults === 'number'
      ? Math.max(1, Math.min(20, Math.round(input.maxResults)))
      : undefined;
  const validDomain = input.domain && ALLOWED_DOMAINS.has(input.domain) ? input.domain : undefined;
  const validStack = input.stack && ALLOWED_STACKS.has(input.stack) ? input.stack : undefined;

  const runSinglePySearch = async (opts: {
    domain?: string;
    stack?: string;
    designSystem?: boolean;
  }): Promise<{ ok: boolean; stdout: string; error?: string }> => {
    const args: string[] = [scriptPath, cleanQuery];
    if (opts.designSystem) {
      args.push('--design-system', '--format', 'markdown');
      if (input.projectName) {
        args.push('--project-name', input.projectName.slice(0, 60));
      }
      if (input.direction === 'rtl' || input.direction === 'ltr') {
        args.push('--direction', input.direction);
      }
    } else {
      if (opts.domain) {
        args.push('--domain', opts.domain);
      } else if (opts.stack) {
        args.push('--stack', opts.stack);
      }
      args.push('--json');
    }
    if (typeof clampedMax === 'number' && !opts.designSystem) {
      args.push('--max-results', String(clampedMax));
    }

    try {
      const res = await execFileAsync('python3', args, {
        timeout: 12_000,
        maxBuffer: 1024 * 1024,
        cwd: skillRoot,
      });
      const stdout = String(res.stdout || '').trim();
      const stderr = String(res.stderr || '').trim();
      if (stdout.startsWith('{')) {
        try {
          const parsed = JSON.parse(stdout);
          if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
            return { ok: false, stdout: '', error: parsed.error.trim() };
          }
        } catch {
          // Treat non-JSON or normal output below
        }
      }
      if (!stdout) {
        return {
          ok: false,
          stdout: '',
          error: stderr ? `ui-ux-pro-max stderr: ${stderr.slice(0, 240)}` : 'ui-ux-pro-max returned empty output.',
        };
      }
      return { ok: true, stdout };
    } catch (err: any) {
      return {
        ok: false,
        stdout: '',
        error: `Failed to execute ui-ux-pro-max search.py: ${err?.message || 'python error'}`,
      };
    }
  };

  // search.py forbids combining --domain with --stack, and forbids --domain with --design-system.
  // Split cleanly into separate calls so agents never hit argparse crashes.
  if (input.designSystem) {
    const dsRes = await runSinglePySearch({ designSystem: true });
    if (!dsRes.ok) {
      const fallback = searchCsvOrRefsFallback(`ui-ux-pro-max search error: ${dsRes.error || 'failed'}`);
      return { ...fallback, ok: false };
    }
    const sections = [dsRes.stdout];
    if (validStack) {
      const stackRes = await runSinglePySearch({ stack: validStack });
      if (stackRes.ok && stackRes.stdout) {
        sections.push(`\n\n### Stack Guidelines (${validStack})\n${stackRes.stdout}`);
      }
    }
    return {
      ok: true,
      runtime: 'python3_stdlib',
      query: input.query,
      output: sections.join(''),
    };
  }

  if (validDomain && validStack) {
    const [domainRes, stackRes] = await Promise.all([
      runSinglePySearch({ domain: validDomain }),
      runSinglePySearch({ stack: validStack }),
    ]);
    if (!domainRes.ok && !stackRes.ok) {
      return {
        ok: false,
        runtime: 'python3_stdlib',
        query: input.query,
        output: '',
        error: domainRes.error || stackRes.error || 'ui-ux-pro-max search failed.',
      };
    }
    const combined = JSON.stringify({
      domain: validDomain,
      stack: validStack,
      domainResults: domainRes.ok ? (() => { try { return JSON.parse(domainRes.stdout); } catch { return domainRes.stdout; } })() : { error: domainRes.error },
      stackResults: stackRes.ok ? (() => { try { return JSON.parse(stackRes.stdout); } catch { return stackRes.stdout; } })() : { error: stackRes.error },
    });
    return {
      ok: true,
      runtime: 'python3_stdlib',
      query: input.query,
      output: combined,
    };
  }

  const single = await runSinglePySearch({ domain: validDomain, stack: validStack });
  if (!single.ok) {
    if (single.error && !single.error.startsWith('Failed to execute')) {
      const fallback = searchCsvOrRefsFallback(`ui-ux-pro-max search error: ${single.error}`);
      return { ...fallback, ok: false };
    }
    return {
      ok: false,
      runtime: 'python3_stdlib',
      query: input.query,
      output: '',
      error: single.error || 'ui-ux-pro-max search failed.',
    };
  }
  return {
    ok: true,
    runtime: 'python3_stdlib',
    query: input.query,
    output: single.stdout,
  };
}

function extractAwesomeDesignSlugs(readmeText: string): string[] {
  const allSlugs = new Set<string>();
  const patterns = [
    /https?:\/\/getdesign\.md\/([a-z0-9._-]+)\/design-md/gi,
    /design-md\/([a-z0-9._-]+)(?:\/DESIGN\.md)?/gi,
  ];
  const ignored = new Set(['specification', 'issues', 'request', 'count', 'blob', 'tree']);
  for (const re of patterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(readmeText)) !== null) {
      const slug = m[1].toLowerCase();
      if (!ignored.has(slug)) allSlugs.add(slug);
    }
  }
  return Array.from(allSlugs);
}

export async function fetchAwesomeDesignMd(input: {
  slug?: string;
  searchQuery?: string;
}): Promise<{
  ok: boolean;
  repoUrl: string;
  commitSha: string;
  mode: 'catalog' | 'single_design_md';
  slug?: string;
  sourceUrl: string;
  cached: boolean;
  content: string;
  matchedSlugs?: string[];
  error?: string;
}> {
  const repoUrl = 'https://github.com/VoltAgent/awesome-design-md';
  const cleanSlug = (input.slug || '').trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '');

  const fetchPinnedText = async (relPath: string): Promise<{ text: string; url: string; cached: boolean }> => {
    const url = `https://raw.githubusercontent.com/VoltAgent/awesome-design-md/${AWESOME_DESIGN_SHA}/${relPath}`;
    const hit = designCache.get(url);
    if (hit && Date.now() - hit.fetchedAt < 15 * 60_000) {
      return { text: hit.content, url, cached: true };
    }
    const { response } = await safeFetchWithUrlGuard(url, { policy: 'public_only', timeoutMs: 12_000 });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} fetching ${url}`);
    }
    const text = await response.text();
    designCache.set(url, { content: text, fetchedAt: Date.now() });
    return { text, url, cached: false };
  };

  if (cleanSlug) {
    try {
      const { text, url, cached } = await fetchPinnedText(`design-md/${cleanSlug}/DESIGN.md`);
      return {
        ok: true,
        repoUrl,
        commitSha: AWESOME_DESIGN_SHA,
        mode: 'single_design_md',
        slug: cleanSlug,
        sourceUrl: url,
        cached,
        content: text.slice(0, 24_000),
      };
    } catch (firstErr: any) {
      // Many upstream entries use domain slugs (e.g. "linear.app" instead of "linear").
      try {
        const readme = await fetchPinnedText('README.md');
        const allSlugs = extractAwesomeDesignSlugs(readme.text);
        const candidates = allSlugs.filter(
          (s) => s === cleanSlug || s.startsWith(`${cleanSlug}.`) || s.includes(cleanSlug)
        );
        const resolved = candidates[0];
        if (resolved && resolved !== cleanSlug) {
          const { text, url, cached } = await fetchPinnedText(`design-md/${resolved}/DESIGN.md`);
          return {
            ok: true,
            repoUrl,
            commitSha: AWESOME_DESIGN_SHA,
            mode: 'single_design_md',
            slug: resolved,
            sourceUrl: url,
            cached,
            matchedSlugs: candidates.slice(0, 10),
            content: text.slice(0, 24_000),
          };
        }
        return {
          ok: false,
          repoUrl,
          commitSha: AWESOME_DESIGN_SHA,
          mode: 'single_design_md',
          slug: cleanSlug,
          sourceUrl: `https://raw.githubusercontent.com/VoltAgent/awesome-design-md/${AWESOME_DESIGN_SHA}/design-md/${cleanSlug}/DESIGN.md`,
          cached: false,
          matchedSlugs: candidates.slice(0, 10),
          content: '',
          error: firstErr?.message || `DESIGN.md for "${cleanSlug}" not found.`,
        };
      } catch {
        return {
          ok: false,
          repoUrl,
          commitSha: AWESOME_DESIGN_SHA,
          mode: 'single_design_md',
          slug: cleanSlug,
          sourceUrl: `https://raw.githubusercontent.com/VoltAgent/awesome-design-md/${AWESOME_DESIGN_SHA}/design-md/${cleanSlug}/DESIGN.md`,
          cached: false,
          content: '',
          error: firstErr?.message || `DESIGN.md for "${cleanSlug}" not found.`,
        };
      }
    }
  }

  try {
    const { text, url, cached } = await fetchPinnedText('README.md');
    const allSlugs = extractAwesomeDesignSlugs(text);
    const q = (input.searchQuery || '').trim().toLowerCase();
    const matched = allSlugs.filter((s) => !q || s.includes(q)).slice(0, 40);
    return {
      ok: true,
      repoUrl,
      commitSha: AWESOME_DESIGN_SHA,
      mode: 'catalog',
      sourceUrl: url,
      cached,
      matchedSlugs: matched,
      content: text.slice(0, 10_000),
    };
  } catch (err: any) {
    return {
      ok: false,
      repoUrl,
      commitSha: AWESOME_DESIGN_SHA,
      mode: 'catalog',
      sourceUrl: `https://raw.githubusercontent.com/VoltAgent/awesome-design-md/${AWESOME_DESIGN_SHA}/README.md`,
      cached: false,
      content: '',
      error: err?.message || 'Failed to fetch awesome-design-md catalog',
    };
  }
}
