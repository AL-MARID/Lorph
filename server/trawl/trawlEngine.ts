
export interface TrawlPageContent {
  url: string;
  title: string;
  text: string;
  links: string[];
  linkAnchors?: Record<string, string>;
  images: string[];
  imageCaptions?: Record<string, string>;
  videos: string[];
  documents: string[];
  headings: string[];
  publishedDate?: string;
  tierUsed: number;
  fetchTimeMs: number;
}

export interface TrawlSessionOptions {
  timeoutMs?: number;
  maxRedirects?: number;
}

function sanitizeWellFormed(input: string): string {
  if (!input) return '';
  return typeof (input as any).toWellFormed === 'function'
    ? (input as any).toWellFormed()
    : input.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '');
}

function stripScrapedEmojis(input: string): string {
  if (!input) return '';
  return sanitizeWellFormed(input)
    .replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\uFE0E\uFE0F\u200D]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * TRAWL: TypeScript Resilient Adaptive Web-extraction Layer.
 * Provides multi-tier progressive extraction across HTML pages and online files (PDF, DOCX, CSV, TXT, MD).
 */
export class TrawlSession {
  private timeoutMs: number;
  private peakMemoryBytes: number = 0;
  private jinaInFlight: number = 0;
  private jinaQueue: Array<() => void> = [];

  constructor(options: TrawlSessionOptions = {}) {
    this.timeoutMs = options.timeoutMs || 10000;
    this.updateMemory();
  }

  private async acquireJinaSlot(): Promise<void> {
    if (this.jinaInFlight < 20) {
      this.jinaInFlight++;
      return;
    }
    await new Promise<void>(resolve => this.jinaQueue.push(resolve));
  }

  private releaseJinaSlot(): void {
    const next = this.jinaQueue.shift();
    if (next) {
      next();
    } else {
      this.jinaInFlight = Math.max(0, this.jinaInFlight - 1);
    }
  }

  private updateMemory(): void {
    const mem = process.memoryUsage().heapUsed;
    if (mem > this.peakMemoryBytes) {
      this.peakMemoryBytes = mem;
    }
  }

  public getPeakMemoryMB(): number {
    this.updateMemory();
    return Math.round(this.peakMemoryBytes / (1024 * 1024));
  }

  private isDocumentUrl(url: string, contentType = ''): 'pdf' | 'docx' | 'text' | null {
    const lowerUrl = url.toLowerCase();
    const lowerCt = contentType.toLowerCase();
    if (lowerCt.includes('application/pdf') || /\.pdf($|\?)/i.test(lowerUrl) || /arxiv\.org\/pdf\/[0-9.]+/i.test(lowerUrl)) {
      return 'pdf';
    }
    if (
      lowerCt.includes('wordprocessingml') ||
      lowerCt.includes('msword') ||
      /\.docx($|\?)/i.test(lowerUrl)
    ) {
      return 'docx';
    }
    if (
      lowerCt.includes('text/csv') ||
      lowerCt.includes('text/plain') ||
      lowerCt.includes('text/markdown') ||
      /\.(csv|txt|md)($|\?)/i.test(lowerUrl)
    ) {
      return 'text';
    }
    return null;
  }

