import * as cheerio from 'cheerio';
import { safeFetchWithUrlGuard } from '../security/urlGuard';
import type { AgentActivitySourceItem } from '../../src/types';

export interface SearchCandidate {
  title: string;
  url: string;
  domain: string;
  snippet: string;
  provider: string;
  reason: string;
  score: number;
}

export interface ContextualSearchOutput {
  query: string;
  refinedQueries: string[];
  sources: AgentActivitySourceItem[];
  pagesRead: number;
  extractedContent: string;
}

export interface SearchProviderAdapter {
  id: string;
  search(query: string, signal?: AbortSignal): Promise<SearchCandidate[]>;
}

const SEARCH_CACHE = new Map<string, { value: ContextualSearchOutput; expiresAt: number }>();
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_SIZE = 80;

const DOC_DOMAIN_BOOSTS: Array<[RegExp, number, string]> = [
  [/modelcontextprotocol\.io/i, 40, 'Official MCP documentation'],
  [/nodejs\.org|typescriptlang\.org|developer\.mozilla\.org|vitejs\.dev|react\.dev/i, 36, 'Official runtime/framework docs'],
  [/github\.com/i, 28, 'GitHub repository / source / issue'],
  [/npmjs\.com|pypi\.org|crates\.io/i, 24, 'Package registry metadata'],
  [/stackoverflow\.com/i, 22, 'Technical Q&A discussion'],
  [/debian\.org|kali\.org|archlinux\.org/i, 24, 'Linux system documentation'],
];

function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return 'unknown';
  }
}

function scoreCandidate(c: SearchCandidate, terms: string[]): number {
  let score = c.score;
  const hay = `${c.title} ${c.url} ${c.snippet}`.toLowerCase();
  for (const t of terms) {
    if (hay.includes(t)) score += 6;
  }
  for (const [re, boost] of DOC_DOMAIN_BOOSTS) {
    if (re.test(c.url)) score += boost;
  }
  return score;
}

function assignReason(url: string, provider: string): string {
  for (const [re, _boost, label] of DOC_DOMAIN_BOOSTS) {
    if (re.test(url)) return label;
  }
  return `Matched via ${provider}`;
}

export function buildRefinedQueries(query: string, projectHint?: string): string[] {
  const clean = query.trim().replace(/\s+/g, ' ');
  const queries = [clean];
  if (projectHint && projectHint.trim()) {
    const hint = projectHint.trim().slice(0, 80);
    if (!clean.toLowerCase().includes(hint.toLowerCase())) {
      queries.push(`${clean} ${hint}`);
    }
  }
  if (!/\bdocs\b|\bdocumentation\b|\btutorial\b/i.test(clean) && clean.split(' ').length <= 8) {
    queries.push(`${clean} documentation`);
  }
  return Array.from(new Set(queries)).slice(0, 3);
}

