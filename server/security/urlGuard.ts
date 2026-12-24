import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import fetch, { RequestInit, Response } from 'node-fetch';

export type UrlPolicyMode = 'public_only' | 'external_provider' | 'local_inference';

export interface UrlValidationResult {
  ok: boolean;
  normalized?: string;
  parsed?: URL;
  isLoopback?: boolean;
  error?: string;
}

export interface DnsPinnedResolution {
  ok: boolean;
  url?: URL;
  normalized?: string;
  pinnedAddresses?: Array<{ address: string; family: 4 | 6 }>;
  error?: string;
}

const BLOCKED_METADATA_HOSTS = new Set([
  '169.254.169.254',
  '169.254.170.2',
  '100.100.100.200',
  'metadata.google.internal',
  'metadata.goog',
  'fd00:ec2::254',
  '0.0.0.0',
  '::',
]);

function stripBrackets(hostname: string): string {
  return String(hostname || '').trim().replace(/^\[|\]$/g, '').toLowerCase();
}

function parseIpv4Int(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let val = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    val = ((val << 8) | n) >>> 0;
  }
  return val;
}

function unwrapIpv4FromIpv6(rawIp: string): string | null {
  const ip = stripBrackets(rawIp).split('%')[0];
  if (!net.isIPv6(ip)) return null;

  // Dotted IPv4-mapped / compatible forms like ::ffff:127.0.0.1 or ::127.0.0.1
  const v4MappedDotted = ip.match(/^(?:0*:)*ffff:(\d+\.\d+\.\d+\.\d+)$/i) || ip.match(/^::(\d+\.\d+\.\d+\.\d+)$/);
  if (v4MappedDotted && net.isIPv4(v4MappedDotted[1])) {
    return v4MappedDotted[1];
  }

  // Hex 32-bit IPv4-mapped form like ::ffff:7f00:0001 or ::ffff:7f00:1
  const v4MappedHex = ip.match(/^(?:0*:)*ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
  if (v4MappedHex) {
    const hi = parseInt(v4MappedHex[1], 16);
    const lo = parseInt(v4MappedHex[2], 16);
    if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
      return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
    }
  }

  // 6to4 prefix 2002:xxxx:yyyy:: embeds IPv4 in the next two hextets
  const sixToFour = ip.match(/^2002:([0-9a-f]{1,4}):([0-9a-f]{1,4})(?::|$)/i);
  if (sixToFour) {
    const hi = parseInt(sixToFour[1], 16);
    const lo = parseInt(sixToFour[2], 16);
    if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
      return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
    }
  }

  return null;
}

