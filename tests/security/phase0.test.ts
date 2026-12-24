import { describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import http from 'node:http';
import {
  classifyIpAddress,
  resolveAndValidateUrlDns,
  safeFetchWithUrlGuard,
  sanitizeContentDispositionFilename,
  validateUrlSyntaxWithPolicy,
} from '../../server/security/urlGuard';
import { SecretVault } from '../../server/security/secretVault';
import { SlidingWindowRateLimiter } from '../../server/security/rateLimiter';
import { requireAuth, issueLocalOwnerSession } from '../../server/security/authMiddleware';
import { LorphStorageDatabase } from '../../server/storageDb';

describe('Phase 0 Security Remediation', () => {
  describe('urlGuard SSRF & DNS Rebinding Protection', () => {
    it('blocks metadata, private, loopback, and non-http schemes on public_only policy', () => {
      const blocked = [
        'http://169.254.169.254/latest/meta-data',
        'http://100.100.100.200/latest/meta-data',
        'http://metadata.google.internal/computeMetadata/v1',
        'http://127.0.0.1:11434/api/tags',
        'http://localhost:3000/api/health',
        'http://[::1]:11434/api/tags',
        'http://[::ffff:127.0.0.1]/secret',
        'http://[::ffff:7f00:0001]/secret',
        'http://10.0.0.5/admin',
        'http://192.168.1.10/router',
        'http://172.16.0.4/internal',
        'http://100.64.0.1/cgnat',
        'file:///etc/passwd',
        'javascript:alert(1)',
        'https://user:pass@example.com/file.pdf',
      ];
      for (const u of blocked) {
        const res = validateUrlSyntaxWithPolicy(u, { policy: 'public_only' });
        expect(res.ok, `Expected blocked: ${u}`).toBe(false);
      }
    });

    it('allows explicit local_inference loopback while still blocking metadata and private subnets', () => {
      expect(
        validateUrlSyntaxWithPolicy('http://127.0.0.1:11434/api/chat', { policy: 'local_inference' }).ok
      ).toBe(true);
      expect(
        validateUrlSyntaxWithPolicy('http://localhost:11434/api/chat', { policy: 'local_inference' }).ok
      ).toBe(true);
      expect(
        validateUrlSyntaxWithPolicy('http://169.254.169.254/latest/meta-data', { policy: 'local_inference' }).ok
      ).toBe(false);
      expect(
        validateUrlSyntaxWithPolicy('http://10.20.30.40:11434', { policy: 'local_inference' }).ok
      ).toBe(false);
    });

    it('classifies IPv4-mapped IPv6 addresses accurately', () => {
      expect(classifyIpAddress('::ffff:127.0.0.1').isLoopback).toBe(true);
      expect(classifyIpAddress('::ffff:169.254.169.254').isMetadata).toBe(true);
      expect(classifyIpAddress('::ffff:7f00:1').isLoopback).toBe(true);
      expect(classifyIpAddress('93.184.216.34').isPrivateOrReserved).toBe(false);
    });

    it('blocks hostnames whose DNS lookup resolves to private or metadata IPs (DNS rebinding guard)', async () => {
      const evilDns = await resolveAndValidateUrlDns('https://rebind.attacker.test/file.pdf', {
        policy: 'public_only',
        lookupFn: async () => [{ address: '169.254.169.254', family: 4 }],
      });
      expect(evilDns.ok).toBe(false);

      const okDns = await resolveAndValidateUrlDns('https://example.com/file.pdf', {
        policy: 'public_only',
        lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
      });
      expect(okDns.ok).toBe(true);
      expect(okDns.pinnedAddresses?.[0].address).toBe('93.184.216.34');
    });

    it('re-validates HTTP redirect Location targets and blocks redirects to internal/metadata IPs', async () => {
      const mockFetch: any = async () => ({
        status: 302,
        ok: false,
        headers: new Map([['location', 'http://169.254.169.254/latest/meta-data']]) as any,
      });

      await expect(
        safeFetchWithUrlGuard('https://public.example.com/start', {
          policy: 'public_only',
          lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
          fetchImpl: mockFetch,
        })
      ).rejects.toThrow(/blocked/i);
    });

    it('sanitizes Content-Disposition filenames safely', () => {
      expect(sanitizeContentDispositionFilename('../../evil\r\n"file".pdf')).toBe('.._.._evilfile.pdf');
      expect(sanitizeContentDispositionFilename('..')).toBe('download.bin');
    });
  });

  describe('SecretVault AES-256-GCM Encryption & Redaction', () => {
    it('encrypts with random IVs, rejects tampered ciphertexts, and redacts sensitive tokens', () => {
      const vault = new SecretVault('test-only-strong-master-key-0123456789');
      expect(vault.persistenceMode).toBe('env');

      const enc1 = vault.encrypt('super-secret-api-key-999');
      const enc2 = vault.encrypt('super-secret-api-key-999');
      expect(enc1.iv).not.toBe(enc2.iv);
      expect(vault.decrypt(enc1)).toBe('super-secret-api-key-999');

      const tampered = { ...enc1, ct: Buffer.from('tampered').toString('base64') };
      expect(() => vault.decrypt(tampered)).toThrow();

      vault.registerSensitiveValue('my_private_ollama_secret_42');
      const redacted = vault.redactSecrets(
        'Authorization: Bearer abcdef1234567890 key=my_private_ollama_secret_42 sk-abcdef1234567890abcdef'
      );
      expect(redacted).not.toContain('my_private_ollama_secret_42');
      expect(redacted).not.toContain('sk-abcdef1234567890abcdef');
      expect(redacted).toContain('[REDACTED]');
    });
  });

  describe('Rate Limiter, Local Auth & CSRF Middleware, and DB Migrations', () => {
    it('enforces sliding-window rate limits per bucket and IP', () => {
      const rl = new SlidingWindowRateLimiter();
      expect(rl.check('exec:127.0.0.1', 2, 10_000).allowed).toBe(true);
      expect(rl.check('exec:127.0.0.1', 2, 10_000).allowed).toBe(true);
      const third = rl.check('exec:127.0.0.1', 2, 10_000);
      expect(third.allowed).toBe(false);
      expect(third.retryAfterMs).toBeGreaterThan(0);
    });

    it('creates all v1..v4 additive SQLite tables alongside preserved tables in :memory: DB', () => {
      const db = new LorphStorageDatabase(':memory:');
      const rows = db
        .getDatabase()
        .prepare(`SELECT name FROM sqlite_master WHERE type='table'`)
        .all() as Array<{ name: string }>;
      const tableNames = new Set(rows.map((r) => r.name));
      for (const expected of [
        'chat_sessions',
        'user_memory',
        'memory_settings',
        'custom_providers',
        'users',
        'auth_sessions',
        'secret_vault',
        'workspaces',
        'agent_runs',
        'agent_tasks',
        'agent_steps',
        'tool_approvals',
        'mcp_servers',
        'skill_configs',
      ]) {
        expect(tableNames.has(expected), `Missing table ${expected}`).toBe(true);
      }
      db.close();
    });

    it('rejects unauthenticated requests, untrusted origins, and missing CSRF on cookie mutating routes', async () => {
      const app = express();
      app.use(express.json());
      app.post('/test/session', (req, res) => {
        const issued = issueLocalOwnerSession(req, res);
        res.json(issued);
      });
      app.post('/test/protected', requireAuth, (_req, res) => {
        res.json({ ok: true });
      });

      const server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
      const addr = server.address() as any;
      const base = `http://127.0.0.1:${addr.port}`;

      try {
        // 1. No auth -> 401
        const r1 = await fetch(`${base}/test/protected`, { method: 'POST' });
        expect(r1.status).toBe(401);

        // 2. Acquire session
        const rAuth = await fetch(`${base}/test/session`, { method: 'POST' });
        expect(rAuth.status).toBe(200);
        const cookie = rAuth.headers.get('set-cookie') || '';
        const sidCookie = cookie.split(';')[0];
        const authJson: any = await rAuth.json();
        expect(authJson.token).toBeTruthy();
        expect(authJson.csrfToken).toBeTruthy();

        // 3. Cookie without CSRF header -> 403
        const rNoCsrf = await fetch(`${base}/test/protected`, {
          method: 'POST',
          headers: { Cookie: sidCookie },
        });
        expect(rNoCsrf.status).toBe(403);

        // 4. Untrusted Origin -> 403
        const rBadOrigin = await fetch(`${base}/test/protected`, {
          method: 'POST',
          headers: {
            'X-Lorph-Session': authJson.token,
            Origin: 'https://evil.attacker.example',
          },
        });
        expect(rBadOrigin.status).toBe(403);

        // 5. Cookie + CSRF header -> 200
        const rWithCsrf = await fetch(`${base}/test/protected`, {
          method: 'POST',
          headers: {
            Cookie: sidCookie,
            'X-Lorph-CSRF': authJson.csrfToken,
            Origin: base,
          },
        });
        expect(rWithCsrf.status).toBe(200);

        // 6. Explicit session header -> 200
        const rWithHeader = await fetch(`${base}/test/protected`, {
          method: 'POST',
          headers: {
            'X-Lorph-Session': authJson.token,
          },
        });
        expect(rWithHeader.status).toBe(200);
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    });
  });
});