const duckDuckGoHtmlProvider: SearchProviderAdapter = {
  id: 'duckduckgo_html',
  async search(query: string, signal?: AbortSignal): Promise<SearchCandidate[]> {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    try {
      const { response } = await safeFetchWithUrlGuard(url, {
        policy: 'public_only',
        timeoutMs: 8000,
        init: {
          signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
            Accept: 'text/html',
          },
        },
      });
      if (!response.ok) return [];
      const html = await response.text();
      const $ = cheerio.load(html);
      const results: SearchCandidate[] = [];
      $('.result').each((_idx, el) => {
        if (results.length >= 10) return;
        const a = $(el).find('a.result__a').first();
        let href = String(a.attr('href') || '').trim();
        const title = a.text().trim();
        const snippet = $(el).find('.result__snippet').text().trim();
        if (!href || !title) return;
        // Unwrap DDG redirect URLs if present
        if (href.includes('uddg=')) {
          try {
            const parsed = new URL(href.startsWith('http') ? href : `https://duckduckgo.com${href}`);
            const target = parsed.searchParams.get('uddg');
            if (target) href = target;
          } catch {}
        }
        if (!href.startsWith('http://') && !href.startsWith('https://')) return;
        results.push({
          title,
          url: href,
          domain: extractDomain(href),
          snippet,
          provider: 'duckduckgo',
          reason: assignReason(href, 'duckduckgo'),
          score: 20,
        });
      });
      if (results.length > 0) return results;
    } catch {}

    // Fallback to lightweight DuckDuckGo Lite when HTML endpoint throttles or yields 0 hits
    try {
      const liteUrl = `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`;
      const { response: liteRes } = await safeFetchWithUrlGuard(liteUrl, {
        policy: 'public_only',
        timeoutMs: 6500,
        init: {
          signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
            Accept: 'text/html',
          },
        },
      });
      if (!liteRes.ok) return [];
      const liteHtml = await liteRes.text();
      const $ = cheerio.load(liteHtml);
      const liteResults: SearchCandidate[] = [];
      $('a.result-link').each((_idx, el) => {
        if (liteResults.length >= 10) return;
        let href = String($(el).attr('href') || '').trim();
        const title = $(el).text().trim();
        if (href.includes('uddg=')) {
          try {
            const parsed = new URL(href.startsWith('http') ? href : `https://duckduckgo.com${href}`);
            const target = parsed.searchParams.get('uddg');
            if (target) href = target;
          } catch {}
        }
        if (!href.startsWith('http://') && !href.startsWith('https://')) return;
        const snippet = $(el).closest('tr').next().find('.result-snippet').text().trim();
        liteResults.push({
          title,
          url: href,
          domain: extractDomain(href),
          snippet,
          provider: 'duckduckgo_lite',
          reason: assignReason(href, 'duckduckgo'),
          score: 19,
        });
      });
      return liteResults;
    } catch {
      return [];
    }
  },
};

const githubRepoSearchProvider: SearchProviderAdapter = {
  id: 'github_api',
  async search(query: string, signal?: AbortSignal): Promise<SearchCandidate[]> {
    const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&per_page=5`;
    try {
      const { response } = await safeFetchWithUrlGuard(url, {
        policy: 'public_only',
        timeoutMs: 6500,
        init: {
          signal,
          headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': 'LORPH-Agent/1.0',
          },
        },
      });
      if (!response.ok) return [];
      const data = (await response.json()) as any;
      const items = Array.isArray(data?.items) ? data.items : [];
      return items.map((r: any) => ({
        title: String(r.full_name || r.name || 'GitHub repo'),
        url: String(r.html_url),
        domain: 'github.com',
        snippet: String(r.description || ''),
        provider: 'github_api',
        reason: 'GitHub repository',
        score: 22,
      }));
    } catch {
      return [];
    }
  },
};

const stackExchangeProvider: SearchProviderAdapter = {
  id: 'stackexchange_api',
  async search(query: string, signal?: AbortSignal): Promise<SearchCandidate[]> {
    const url = `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=${encodeURIComponent(query)}&site=stackoverflow&pagesize=5`;
    try {
      const { response } = await safeFetchWithUrlGuard(url, {
        policy: 'public_only',
        timeoutMs: 6500,
        init: {
          signal,
          headers: { 'User-Agent': 'LORPH-Agent/1.0' },
        },
      });
      if (!response.ok) return [];
      const data = (await response.json()) as any;
      const items = Array.isArray(data?.items) ? data.items : [];
      return items.map((it: any) => ({
        title: String(it.title || 'StackOverflow question'),
        url: String(it.link),
        domain: 'stackoverflow.com',
        snippet: Array.isArray(it.tags) ? `Tags: ${it.tags.join(', ')}` : '',
        provider: 'stackexchange',
        reason: 'Technical Q&A discussion',
        score: 18,
      }));
    } catch {
      return [];
    }
  },
};

const hackerNewsSearchProvider: SearchProviderAdapter = {
  id: 'hackernews_algolia',
  async search(query: string, signal?: AbortSignal): Promise<SearchCandidate[]> {
    const url = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=5`;
    try {
      const { response } = await safeFetchWithUrlGuard(url, {
        policy: 'public_only',
        timeoutMs: 5000,
        init: { signal, headers: { Accept: 'application/json' } },
      });
      if (!response.ok) return [];
      const data = (await response.json()) as any;
      const hits = Array.isArray(data?.hits) ? data.hits : [];
      return hits
        .map((h: any) => {
          const itemUrl = h.url || (h.objectID ? `https://news.ycombinator.com/item?id=${h.objectID}` : '');
          if (!itemUrl) return null;
          return {
            title: String(h.title || 'Hacker News story'),
            url: String(itemUrl),
            domain: extractDomain(String(itemUrl)),
            snippet: `${h.points || 0} points · ${h.num_comments || 0} comments`,
            provider: 'hackernews',
            reason: assignReason(String(itemUrl), 'hackernews'),
            score: 19,
          } as SearchCandidate;
        })
        .filter((x: SearchCandidate | null): x is SearchCandidate => Boolean(x));
    } catch {
      return [];
    }
  },
};