export function classifyIpAddress(rawIp: string): {
  isIp: boolean;
  family: 4 | 6 | 0;
  isLoopback: boolean;
  isMetadata: boolean;
  isPrivateOrReserved: boolean;
} {
  const clean = stripBrackets(rawIp).split('%')[0];
  const ipVersion = net.isIP(clean);
  if (ipVersion === 0) {
    return { isIp: false, family: 0, isLoopback: false, isMetadata: false, isPrivateOrReserved: false };
  }

  if (ipVersion === 4) {
    const n = parseIpv4Int(clean);
    if (n === null) {
      return { isIp: true, family: 4, isLoopback: false, isMetadata: false, isPrivateOrReserved: true };
    }
    const o1 = (n >>> 24) & 0xff;
    const o2 = (n >>> 16) & 0xff;
    const isMetadata =
      (o1 === 169 && o2 === 254) || // Link-local & AWS/GCP/Azure metadata
      clean === '100.100.100.200' || // Alibaba Cloud metadata
      o1 === 0; // Unspecified / current network
    const isLoopback = o1 === 127;
    const isPrivateOrReserved =
      isMetadata ||
      o1 === 10 ||
      (o1 === 172 && o2 >= 16 && o2 <= 31) ||
      (o1 === 192 && o2 === 168) ||
      (o1 === 100 && o2 >= 64 && o2 <= 127) || // CGNAT 100.64.0.0/10
      (o1 === 192 && o2 === 0) ||
      (o1 === 198 && (o2 === 18 || o2 === 19 || o2 === 51)) ||
      (o1 === 203 && o2 === 0) ||
      o1 >= 224; // Multicast + reserved 240.0.0.0/4

    return { isIp: true, family: 4, isLoopback, isMetadata, isPrivateOrReserved };
  }

  // IPv6 inspection (including mapped IPv4 unwrapping)
  const unwrappedV4 = unwrapIpv4FromIpv6(clean);
  if (unwrappedV4) {
    const v4Class = classifyIpAddress(unwrappedV4);
    return {
      isIp: true,
      family: 6,
      isLoopback: v4Class.isLoopback,
      isMetadata: v4Class.isMetadata,
      isPrivateOrReserved: v4Class.isPrivateOrReserved,
    };
  }

  const normalizedHex = clean.toLowerCase();
  const isLoopback = normalizedHex === '::1' || normalizedHex === '0:0:0:0:0:0:0:1';
  const isUnspecified = normalizedHex === '::' || normalizedHex === '0:0:0:0:0:0:0:0';
  const isMetadata = normalizedHex === 'fd00:ec2::254' || normalizedHex.startsWith('fe80:') || isUnspecified;
  const isUniqueLocal = normalizedHex.startsWith('fc') || normalizedHex.startsWith('fd');
  const isLinkLocal = /^fe[89ab][0-9a-f]?:/i.test(normalizedHex);
  const isMulticast = normalizedHex.startsWith('ff');
  const isDocOrBench = normalizedHex.startsWith('2001:db8:') || normalizedHex.startsWith('100::');

  return {
    isIp: true,
    family: 6,
    isLoopback,
    isMetadata,
    isPrivateOrReserved: isUnspecified || isMetadata || isUniqueLocal || isLinkLocal || isMulticast || isDocOrBench,
  };
}

export function isLoopbackHostname(rawHost: string): boolean {
  const host = stripBrackets(rawHost);
  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  const ipClass = classifyIpAddress(host);
  return ipClass.isIp && ipClass.isLoopback;
}