  private async extractRemoteDocument(
    url: string,
    docType: 'pdf' | 'docx' | 'text',
    buffer: Buffer,
    startTime: number
  ): Promise<TrawlPageContent | null> {
    try {
      const fileName = decodeURIComponent(url.split('/').pop()?.split('?')[0] || 'Document');
      let extractedText = '';

      if (docType === 'pdf') {
        const pdfjsMod: any = await import('pdfjs-dist/legacy/build/pdf.mjs');
        const pdfjs = pdfjsMod.default || pdfjsMod;
        const loadingTask = pdfjs.getDocument({
          data: new Uint8Array(buffer),
          disableWorker: true,
          verbosity: 0
        });
        const pdfDoc = await loadingTask.promise;
        const pageParts: string[] = [];
        const maxPages = Math.min(pdfDoc.numPages || 1, 14);
        for (let p = 1; p <= maxPages; p++) {
          const page = await pdfDoc.getPage(p);
          const tc = await page.getTextContent();
          const line = (tc.items || []).map((it: any) => it.str || '').join(' ').replace(/\s+/g, ' ').trim();
          if (line) pageParts.push(line);
          if (pageParts.join('\n').length >= 7000) break;
        }
        extractedText = pageParts.join('\n').slice(0, 7000);
      } else if (docType === 'docx') {
        const mammothMod: any = await import('mammoth');
        const mammoth = mammothMod.default || mammothMod;
        const res = await mammoth.extractRawText({ buffer });
        extractedText = String(res?.value || '').replace(/\s+/g, ' ').trim().slice(0, 7000);
      } else {
        extractedText = buffer.toString('utf8').replace(/\s+/g, ' ').trim().slice(0, 7000);
      }

      extractedText = sanitizeWellFormed(extractedText);
      if (extractedText.length < 40) return null;

      return {
        url,
        title: fileName,
        text: extractedText,
        links: [],
        images: [],
        imageCaptions: {},
        videos: [],
        documents: [url],
        headings: [],
        tierUsed: 1,
        fetchTimeMs: Date.now() - startTime
      };
    } catch {
      return null;
    }
  }

  /**
   * Solve and extract content from a target URL through progressive tiers.
   */
  public async solve(url: string): Promise<TrawlPageContent | null> {
    const startTime = Date.now();
    this.updateMemory();

    const likelyDoc = this.isDocumentUrl(url);

    // Tier 1: Lightweight HTTP fetch with modern Chrome headers (handles HTML & remote files)
    try {
      const t1 = await this.fetchPayloadWithTimeout(
        url,
        {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
          'Accept': likelyDoc ? 'application/pdf,application/octet-stream,text/plain,*/*' : 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9,ar;q=0.8',
          'Upgrade-Insecure-Requests': '1'
        },
        likelyDoc ? 6500 : 2600,
        Boolean(likelyDoc)
      );

      if (t1) {
        const detectedDoc = this.isDocumentUrl(url, t1.contentType);
        if (detectedDoc && t1.buffer) {
          if (t1.buffer.byteLength > 0 && t1.buffer.byteLength <= 15 * 1024 * 1024) {
            const parsedDoc = await this.extractRemoteDocument(url, detectedDoc, t1.buffer, startTime);
            if (parsedDoc) return parsedDoc;
          }
          return null;
        }

        const html = t1.text || (t1.buffer ? t1.buffer.toString('utf8') : '');
        if (html) {
          const extracted = this.extractFromHtml(url, html, 1, Date.now() - startTime);
          if (extracted && extracted.text.length > 120) {
            return extracted;
          }
        }
      }
    } catch {
      // Advance to Tier 2 on failure
    }

    if (likelyDoc) return null;

    // Tier 2: Concurrency-gated Jina Reader fallback
    await this.acquireJinaSlot();
    try {
      const jinaUrl = `https://r.jina.ai/${url}`;
      const jinaPayload = await this.fetchPayloadWithTimeout(
        jinaUrl,
        {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept': 'text/plain, text/markdown, */*'
        },
        4200,
        false
      );

      if (jinaPayload?.text) {
        const extracted = this.extractFromJinaMarkdown(url, jinaPayload.text, 2, Date.now() - startTime);
        if (extracted && extracted.text.length > 120) {
          return extracted;
        }
      }
    } catch {
    } finally {
      this.releaseJinaSlot();
    }

    // Tier 3: Direct crawler header fallback
    try {
      const directPayload = await this.fetchPayloadWithTimeout(
        url,
        {
          'User-Agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)',
          'Accept': 'text/html,*/*'
        },
        2000,
        false
      );

      if (directPayload?.text) {
        const extracted = this.extractFromHtml(url, directPayload.text, 3, Date.now() - startTime);
        if (extracted && extracted.text.length > 120) {
          return extracted;
        }
      }
    } catch {}

    return null;
  }