const wikipediaSearchProvider: SearchProviderAdapter = {
  id: 'wikipedia_api',
  async search(query: string, signal?: AbortSignal): Promise<SearchCandidate[]> {
    const isArabic = /[\u0600-\u06FF]/.test(query);
    const langHost = isArabic ? 'ar.wikipedia.org' : 'en.wikipedia.org';
    const url = `https://${langHost}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=4&format=json`;
    try {
      const { response } = await safeFetchWithUrlGuard(url, {
        policy: 'public_only',
        timeoutMs: 4500,
        init: {
          signal,
          headers: { 'User-Agent': 'LORPH-Agent/1.0 (https://lorph.ai)' },
        },
      });
      if (!response.ok) return [];
      const data = (await response.json()) as any;
      const rows = Array.isArray(data?.query?.search) ? data.query.search : [];
      return rows.map((row: any) => {
        const title = String(row.title || '');
        const pageUrl = `https://${langHost}/wiki/${encodeURIComponent(title.replace(/\s+/g, '_'))}`;
        const plainSnippet = cheerio.load(`<span>${String(row.snippet || '')}</span>`).text().trim();
        return {
          title: `${title} — Wikipedia`,
          url: pageUrl,
          domain: langHost,
          snippet: plainSnippet,
          provider: 'wikipedia',
          reason: 'Encyclopedic reference',
          score: 17,
        };
      });
    } catch {
      return [];
    }
  },
};

export const SEARCH_PROVIDERS: SearchProviderAdapter[] = [
  duckDuckGoHtmlProvider,
  githubRepoSearchProvider,
  stackExchangeProvider,
  hackerNewsSearchProvider,
  wikipediaSearchProvider,
];

export async function fetchReadablePage(
  targetUrl: string,
  options: { maxChars?: number; signal?: AbortSignal } = {}
): Promise<{ ok: boolean; title?: string; text: string; error?: string }> {
  const maxChars = Math.max(500, Math.min(16000, options.maxChars || 5000));
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const { response } = await safeFetchWithUrlGuard(targetUrl, {
        policy: 'public_only',
        maxRedirects: 3,
        timeoutMs: 8500,
        init: {
          signal: options.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
            Accept: 'text/html,text/plain,application/json',
          },
        },
      });
      if (!response.ok) {
        if (attempt < 2 && response.status >= 500) continue;
        return { ok: false, text: '', error: `HTTP ${response.status}` };
      }
      const ctype = (response.headers.get('content-type') || '').toLowerCase();
      const raw = await response.text();
      if (ctype.includes('json') || ctype.includes('text/plain') || ctype.includes('markdown')) {
        return { ok: true, text: raw.trim().slice(0, maxChars) };
      }

      const $ = cheerio.load(raw);
      const title = $('title').first().text().trim();
      $('script, style, noscript, nav, footer, header, aside, svg, iframe').remove();
      const mainEl = $('main, article, [role="main"], .markdown-body, .content').first();
      const rawText = (mainEl.length ? mainEl.text() : $('body').text())
        .replace(/\r/g, '')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      if (!rawText) {
        return { ok: false, title, text: '', error: 'Empty page body after extraction' };
      }
      return { ok: true, title, text: rawText.slice(0, maxChars) };
    } catch (err: any) {
      if (options.signal?.aborted) {
        return { ok: false, text: '', error: 'Cancelled' };
      }
      if (attempt >= 2) {
        return { ok: false, text: '', error: err?.message || 'Fetch failed' };
      }
    }
  }
  return { ok: false, text: '', error: 'Failed to read page' };
}