export function validateUrlSyntaxWithPolicy(
  rawUrl: string,
  options: { policy?: UrlPolicyMode; allowLoopback?: boolean } = {}
): UrlValidationResult {
  const policy: UrlPolicyMode = options.policy || (options.allowLoopback ? 'external_provider' : 'public_only');
  const allowLoopback =
    typeof options.allowLoopback === 'boolean'
      ? options.allowLoopback
      : policy === 'local_inference';

  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'URL cannot be empty' };
  }
  if (/[\r\n\0]/.test(trimmed)) {
    return { ok: false, error: 'URL contains forbidden control characters' };
  }

  let candidate = trimmed;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    if (!/^https?:\/\//i.test(candidate)) {
      return { ok: false, error: 'Only http:// and https:// URLs are allowed' };
    }
  } else if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    return { ok: false, error: 'Only http:// and https:// URLs are allowed' };
  } else {
    candidate =
      allowLoopback && /^(localhost|127\.0\.0\.1|\[::1\])/i.test(candidate)
        ? `http://${candidate}`
        : `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, error: 'Invalid URL syntax' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// URLs are allowed' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Embedded credentials in URL are not allowed' };
  }

  const host = stripBrackets(parsed.hostname);
  if (!host) {
    return { ok: false, error: 'URL host is missing' };
  }

  if (
    BLOCKED_METADATA_HOSTS.has(host) ||
    host.startsWith('169.254.') ||
    host.endsWith('.internal') ||
    host === 'metadata'
  ) {
    return { ok: false, error: 'Cloud metadata and internal hosts are blocked' };
  }

  const hostIpClass = classifyIpAddress(host);
  const hostIsLoopback = isLoopbackHostname(host);

  if (hostIpClass.isIp) {
    if (hostIpClass.isMetadata) {
      return { ok: false, error: 'Cloud metadata and link-local IP addresses are blocked' };
    }
    if (hostIpClass.isLoopback) {
      if (!allowLoopback) {
        return { ok: false, error: 'Loopback hosts are not allowed under this policy' };
      }
    } else if (hostIpClass.isPrivateOrReserved) {
      return { ok: false, error: 'Private and reserved IP addresses are not allowed' };
    }
  } else {
    if (host.endsWith('.local') || host.endsWith('.lan') || host.endsWith('.home')) {
      return { ok: false, error: 'Private network hosts (.local/.lan/.home) are not allowed' };
    }
    if (hostIsLoopback && !allowLoopback) {
      return { ok: false, error: 'Loopback hosts are not allowed under this policy' };
    }
  }

  // Re-verify pathname doesn't smuggle non-standard port 0
  if (parsed.port === '0') {
    return { ok: false, error: 'Invalid port number' };
  }

  return {
    ok: true,
    parsed,
    isLoopback: hostIsLoopback,
    normalized: parsed.toString().replace(/\/+$/, ''),
  };
}

export async function resolveAndValidateUrlDns(
  rawUrl: string,
  options: {
    policy?: UrlPolicyMode;
    allowLoopback?: boolean;
    lookupFn?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
  } = {}
): Promise<DnsPinnedResolution> {
  const syntax = validateUrlSyntaxWithPolicy(rawUrl, options);
  if (!syntax.ok || !syntax.parsed) {
    return { ok: false, error: syntax.error };
  }

  const allowLoopback =
    typeof options.allowLoopback === 'boolean'
      ? options.allowLoopback
      : (options.policy || 'public_only') === 'local_inference';

  const parsed = syntax.parsed;
  const host = stripBrackets(parsed.hostname);
  const ipFamily = net.isIP(host);

  if (ipFamily === 4 || ipFamily === 6) {
    const ipClass = classifyIpAddress(host);
    if (ipClass.isMetadata || (!ipClass.isLoopback && ipClass.isPrivateOrReserved) || (ipClass.isLoopback && !allowLoopback)) {
      return { ok: false, error: `Blocked destination IP address: ${host}` };
    }
    return {
      ok: true,
      url: parsed,
      normalized: syntax.normalized,
      pinnedAddresses: [{ address: host, family: ipFamily as 4 | 6 }],
    };
  }

  let resolved: Array<{ address: string; family: number }>;
  try {
    if (options.lookupFn) {
      resolved = await options.lookupFn(host);
    } else {
      resolved = await dns.lookup(host, { all: true, verbatim: true });
    }
  } catch (err: any) {
    return { ok: false, error: `DNS lookup failed for ${host}: ${err?.message || 'ENOTFOUND'}` };
  }

  if (!Array.isArray(resolved) || resolved.length === 0) {
    return { ok: false, error: `DNS lookup returned no addresses for ${host}` };
  }

  const validAddrs: Array<{ address: string; family: 4 | 6 }> = [];
  for (const record of resolved) {
    const ipClass = classifyIpAddress(record.address);
    if (!ipClass.isIp) continue;
    if (ipClass.isMetadata) {
      return { ok: false, error: `DNS resolved to blocked metadata/link-local IP (${record.address})` };
    }
    if (ipClass.isLoopback && !allowLoopback) {
      return { ok: false, error: `DNS resolved to blocked loopback IP (${record.address})` };
    }
    if (!ipClass.isLoopback && ipClass.isPrivateOrReserved) {
      return { ok: false, error: `DNS resolved to blocked private/reserved IP (${record.address})` };
    }
    validAddrs.push({
      address: stripBrackets(record.address),
      family: (ipClass.family === 6 ? 6 : 4) as 4 | 6,
    });
  }

  if (validAddrs.length === 0) {
    return { ok: false, error: `No valid routable addresses resolved for ${host}` };
  }

  return {
    ok: true,
    url: parsed,
    normalized: syntax.normalized,
    pinnedAddresses: validAddrs,
  };
}

export function createPinnedLookupAgent(
  protocol: string,
  pinnedAddresses: Array<{ address: string; family: 4 | 6 }>
): http.Agent | https.Agent {
  const primary = pinnedAddresses[0];
  const customLookup = (
    _hostname: string,
    opts: any,
    cb?: (err: NodeJS.ErrnoException | null, address: string | Array<{ address: string; family: number }>, family?: number) => void
  ) => {
    const callback = typeof opts === 'function' ? opts : cb;
    if (!callback) return;
    const optionsObj = typeof opts === 'object' && opts !== null ? opts : {};
    if (optionsObj.all) {
      callback(
        null,
        pinnedAddresses.map((p) => ({ address: p.address, family: p.family }))
      );
      return;
    }
    const preferred =
      optionsObj.family === 6
        ? pinnedAddresses.find((p) => p.family === 6) || primary
        : optionsObj.family === 4
        ? pinnedAddresses.find((p) => p.family === 4) || primary
        : primary;
    callback(null, preferred.address, preferred.family);
  };

  if (protocol === 'https:') {
    return new https.Agent({ lookup: customLookup as any, keepAlive: false });
  }
  return new http.Agent({ lookup: customLookup as any, keepAlive: false });
}

export async function safeFetchWithUrlGuard(
  rawUrl: string,
  options: {
    policy?: UrlPolicyMode;
    allowLoopback?: boolean;
    maxRedirects?: number;
    timeoutMs?: number;
    init?: Omit<RequestInit, 'redirect' | 'agent'>;
    lookupFn?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
    fetchImpl?: typeof fetch;
  } = {}
): Promise<{ response: Response; finalUrl: string }> {
  const maxRedirects = typeof options.maxRedirects === 'number' ? options.maxRedirects : 3;
  const timeoutMs = typeof options.timeoutMs === 'number' ? options.timeoutMs : 15000;
  const fetchFn = options.fetchImpl || fetch;

  let currentUrl = rawUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const resolved = await resolveAndValidateUrlDns(currentUrl, {
      policy: options.policy,
      allowLoopback: options.allowLoopback,
      lookupFn: options.lookupFn,
    });
    if (!resolved.ok || !resolved.url || !resolved.pinnedAddresses) {
      const err: any = new Error(resolved.error || 'Blocked URL');
      err.code = 'SSRF_BLOCKED';
      throw err;
    }

    const agent = createPinnedLookupAgent(resolved.url.protocol, resolved.pinnedAddresses);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const externalSignal = options.init?.signal as AbortSignal | undefined;
    const onExtAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) controller.abort();
      else externalSignal.addEventListener('abort', onExtAbort, { once: true });
    }

    try {
      const response = await fetchFn(resolved.url.toString(), {
        ...(options.init || {}),
        redirect: 'manual',
        agent: agent as any,
        signal: controller.signal,
      });

      const status = response.status;
      if (status >= 300 && status < 400) {
        try {
          agent.destroy();
        } catch {}
        const location = response.headers.get('location');
        if (!location) {
          throw new Error(`HTTP ${status} redirect missing Location header`);
        }
        if (hop >= maxRedirects) {
          throw new Error(`Exceeded maximum redirects (${maxRedirects})`);
        }
        currentUrl = new URL(location, resolved.url).toString();
        continue;
      }

      const cleanupAgent = () => {
        try {
          agent.destroy();
        } catch {}
      };
      if (response.body && typeof (response.body as any).once === 'function') {
        (response.body as any).once('close', cleanupAgent);
        (response.body as any).once('error', cleanupAgent);
      }

      return { response, finalUrl: resolved.url.toString() };
    } catch (err) {
      try {
        agent.destroy();
      } catch {}
      throw err;
    } finally {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExtAbort);
      }
    }
  }

  throw new Error(`Exceeded maximum redirects (${maxRedirects})`);
}

export function sanitizeContentDispositionFilename(rawFilename: string | undefined, fallback = 'download.bin'): string {
  const clean = String(rawFilename || '')
    .replace(/[\r\n\0]/g, '')
    .replace(/[/\\]+/g, '_')
    .replace(/["'<>|:*?]+/g, '')
    .trim()
    .slice(0, 120);
  if (!clean || clean === '.' || clean === '..') return fallback;
  return clean;
}
