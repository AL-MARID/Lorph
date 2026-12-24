import { describe, it, expect, afterEach } from 'vitest';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import dotenv from 'dotenv';
import {
  ensureLocalRuntimeSecrets,
  isHostedOrBuildEnvironment,
  loadLocalDotenvFiles,
  LocalSecretsBootstrapError,
} from '../../server/security/localEnvSecrets';
import { SecretVault } from '../../server/security/secretVault';
import { hashSessionToken } from '../../server/security/authMiddleware';
import { storageDb } from '../../server/storageDb';

const REPO_ROOT = path.resolve(__dirname, '../..');
const createdTempDirs: string[] = [];

function makeTempDir(prefix = 'lorph-secrets-test-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  createdTempDirs.push(dir);
  return dir;
}

afterEach(() => {
  delete process.env.LORPH_SECRETS_BOOTSTRAP_FAILED;
  while (createdTempDirs.length > 0) {
    const dir = createdTempDirs.pop()!;
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {}
  }
});

describe('Local Runtime .env Secret Bootstrap & Git Protection', () => {
  it('1. generates cryptographically random 64-hex LORPH_MASTER_KEY and LORPH_SESSION_SECRET in .env on first local run', () => {
    const dir = makeTempDir();
    const env: NodeJS.ProcessEnv = { NODE_ENV: 'production' };

    const result = ensureLocalRuntimeSecrets({
      cwd: dir,
      env,
      argv: ['node', 'server.ts'],
      allowInTestOrHosted: true,
    });

    expect(result.status).toBe('created');
    expect(result.createdKeys).toEqual(['LORPH_MASTER_KEY', 'LORPH_SESSION_SECRET']);
    expect(result.preservedKeys).toEqual([]);

    const envPath = path.join(dir, '.env');
    expect(fs.existsSync(envPath)).toBe(true);

    const parsed = dotenv.parse(fs.readFileSync(envPath, 'utf8'));
    expect(parsed.LORPH_MASTER_KEY).toMatch(/^[a-f0-9]{64}$/);
    expect(parsed.LORPH_SESSION_SECRET).toMatch(/^[a-f0-9]{64}$/);
    expect(parsed.LORPH_MASTER_KEY).not.toBe(parsed.LORPH_SESSION_SECRET);
    expect(env.LORPH_MASTER_KEY).toBe(parsed.LORPH_MASTER_KEY);
    expect(env.LORPH_SESSION_SECRET).toBe(parsed.LORPH_SESSION_SECRET);
  });

  it('2. does not overwrite or regenerate secrets across subsequent restarts', () => {
    const dir = makeTempDir();
    const env1: NodeJS.ProcessEnv = { NODE_ENV: 'production' };

    ensureLocalRuntimeSecrets({ cwd: dir, env: env1, argv: ['node', 'server.ts'], allowInTestOrHosted: true });
    const firstContent = fs.readFileSync(path.join(dir, '.env'), 'utf8');

    // Simulate fresh process startup reading .env from disk
    const env2: NodeJS.ProcessEnv = { NODE_ENV: 'production' };
    loadLocalDotenvFiles(dir, env2);
    const secondResult = ensureLocalRuntimeSecrets({
      cwd: dir,
      env: env2,
      argv: ['node', 'server.ts'],
      allowInTestOrHosted: true,
    });

    expect(secondResult.status).toBe('existing');
    expect(secondResult.createdKeys).toEqual([]);
    expect(secondResult.preservedKeys).toEqual(['LORPH_MASTER_KEY', 'LORPH_SESSION_SECRET']);
    expect(env2.LORPH_MASTER_KEY).toBe(env1.LORPH_MASTER_KEY);
    expect(env2.LORPH_SESSION_SECRET).toBe(env1.LORPH_SESSION_SECRET);
    expect(fs.readFileSync(path.join(dir, '.env'), 'utf8')).toBe(firstContent);
  });

  it('3. preserves pre-existing LORPH secrets, user LLM keys, and comments while populating only missing keys', () => {
    const dir = makeTempDir();
    const envPath = path.join(dir, '.env');
    const preexistingMaster = 'preexisting-user-master-key-abcdef0123456789';
    fs.writeFileSync(
      envPath,
      [
        '# User custom configuration',
        `LORPH_MASTER_KEY="${preexistingMaster}"`,
        'LORPH_SESSION_SECRET=',
        'GEMINI_API_KEY="user-gemini-key-preserve-me"',
        '',
      ].join('\n'),
      'utf8'
    );

    const env: NodeJS.ProcessEnv = { NODE_ENV: 'production' };
    loadLocalDotenvFiles(dir, env);
    const result = ensureLocalRuntimeSecrets({
      cwd: dir,
      env,
      argv: ['node', 'server.ts'],
      allowInTestOrHosted: true,
    });

    expect(result.status).toBe('updated');
    expect(result.preservedKeys).toEqual(['LORPH_MASTER_KEY']);
    expect(result.createdKeys).toEqual(['LORPH_SESSION_SECRET']);

    const updatedRaw = fs.readFileSync(envPath, 'utf8');
    expect(updatedRaw).toContain('# User custom configuration');
    const parsed = dotenv.parse(updatedRaw);
    expect(parsed.LORPH_MASTER_KEY).toBe(preexistingMaster);
    expect(parsed.GEMINI_API_KEY).toBe('user-gemini-key-preserve-me');
    expect(parsed.LORPH_SESSION_SECRET).toMatch(/^[a-f0-9]{64}$/);
  });

  it('4. sets strict 0600 Linux permissions on .env and leaves no temp artifacts behind', () => {
    const dir = makeTempDir();
    ensureLocalRuntimeSecrets({
      cwd: dir,
      env: { NODE_ENV: 'production' },
      argv: ['node', 'server.ts'],
      allowInTestOrHosted: true,
    });

    const envPath = path.join(dir, '.env');
    const mode = fs.statSync(envPath).mode & 0o777;
    if (process.platform !== 'win32') {
      expect(mode).toBe(0o600);
    }

    const entries = fs.readdirSync(dir);
    expect(entries).toEqual(['.env']);
  });

  it('5. fails closed without static/ephemeral fallback when .env cannot be created or written', () => {
    const dir = makeTempDir();
    // Create a directory named ".env" so atomic rename/read fails even under privileged UIDs
    fs.mkdirSync(path.join(dir, '.env'));

    const env: NodeJS.ProcessEnv = { NODE_ENV: 'production' };
    expect(() =>
      ensureLocalRuntimeSecrets({
        cwd: dir,
        env,
        argv: ['node', 'server.ts'],
        allowInTestOrHosted: true,
      })
    ).toThrow(LocalSecretsBootstrapError);
    expect(env.LORPH_SECRETS_BOOTSTRAP_FAILED).toBe('1');

    // SecretVault & session signing refuse to initialize with fallback keys when bootstrap failed
    const prevFlag = process.env.LORPH_SECRETS_BOOTSTRAP_FAILED;
    process.env.LORPH_SECRETS_BOOTSTRAP_FAILED = '1';
    try {
      expect(() => new SecretVault()).toThrow(LocalSecretsBootstrapError);
      expect(() => hashSessionToken('sample-token')).toThrow(LocalSecretsBootstrapError);
    } finally {
      if (prevFlag === undefined) {
        delete process.env.LORPH_SECRETS_BOOTSTRAP_FAILED;
      } else {
        process.env.LORPH_SECRETS_BOOTSTRAP_FAILED = prevFlag;
      }
    }

    // Also verify non-existent parent directory write fails closed without creating any .env in workspace
    const badParentDir = path.join(dir, 'missing-parent-dir');

    const failEnv: NodeJS.ProcessEnv = { NODE_ENV: 'production' };
    expect(() =>
      ensureLocalRuntimeSecrets({
        cwd: badParentDir,
        env: failEnv,
        argv: ['node', 'server.ts'],
        allowInTestOrHosted: true,
      })
    ).toThrow(LocalSecretsBootstrapError);
    expect(failEnv.LORPH_SECRETS_BOOTSTRAP_FAILED).toBe('1');
  });

  it('6. never leaks secret values in error messages, subprocess stdout/stderr, or redacted strings', () => {
    const dir = makeTempDir();
    const bootstrapScriptPath = path.join(REPO_ROOT, 'server/security/bootstrapEnv.ts');

    // Simulate real Kali Linux launch in isolated temp directory (strip hosted / Vitest env vars)
    const run = spawnSync(
      process.execPath,
      [
        '--import',
        'tsx',
        '-e',
        `process.chdir(${JSON.stringify(dir)}); await import(${JSON.stringify(bootstrapScriptPath)});`,
      ],
      {
        cwd: REPO_ROOT,
        env: {
          PATH: process.env.PATH,
          HOME: dir,
          NODE_ENV: 'production',
        },
        encoding: 'utf8',
      }
    );

    expect(run.status).toBe(0);
    const parsed = dotenv.parse(fs.readFileSync(path.join(dir, '.env'), 'utf8'));
    const combinedOutput = `${run.stdout || ''}\n${run.stderr || ''}`;
    expect(combinedOutput).toContain('Initialized missing local runtime secrets');
    expect(combinedOutput).not.toContain(parsed.LORPH_MASTER_KEY);
    expect(combinedOutput).not.toContain(parsed.LORPH_SESSION_SECRET);

    // Also test fail-closed subprocess when ".env" is an unwritable directory
    const failDir = makeTempDir();
    fs.mkdirSync(path.join(failDir, '.env'));
    const failRun = spawnSync(
      process.execPath,
      [
        '--import',
        'tsx',
        '-e',
        `process.chdir(${JSON.stringify(failDir)}); await import(${JSON.stringify(bootstrapScriptPath)});`,
      ],
      {
        cwd: REPO_ROOT,
        env: {
          PATH: process.env.PATH,
          HOME: failDir,
          NODE_ENV: 'production',
        },
        encoding: 'utf8',
      }
    );

    expect(failRun.status).toBe(1);
    expect(failRun.stderr).toContain('[LORPH Security Fatal]');
    expect(failRun.stderr).not.toMatch(/[a-f0-9]{64}/);

    // Verify SecretVault.redactSecrets masks LORPH_MASTER_KEY and LORPH_SESSION_SECRET
    const vault = new SecretVault(parsed.LORPH_MASTER_KEY);
    const leaked = `LORPH_MASTER_KEY=${parsed.LORPH_MASTER_KEY} LORPH_SESSION_SECRET=${parsed.LORPH_SESSION_SECRET}`;
    const redacted = vault.redactSecrets(leaked, [parsed.LORPH_MASTER_KEY, parsed.LORPH_SESSION_SECRET]);
    expect(redacted).not.toContain(parsed.LORPH_MASTER_KEY);
    expect(redacted).not.toContain(parsed.LORPH_SESSION_SECRET);
  });

  it('7. .gitignore ignores .env and local secret/key files while keeping .env.example trackable', () => {
    const repo = makeTempDir('lorph-git-ignore-');
    execFileSync('git', ['init'], { cwd: repo });
    fs.copyFileSync(path.join(REPO_ROOT, '.gitignore'), path.join(repo, '.gitignore'));
    fs.copyFileSync(path.join(REPO_ROOT, '.env.example'), path.join(repo, '.env.example'));

    ensureLocalRuntimeSecrets({
      cwd: repo,
      env: { NODE_ENV: 'production' },
      argv: ['node', 'server.ts'],
      allowInTestOrHosted: true,
    });
    fs.writeFileSync(path.join(repo, '.env.local'), 'SECRET=123\n', 'utf8');
    fs.writeFileSync(path.join(repo, 'master.key'), 'deadbeef', 'utf8');
    fs.writeFileSync(path.join(repo, 'private.pem'), 'pem', 'utf8');

    const ignoredTargets = ['.env', '.env.local', 'master.key', 'private.pem'];
    for (const target of ignoredTargets) {
      const check = spawnSync('git', ['check-ignore', '-q', target], { cwd: repo });
      expect(check.status, `Expected ${target} to be ignored by .gitignore`).toBe(0);
    }

    const exampleCheck = spawnSync('git', ['check-ignore', '-q', '.env.example'], { cwd: repo });
    expect(exampleCheck.status).toBe(1);

    execFileSync('git', ['add', '.gitignore', '.env.example'], { cwd: repo });
    const tracked = execFileSync('git', ['ls-files'], { cwd: repo, encoding: 'utf8' })
      .trim()
      .split('\n');
    expect(tracked).toContain('.env.example');
    expect(tracked).toContain('.gitignore');
    expect(tracked).not.toContain('.env');

    // Verify .env.example itself contains no real/usable LORPH secrets
    const exampleParsed = dotenv.parse(fs.readFileSync(path.join(repo, '.env.example'), 'utf8'));
    expect(exampleParsed.LORPH_MASTER_KEY).toBe('');
    expect(exampleParsed.LORPH_SESSION_SECRET).toBe('');
  });

  it('8 & 9. detects tracked secret files, removes them via git rm --cached, and preserves local .env on disk', () => {
    const repo = makeTempDir('lorph-git-untrack-');
    execFileSync('git', ['init'], { cwd: repo });
    execFileSync('git', ['config', 'user.email', 'test@lorph.local'], { cwd: repo });
    execFileSync('git', ['config', 'user.name', 'LORPH Test'], { cwd: repo });

    fs.copyFileSync(path.join(REPO_ROOT, '.gitignore'), path.join(repo, '.gitignore'));
    fs.copyFileSync(path.join(REPO_ROOT, '.env.example'), path.join(repo, '.env.example'));

    ensureLocalRuntimeSecrets({
      cwd: repo,
      env: { NODE_ENV: 'production' },
      argv: ['node', 'server.ts'],
      allowInTestOrHosted: true,
    });
    fs.writeFileSync(path.join(repo, 'leaked.key'), 'secret-key-material', 'utf8');

    const originalEnvContent = fs.readFileSync(path.join(repo, '.env'), 'utf8');

    // Simulate historical mistake where .env and leaked.key were force-committed
    execFileSync('git', ['add', '-f', '.gitignore', '.env.example', '.env', 'leaked.key'], { cwd: repo });
    execFileSync('git', ['commit', '-m', 'accidental secret commit'], { cwd: repo });

    // Detect tracked secret files
    const trackedBefore = execFileSync('git', ['ls-files'], { cwd: repo, encoding: 'utf8' })
      .trim()
      .split('\n');
    const trackedSecrets = trackedBefore.filter((f) => /^\.env(?!\.example$)/.test(f) || /\.(key|pem|p12|pfx)$/i.test(f));
    expect(trackedSecrets).toEqual(['.env', 'leaked.key']);

    // Remove from Git index without deleting local files
    execFileSync('git', ['rm', '--cached', ...trackedSecrets], { cwd: repo });

    const trackedAfter = execFileSync('git', ['ls-files'], { cwd: repo, encoding: 'utf8' })
      .trim()
      .split('\n');
    expect(trackedAfter).not.toContain('.env');
    expect(trackedAfter).not.toContain('leaked.key');
    expect(trackedAfter).toContain('.env.example');

    // Local .env and leaked.key still exist intact on disk, and git status no longer offers .env as untracked
    expect(fs.existsSync(path.join(repo, '.env'))).toBe(true);
    expect(fs.readFileSync(path.join(repo, '.env'), 'utf8')).toBe(originalEnvContent);
    if (process.platform !== 'win32') {
      expect(fs.statSync(path.join(repo, '.env')).mode & 0o777).toBe(0o600);
    }
    const statusPorcelain = execFileSync('git', ['status', '--porcelain'], { cwd: repo, encoding: 'utf8' });
    expect(statusPorcelain).not.toContain('?? .env');
  });

  it('10. skips automatic .env generation inside hosted environments, build commands, and tests, while staying backwards-compatible', () => {
    expect(isHostedOrBuildEnvironment({ APPLET_ID: 'app-123' }, ['node', 'server.ts'])).toBe(true);
    expect(isHostedOrBuildEnvironment({ K_SERVICE: 'lorph-preview' }, ['node', 'server.ts'])).toBe(true);
    expect(isHostedOrBuildEnvironment({ NODE_ENV: 'production' }, ['node', 'node_modules/.bin/vite', 'build'])).toBe(true);
    expect(isHostedOrBuildEnvironment({ NODE_ENV: 'production' }, ['node', 'node_modules/.bin/tsc', '--noEmit'])).toBe(true);
    expect(isHostedOrBuildEnvironment({ NODE_ENV: 'production' }, ['tsx', 'server.ts'])).toBe(false);

    // Verify skipped in hosted mode even if .env does not exist
    const hostedDir = makeTempDir();
    const skipped = ensureLocalRuntimeSecrets({
      cwd: hostedDir,
      env: { K_SERVICE: 'lorph-cloudrun' },
      argv: ['tsx', 'server.ts'],
    });
    expect(skipped.status).toBe('skipped_non_local');
    expect(fs.existsSync(path.join(hostedDir, '.env'))).toBe(false);

    // Backwards compatibility: existing LORPH_MASTER_KEY & legacy ~/.config/lorph/master.key payloads remain decryptable
    const legacyHome = makeTempDir('lorph-legacy-home-');
    const legacyKeyDir = path.join(legacyHome, '.config', 'lorph');
    fs.mkdirSync(legacyKeyDir, { recursive: true, mode: 0o700 });
    const legacyHex = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(path.join(legacyKeyDir, 'master.key'), legacyHex, { mode: 0o600 });

    const origHome = process.env.HOME;
    const origMaster = process.env.LORPH_MASTER_KEY;
    const origAllow = process.env.LORPH_ALLOW_KEYFILE;
    try {
      process.env.HOME = legacyHome;
      delete process.env.LORPH_MASTER_KEY;
      process.env.LORPH_ALLOW_KEYFILE = '1';

      const legacyVault = new SecretVault();
      expect(legacyVault.persistenceMode).toBe('user_keyfile');
      legacyVault.saveSecret('test_compat', 'legacy_key', 'legacy-secret-value-123');

      // Now transition to .env LORPH_MASTER_KEY
      const newEnvVault = new SecretVault('new-dotenv-master-key-0123456789abcdef');
      expect(newEnvVault.persistenceMode).toBe('env');
      expect(newEnvVault.getSecret('test_compat', 'legacy_key')).toBe('legacy-secret-value-123');

      storageDb.deleteEncryptedSecret('test_compat:legacy_key');
    } finally {
      if (origHome === undefined) delete process.env.HOME;
      else process.env.HOME = origHome;
      if (origMaster === undefined) delete process.env.LORPH_MASTER_KEY;
      else process.env.LORPH_MASTER_KEY = origMaster;
      if (origAllow === undefined) delete process.env.LORPH_ALLOW_KEYFILE;
      else process.env.LORPH_ALLOW_KEYFILE = origAllow;
    }
  });
});