export async function runContextualWebSearch(input: {
  query: string;
  projectHint?: string;
  maxPagesToRead?: number;
  maxChars?: number;
  signal?: AbortSignal;
}): Promise<ContextualSearchOutput> {
  const cleanQuery = String(input.query || '').trim();
  const cacheKey = `${cleanQuery.toLowerCase()}::${(input.projectHint || '').toLowerCase()}`;
  const cached = SEARCH_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const refinedQueries = buildRefinedQueries(cleanQuery, input.projectHint);
  const terms = cleanQuery
    .toLowerCase()
    .split(/[^a-z0-9\u0600-\u06ff_.-]+/i)
    .filter((t) => t.length >= 2);

  // Parallel search across primary + fallback providers
  const searchPromises: Array<Promise<SearchCandidate[]>> = [];
  for (const provider of SEARCH_PROVIDERS) {
    searchPromises.push(provider.search(refinedQueries[0], input.signal));
  }
  if (refinedQueries[1]) {
    searchPromises.push(duckDuckGoHtmlProvider.search(refinedQueries[1], input.signal));
  }

  const batches = await Promise.allSettled(searchPromises);
  const deduped = new Map<string, SearchCandidate>();
  for (const res of batches) {
    if (res.status !== 'fulfilled') continue;
    for (const c of res.value) {
      const normUrl = c.url.split('#')[0];
      if (!deduped.has(normUrl)) {
        deduped.set(normUrl, { ...c, url: normUrl, score: scoreCandidate(c, terms) });
      }
    }
  }

  const ranked = Array.from(deduped.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);

  const maxPages = Math.max(1, Math.min(5, input.maxPagesToRead || 3));
  const pagesToRead = ranked.slice(0, maxPages);
  const readResults = await Promise.all(
    pagesToRead.map((item) =>
      fetchReadablePage(item.url, {
        maxChars: Math.round((input.maxChars || 10000) / maxPages),
        signal: input.signal,
      })
    )
  );

  let pagesRead = 0;
  const extractedChunks: string[] = [];
  const sources: AgentActivitySourceItem[] = ranked.map((cand, idx) => {
    const readRes = idx < readResults.length ? readResults[idx] : undefined;
    const readOk = Boolean(readRes?.ok && readRes.text);
    if (readOk) {
      pagesRead += 1;
      extractedChunks.push(
        `### Source ${idx + 1}: ${readRes?.title || cand.title}\nURL: ${cand.url}\nReason: ${cand.reason}\n\n${readRes!.text}`
      );
    }
    return {
      title: readRes?.title || cand.title,
      url: cand.url,
      domain: cand.domain,
      reason: cand.reason,
      excerpt: readOk ? readRes!.text.slice(0, 280) : cand.snippet.slice(0, 240),
      readOk,
    };
  });

  const maxTotalChars = Math.max(1000, Math.min(20000, input.maxChars || 10000));
  const extractedContent = extractedChunks.join('\n\n---\n\n').slice(0, maxTotalChars);

  const out: ContextualSearchOutput = {
    query: cleanQuery,
    refinedQueries,
    sources,
    pagesRead,
    extractedContent:
      extractedContent ||
      ranked.map((r) => `- ${r.title} (${r.url}): ${r.snippet}`).join('\n') ||
      'No readable sources found.',
  };

  if (SEARCH_CACHE.size >= MAX_CACHE_SIZE) {
    const oldest = SEARCH_CACHE.keys().next().value;
    if (oldest) SEARCH_CACHE.delete(oldest);
  }
  SEARCH_CACHE.set(cacheKey, { value: out, expiresAt: Date.now() + CACHE_TTL_MS });
  return out;
}
