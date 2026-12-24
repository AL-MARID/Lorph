import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { storageDb } from '../storageDb';
import { isHostedOrBuildEnvironment, LocalSecretsBootstrapError } from './localEnvSecrets';

const SESSION_COOKIE_NAME = 'lorph_sid';
const EPHEMERAL_SIGNING_KEY = crypto.randomBytes(32);

export interface AuthSessionContext {
  userId: string;
  username: string;
  role: 'owner';
  sessionId: string;
  csrfToken: string;
  authSource: 'bearer' | 'cookie';
}

declare global {
  namespace Express {
    interface Request {
      lorphAuth?: AuthSessionContext;
    }
  }
}

function getSessionSigningKey(): Buffer {
  if (process.env.LORPH_SECRETS_BOOTSTRAP_FAILED === '1') {
    throw new LocalSecretsBootstrapError(
      'Session signing halted because local runtime secrets failed to initialize.',
      'SESSION_SIGNING_HALTED'
    );
  }
  const configured = (process.env.LORPH_SESSION_SECRET || process.env.LORPH_MASTER_KEY || '').trim();
  if (configured.length >= 16) {
    return crypto.createHash('sha256').update(`lorph-session:${configured}`, 'utf8').digest();
  }
  if (!isHostedOrBuildEnvironment()) {
    throw new LocalSecretsBootstrapError(
      'Missing LORPH_SESSION_SECRET in local runtime environment; refusing to sign sessions with an ephemeral fallback key.',
      'LOCAL_SESSION_SECRET_MISSING'
    );
  }
  return EPHEMERAL_SIGNING_KEY;
}

export function hashSessionToken(rawToken: string): string {
  return crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(rawToken, 'utf8')
    .digest('hex');
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

export function isAllowedHostOrOrigin(req: Request): { ok: boolean; originHint: string; reason?: string } {
  const hostHeader = String(req.headers.host || '').split(':')[0].toLowerCase().trim();
  const originHeader = String(req.headers.origin || '').trim();
  const refererHeader = String(req.headers.referer || '').trim();

  const isLocalHost = (h: string) =>
    h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]';

  let configuredAppHost = '';
  try {
    if (process.env.APP_URL && process.env.APP_URL.trim() !== '') {
      configuredAppHost = new URL(process.env.APP_URL).hostname.toLowerCase();
    }
  } catch {}

  const isAllowedHostname = (h: string): boolean => {
    if (!h) return false;
    if (isLocalHost(h)) return true;
    if (configuredAppHost && h === configuredAppHost) return true;
    if (process.env.K_SERVICE && (h.endsWith('.run.app') || h.endsWith('.usercontent.goog') || h.endsWith('.google.com'))) {
      return true;
    }
    return false;
  };

  if (hostHeader && !isAllowedHostname(hostHeader) && !/^[a-z0-9.-]+$/i.test(hostHeader)) {
    return { ok: false, originHint: '', reason: 'Malformed Host header' };
  }

  const candidateOrigin = originHeader || refererHeader;
  if (candidateOrigin) {
    try {
      const originUrl = new URL(candidateOrigin);
      const originHost = originUrl.hostname.toLowerCase();
      if (isAllowedHostname(originHost)) {
        return { ok: true, originHint: originUrl.origin };
      }
      if (hostHeader && originHost === hostHeader) {
        return { ok: true, originHint: originUrl.origin };
      }
      return { ok: false, originHint: originUrl.origin, reason: `Untrusted Origin: ${originHost}` };
    } catch {
      return { ok: false, originHint: '', reason: 'Invalid Origin/Referer header' };
    }
  }

  // Missing Origin/Referer is valid for direct navigation or CLI clients targeting loopback/same-host
  if (hostHeader && !isAllowedHostname(hostHeader) && !process.env.K_SERVICE) {
    return { ok: false, originHint: '', reason: `Untrusted Host header: ${hostHeader}` };
  }

  return { ok: true, originHint: hostHeader || 'localhost' };
}

export function isLocalRequestIp(req: Request): boolean {
  const ip = String(req.ip || req.socket.remoteAddress || '').toLowerCase();
  return (
    ip === '127.0.0.1' ||
    ip === '::1' ||
    ip === '::ffff:127.0.0.1' ||
    ip.startsWith('127.')
  );
}