  private extractFromJinaMarkdown(url: string, rawMd: string, tier: number, fetchTimeMs: number): TrawlPageContent | null {
    if (!rawMd || rawMd.length < 180 || this.isChallengeOrCaptcha(rawMd)) {
      return null;
    }

    let title = '';
    let publishedDate: string | undefined;
    let body = rawMd;

    const titleMatch = rawMd.match(/^Title:\s*(.+)$/m);
    if (titleMatch?.[1]) {
      title = titleMatch[1].trim();
    }

    const pubMatch = rawMd.match(/^Published Time:\s*(.+)$/m);
    if (pubMatch?.[1]) {
      const iso = pubMatch[1].match(/(\d{4}-\d{2}-\d{2})/);
      if (iso) publishedDate = iso[1];
    }

    const contentIdx = rawMd.indexOf('Markdown Content:');
    if (contentIdx !== -1) {
      body = rawMd.slice(contentIdx + 'Markdown Content:'.length).trim();
    } else {
      body = rawMd
        .replace(/^Title:.*$/m, '')
        .replace(/^URL Source:.*$/m, '')
        .replace(/^Published Time:.*$/m, '')
        .trim();
    }

    const headings: string[] = [];
    for (const hm of body.matchAll(/^#{1,4}\s+(.+)$/gm)) {
      const cleanH = stripScrapedEmojis(
        (hm[1] || '')
          .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
          .replace(/[*_`~]/g, '')
      );
      if (cleanH.length >= 6 && cleanH.length <= 100 && !headings.includes(cleanH)) {
        headings.push(cleanH);
      }
      if (headings.length >= 10) break;
    }

    const links: string[] = [];
    const linkAnchors: Record<string, string> = {};
    const documents: string[] = [];
    const videos: string[] = [];
    const images: string[] = [];
    const imageCaptions: Record<string, string> = {};
    const badImgSrcRe = /logo|icon|favicon|badge|shields\.io|badgen\.net|img\.shields|camo\.githubusercontent|discord|stargazers|contributors|sponsors|license|build[-_]?status|coverage|downloads|version|sprite|pixel|spacer|placeholder|default-og|og-image|social[-_]?preview|counter|tracker|beacon|1x1|avatar|profile/i;
    const badImgAltRe = /^(image|photo|thumbnail|thumb|cover|banner|untitled|img|screenshot|badge|build|license)|(\b(?:logo|icon|badge|discord|members|stargazers|forks|contributors|sponsors|shield|stars)\b)/i;

    for (const im of body.matchAll(/!\[([^\]]{10,160})\]\((https?:\/\/[^)\s]+)\)/g)) {
      const alt = stripScrapedEmojis((im[1] || '').replace(/[\[\]]/g, ' '));
      const src = im[2];
      const wordCount = alt.split(/\s+/).filter(Boolean).length;
      if (
        src &&
        alt.length >= 12 &&
        wordCount >= 3 &&
        !badImgSrcRe.test(src) &&
        !/\.(svg|ico)($|\?)/i.test(src) &&
        !badImgAltRe.test(alt)
      ) {
        if (!images.includes(src)) {
          images.push(src);
          imageCaptions[src] = alt;
        }
      }
      if (images.length >= 4) break;
    }

    for (const lm of body.matchAll(/(?<!!)\[([^\]]{1,140})\]\((https?:\/\/[^)\s]+)\)/g)) {
      const rawAnchor = stripScrapedEmojis((lm[1] || '').replace(/[*_`~]/g, ' '));
      const href = (lm[2] || '').split('#')[0];
      if (!href) continue;
      const lowerHref = href.toLowerCase();
      if (/youtube\.com\/watch\?v=|youtu\.be\//.test(lowerHref)) {
        if (videos.length < 2 && !videos.includes(href)) videos.push(href);
        continue;
      }
      if (/\.(pdf|docx|xlsx|pptx|csv)($|\?)/i.test(href) || href.includes('arxiv.org/pdf/')) {
        if (!documents.includes(href)) documents.push(href);
      }
      if (
        !lowerHref.includes('google.com') &&
        !lowerHref.includes('facebook.com') &&
        !lowerHref.includes('twitter.com') &&
        !lowerHref.includes('linkedin.com') &&
        !links.includes(href)
      ) {
        links.push(href);
        if (rawAnchor.length >= 2) {
          linkAnchors[href] = rawAnchor.slice(0, 120);
        }
      }
      if (links.length >= 120) break;
    }

    const plainText = body
      .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/[*_`>|~]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!publishedDate) {
      publishedDate = this.extractPublicationDate(url, rawMd.slice(0, 1500));
    }

    const prioritizedLinks = [
      ...links.filter(l => /github\.com\/[^\/]+\/[^\/]+|gitlab\.com\/|\.pdf($|\?)|arxiv\.org/i.test(l)),
      ...links.filter(l => !/github\.com\/[^\/]+\/[^\/]+|gitlab\.com\/|\.pdf($|\?)|arxiv\.org/i.test(l))
    ].slice(0, 90);

    return {
      url,
      title: stripScrapedEmojis(title || url),
      text: sanitizeWellFormed(plainText.slice(0, 6000)),
      links: prioritizedLinks,
      linkAnchors,
      images,
      imageCaptions,
      videos,
      documents,
      headings,
      publishedDate,
      tierUsed: tier,
      fetchTimeMs
    };
  }

  private async fetchPayloadWithTimeout(
    url: string,
    headers: Record<string, string>,
    timeout = this.timeoutMs,
    asBinary = false
  ): Promise<{ contentType: string; text?: string; buffer?: Buffer } | null> {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeout);
    try {
      const res = await fetch(url, {
        headers,
        signal: controller.signal,
        redirect: 'follow'
      });
      if (!res || !res.ok) return null;
      const contentType = res.headers.get('content-type') || '';
      const isDocCt = Boolean(this.isDocumentUrl(url, contentType));
      if (asBinary || isDocCt) {
        const ab = await res.arrayBuffer();
        return { contentType, buffer: Buffer.from(ab) };
      }
      const text = await res.text();
      return { contentType, text };
    } catch {
      return null;
    } finally {
      clearTimeout(id);
    }
  }

  private isChallengeOrCaptcha(html: string): boolean {
    const lower = html.slice(0, 6000).toLowerCase();
    return (
      lower.includes('anomaly-modal') ||
      lower.includes('cf-browser-verification') ||
      lower.includes('attention required! | cloudflare') ||
      lower.includes('verify you are human') ||
      lower.includes('just a moment...') ||
      lower.includes('enable javascript and cookies to continue')
    );
  }

  private extractPublicationDate(url: string, html: string): string | undefined {
    const normalizeDate = (raw?: string): string | undefined => {
      if (!raw) return undefined;
      const cleaned = raw.trim().replace(/^["']|["']$/g, '');
      const isoMatch = cleaned.match(/(\d{4}-\d{2}-\d{2})/);
      if (isoMatch) return isoMatch[1];
      const parsed = Date.parse(cleaned);
      if (!Number.isNaN(parsed)) {
        const d = new Date(parsed);
        if (d.getUTCFullYear() >= 1995 && d.getUTCFullYear() <= 2030) {
          return d.toISOString().split('T')[0];
        }
      }
      return cleaned.slice(0, 24);
    };

    const jsonLdMatch = html.match(/"(?:datePublished|dateModified|uploadDate)"\s*:\s*"([^"]{8,35})"/i);
    if (jsonLdMatch?.[1]) {
      const d = normalizeDate(jsonLdMatch[1]);
      if (d) return d;
    }

    const metaMatch =
      html.match(/<meta[^>]+(?:property|name)=["'](?:article:published_time|article:modified_time|og:updated_time|pubdate|publication_date|dc\.date\.issued|date|sailthru\.date|parsely-pub-date)["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:article:published_time|article:modified_time|og:updated_time|pubdate|publication_date|dc\.date\.issued|date)["']/i) ||
      html.match(/<time[^>]+datetime=["']([^"']+)["']/i);
    if (metaMatch?.[1]) {
      const d = normalizeDate(metaMatch[1]);
      if (d) return d;
    }

    const urlDateMatch = url.match(/\/(20[12]\d)[\/-](\d{2})[\/-](\d{2})(?:\/|$|\?|-)/);
    if (urlDateMatch) {
      return `${urlDateMatch[1]}-${urlDateMatch[2]}-${urlDateMatch[3]}`;
    }

    return undefined;
  }

  private extractFromHtml(url: string, html: string, tier: number, fetchTimeMs: number): TrawlPageContent | null {
    if (this.isChallengeOrCaptcha(html)) {
      return null;
    }

    let title = '';
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    if (titleMatch && titleMatch[1]) {
      title = titleMatch[1].trim();
    }

    // Extract ONLY authentic article images that carry real alt/figcaption descriptions (never logos/badges/counters)
    const images: string[] = [];
    const imageCaptions: Record<string, string> = {};
    const badImageRe = /logo|icon|favicon|badge|shields\.io|badgen\.net|img\.shields|camo\.githubusercontent|discord|stargazers|contributors|sponsors|license|build[-_]?status|coverage|downloads|version|sprite|pixel|spacer|placeholder|emoji|author|profile|avatar|banner|share-default|default-og|og-image|social[-_]?preview|counter|tracker|beacon|1x1/i;
    const badHtmlAltRe = /^(image|photo|thumbnail|thumb|cover|banner|untitled|img|screenshot|badge|build|license)|(\b(?:logo|icon|badge|discord|members|stargazers|forks|contributors|sponsors|shield|stars)\b)/i;

    const figureMatches = html.matchAll(/<figure[^>]*>([\s\S]{0,1600}?)<\/figure>/gi);
    for (const fm of figureMatches) {
      const block = fm[1] || '';
      const srcM = block.match(/<img[^>]+src=["'](https?:\/\/[^"'\s]+)["']/i);
      const altM = block.match(/alt=["']([^"']{8,180})["']/i);
      const capM = block.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i);
      const src = srcM?.[1];
      const capRaw = stripScrapedEmojis((capM?.[1] || altM?.[1] || '').replace(/<[^>]+>/g, '').replace(/[\[\]]/g, ' '));
      const wordCount = capRaw.split(/\s+/).filter(Boolean).length;
      if (src && !badImageRe.test(src) && !/\.(svg|ico)($|\?)/i.test(src) && capRaw.length >= 12 && wordCount >= 3 && !badHtmlAltRe.test(capRaw)) {
        if (!images.includes(src)) {
          images.push(src);
          imageCaptions[src] = capRaw.slice(0, 180);
        }
      }
      if (images.length >= 4) break;
    }

    if (images.length < 4) {
      const imgMatches = html.matchAll(/<img\s+([^>]{10,450})>/gi);
      for (const m of imgMatches) {
        const attrs = m[1] || '';
        const srcM = attrs.match(/\bsrc=["'](https?:\/\/[^"'\s]+)["']/i);
        const altM = attrs.match(/\balt=["']([^"']{12,180})["']/i);
        const src = srcM?.[1];
        const alt = stripScrapedEmojis((altM?.[1] || '').replace(/[\[\]]/g, ' '));
        const wordCount = alt.split(/\s+/).filter(Boolean).length;
        if (
          src &&
          alt.length >= 14 &&
          wordCount >= 3 &&
          !badHtmlAltRe.test(alt) &&
          !badImageRe.test(src) &&
          !/\.(svg|ico)($|\?)/i.test(src)
        ) {
          if (!images.includes(src)) {
            images.push(src);
            imageCaptions[src] = alt.slice(0, 180);
          }
        }
        if (images.length >= 4) break;
      }
    }

    // Extract video links (watch, youtu.be, and embed iframes)
    const videos: string[] = [];
    const ytMatch = html.match(/https?:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/g);
    if (ytMatch) {
      for (const rawYt of ytMatch.slice(0, 3)) {
        const vidM = rawYt.match(/([\w-]{11})$/);
        const normalizedYt = vidM ? `https://www.youtube.com/watch?v=${vidM[1]}` : rawYt;
        if (!videos.includes(normalizedYt)) videos.push(normalizedYt);
      }
    }

    // Extract outbound & relative internal links WITH anchor text + documents (PDF, DOCX, XLSX, CSV) for deep recursive crawling
    const links: string[] = [];
    const linkAnchors: Record<string, string> = {};
    const documents: string[] = [];
    const linkMatches = html.matchAll(/<a[^>]+href=["']([^"'\s#]+)["'][^>]*>([\s\S]{0,260}?)<\/a>/gi);
    const skipExtRe = /\.(png|jpe?g|gif|webp|svg|ico|css|js|woff2?|ttf|eot|mp4|mp3|zip|gz|tar)(\?|$)/i;
    for (const match of linkMatches) {
      const rawHref = (match[1] || '').trim();
      if (!rawHref || /^(?:javascript:|mailto:|tel:|data:)/i.test(rawHref)) continue;
      let resolvedHref = '';
      try {
        resolvedHref = new URL(rawHref, url).href;
      } catch {
        continue;
      }
      if (!resolvedHref.startsWith('http') || skipExtRe.test(resolvedHref)) continue;
      const cleanHref = resolvedHref.split('#')[0];
      if (!cleanHref || cleanHref === url.split('#')[0]) continue;
      const anchorClean = stripScrapedEmojis((match[2] || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' '));
      const lowerHref = cleanHref.toLowerCase();
      if (
        !lowerHref.includes('google.com') &&
        !lowerHref.includes('facebook.com') &&
        !lowerHref.includes('twitter.com') &&
        !lowerHref.includes('x.com/intent') &&
        !lowerHref.includes('linkedin.com/share') &&
        !lowerHref.includes('instagram.com') &&
        !lowerHref.includes('pinterest.com') &&
        !links.includes(cleanHref)
      ) {
        links.push(cleanHref);
        if (anchorClean.length >= 2) {
          linkAnchors[cleanHref] = anchorClean.slice(0, 120);
        }
      }
      if (/\.(pdf|docx|xlsx|pptx|csv)($|\?)/i.test(cleanHref) || cleanHref.includes('arxiv.org/pdf/')) {
        if (!documents.includes(cleanHref)) documents.push(cleanHref);
      }
      if (links.length >= 120) break;
    }

    // Extract headings for authentic Chrome text-fragment (#:~:text=) citations
    const headings: string[] = [];
    const headingMatches = html.matchAll(/<h[1-4][^>]*>(.*?)<\/h[1-4]>/gi);
    for (const match of headingMatches) {
      const clean = match[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      if (clean.length >= 6 && clean.length <= 100 && !headings.includes(clean)) {
        headings.push(clean);
      }
    }

    // Strip scripts, styles, navigations, footers, and inline tags
    const sanitized = html
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
      .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, ' ')
      .replace(/<nav\b[^<]*(?:(?!<\/nav>)<[^<]*)*<\/nav>/gi, ' ')
      .replace(/<footer\b[^<]*(?:(?!<\/footer>)<[^<]*)*<\/footer>/gi, ' ')
      .replace(/<header\b[^<]*(?:(?!<\/header>)<[^<]*)*<\/header>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\s+/g, ' ')
      .trim();

    const publishedDate = this.extractPublicationDate(url, html);
    const prioritizedLinks = [
      ...links.filter(l => /github\.com\/[^\/]+\/[^\/]+|gitlab\.com\/|\.pdf($|\?)|arxiv\.org/i.test(l)),
      ...links.filter(l => !/github\.com\/[^\/]+\/[^\/]+|gitlab\.com\/|\.pdf($|\?)|arxiv\.org/i.test(l))
    ].slice(0, 90);

    const cleanHeadings = headings.map(stripScrapedEmojis).filter(Boolean);
    return {
      url,
      title: stripScrapedEmojis(title || url),
      text: sanitizeWellFormed(sanitized.slice(0, 6000)),
      links: prioritizedLinks,
      linkAnchors,
      images,
      imageCaptions,
      videos,
      documents,
      headings: cleanHeadings,
      publishedDate,
      tierUsed: tier,
      fetchTimeMs
    };
  }

  public async close(): Promise<void> {
    this.updateMemory();
  }
}