export function issueLocalOwnerSession(req: Request, res: Response): {
  user: { id: string; username: string; role: 'owner' };
  token: string;
  csrfToken: string;
  expiresAt: number;
} {
  const owner = storageDb.ensureLocalOwnerUser();
  const originCheck = isAllowedHostOrOrigin(req);
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const csrfToken = crypto.randomBytes(24).toString('base64url');
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const sessionId = `sess_${crypto.randomBytes(12).toString('hex')}`;

  storageDb.createAuthSession({
    id: sessionId,
    userId: owner.id,
    tokenHash,
    csrfToken,
    originHint: originCheck.originHint,
    expiresAt,
  });

  const isHttps =
    req.secure ||
    String(req.headers['x-forwarded-proto'] || '').toLowerCase().includes('https');

  const cookieParts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${7 * 24 * 60 * 60}`,
    ...(isHttps ? ['SameSite=None', 'Secure', 'Partitioned'] : ['SameSite=Lax']),
  ];
  res.setHeader('Set-Cookie', cookieParts.join('; '));

  return {
    user: { id: owner.id, username: owner.username, role: 'owner' },
    token: rawToken,
    csrfToken,
    expiresAt,
  };
}

export function extractBearerAuthToken(req: Request): string | null {
  const xSession = String(req.headers['x-lorph-session'] || '').trim();
  if (xSession) return xSession;

  const auth = String(req.headers.authorization || '').trim();
  if (/^Bearer\s+/i.test(auth)) {
    const val = auth.replace(/^Bearer\s+/i, '').trim();
    if (val) return val;
  }
  return null;
}

export function resolveRequestSession(req: Request): AuthSessionContext | null {
  const explicitToken = extractBearerAuthToken(req);
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME] || null;

  const tryValidate = (raw: string | null, source: 'bearer' | 'cookie'): AuthSessionContext | null => {
    if (!raw) return null;
    const tokenHash = hashSessionToken(raw);
    const session = storageDb.getAuthSessionByTokenHash(tokenHash);
    if (!session || session.revokedAt || session.expiresAt <= Date.now()) {
      return null;
    }
    return {
      userId: session.userId,
      username: session.username || 'local_owner',
      role: 'owner',
      sessionId: session.id,
      csrfToken: session.csrfToken,
      authSource: source,
    };
  };

  return tryValidate(explicitToken, 'bearer') || tryValidate(cookieToken, 'cookie');
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (process.env.LORPH_AUTH_MODE === 'disabled_test' && process.env.NODE_ENV === 'test') {
    req.lorphAuth = {
      userId: 'local_owner',
      username: 'local_owner',
      role: 'owner',
      sessionId: 'test_session',
      csrfToken: 'test_csrf',
      authSource: 'bearer',
    };
    return next();
  }

  const hostCheck = isAllowedHostOrOrigin(req);
  if (!hostCheck.ok) {
    return res.status(403).json({
      error: hostCheck.reason || 'Untrusted Host/Origin',
      code: 'UNTRUSTED_ORIGIN',
    });
  }

  const resolved = resolveRequestSession(req);
  if (!resolved) {
    return res.status(401).json({
      error: 'Authentication required. Acquire a session via /api/auth/session.',
      code: 'AUTH_REQUIRED',
    });
  }

  // For cookie-authenticated mutating requests, enforce CSRF token header unless explicit session token header was sent
  const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase());
  if (isMutating && resolved.authSource === 'cookie') {
    const csrfHeader = String(req.headers['x-lorph-csrf'] || '').trim();
    const expectedDigest = crypto.createHash('sha256').update(resolved.csrfToken, 'utf8').digest();
    const actualDigest = crypto.createHash('sha256').update(csrfHeader, 'utf8').digest();
    if (!csrfHeader || !crypto.timingSafeEqual(actualDigest, expectedDigest)) {
      return res.status(403).json({
        error: 'Invalid or missing CSRF token',
        code: 'INVALID_CSRF',
      });
    }
  }

  req.lorphAuth = resolved;
  next();
}
