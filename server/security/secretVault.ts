import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { storageDb } from '../storageDb';
import { isHostedOrBuildEnvironment, LocalSecretsBootstrapError } from './localEnvSecrets';

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);

export interface EncryptedSecretPayload {
  v: 1;
  iv: string;
  tag: string;
  ct: string;
}

export class SecretVault {
  private readonly masterKey: Buffer;
  public readonly persistenceMode: 'env' | 'user_keyfile' | 'ephemeral';
  private runtimeSecrets = new Set<string>();

  constructor(customMasterKey?: string) {
    const resolved = this.resolveMasterKey(customMasterKey);
    this.masterKey = resolved.key;
    this.persistenceMode = resolved.mode;
  }

  private resolveMasterKey(override?: string): { key: Buffer; mode: 'env' | 'user_keyfile' | 'ephemeral' } {
    if (!override && process.env.LORPH_SECRETS_BOOTSTRAP_FAILED === '1') {
      throw new LocalSecretsBootstrapError(
        'SecretVault initialization halted because local runtime secrets failed to initialize.',
        'SECRET_VAULT_INIT_HALTED'
      );
    }

    const envRaw = (override ?? process.env.LORPH_MASTER_KEY ?? '').trim();
    if (envRaw.length >= 16) {
      return {
        key: crypto.createHash('sha256').update(envRaw, 'utf8').digest(),
        mode: 'env',
      };
    }

    // Backwards-compatibility: honor existing ~/.config/lorph/master.key if present (or writable outside workspace)
    const uid = typeof process.geteuid === 'function' ? process.geteuid() : -1;
    const cwd = path.resolve(process.cwd());
    const home = os.homedir();
    const isHomeOutsideWorkspace = home && !path.resolve(home).startsWith(cwd + path.sep) && path.resolve(home) !== cwd;

    if ((uid !== 0 || process.env.LORPH_ALLOW_KEYFILE === '1') && isHomeOutsideWorkspace) {
      try {
        const keyDir = path.join(home, '.config', 'lorph');
        const keyPath = path.join(keyDir, 'master.key');
        if (fs.existsSync(keyPath)) {
          const hex = fs.readFileSync(keyPath, 'utf8').trim();
          if (/^[a-fA-F0-9]{64}$/.test(hex)) {
            return { key: Buffer.from(hex, 'hex'), mode: 'user_keyfile' };
          }
        }
        fs.mkdirSync(keyDir, { recursive: true, mode: 0o700 });
        const generated = crypto.randomBytes(32).toString('hex');
        fs.writeFileSync(keyPath, generated, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
        return { key: Buffer.from(generated, 'hex'), mode: 'user_keyfile' };
      } catch {
        // Check fail-closed rule below
      }
    }

    if (!override && !isHostedOrBuildEnvironment()) {
      throw new LocalSecretsBootstrapError(
        'Missing LORPH_MASTER_KEY in local runtime environment; refusing to use an ephemeral fallback key.',
        'LOCAL_MASTER_KEY_MISSING'
      );
    }

    return { key: EPHEMERAL_FALLBACK_KEY, mode: 'ephemeral' };
  }

  public registerSensitiveValue(secret: string): void {
    const clean = String(secret || '').trim();
    if (clean.length >= 6) {
      this.runtimeSecrets.add(clean);
    }
  }

  public unregisterSensitiveValue(secret: string): void {
    this.runtimeSecrets.delete(String(secret || '').trim());
  }

  public encrypt(plaintext: string): EncryptedSecretPayload {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.masterKey, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return {
      v: 1,
      iv: iv.toString('base64'),
      tag: authTag.toString('base64'),
      ct: encrypted.toString('base64'),
    };
  }

  public decrypt(payload: EncryptedSecretPayload): string {
    return this.decryptWithKey(payload, this.masterKey);
  }

  private decryptWithKey(payload: EncryptedSecretPayload, key: Buffer): string {
    if (!payload || payload.v !== 1 || !payload.iv || !payload.tag || !payload.ct) {
      throw new Error('Invalid encrypted secret payload');
    }
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(payload.iv, 'base64')
    );
    decipher.setAuthTag(Buffer.from(payload.tag, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(payload.ct, 'base64')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }

  private readLegacyUserKeyfile(): Buffer | null {
    try {
      const home = os.homedir();
      if (!home) return null;
      const keyPath = path.join(home, '.config', 'lorph', 'master.key');
      if (!fs.existsSync(keyPath)) return null;
      const hex = fs.readFileSync(keyPath, 'utf8').trim();
      if (/^[a-fA-F0-9]{64}$/.test(hex)) {
        return Buffer.from(hex, 'hex');
      }
    } catch {}
    return null;
  }

  public saveSecret(namespace: string, keyName: string, plaintext: string, persistInDb = true): void {
    const clean = String(plaintext || '').trim();
    if (!clean) {
      this.deleteSecret(namespace, keyName);
      return;
    }
    this.registerSensitiveValue(clean);
    if (!persistInDb || this.persistenceMode === 'ephemeral') {
      // Ephemeral preview mode: keep only encrypted payload tied to session if DB table is needed or avoid stale ciphertext across restarts
      const enc = this.encrypt(clean);
      storageDb.upsertEncryptedSecret(`${namespace}:${keyName}`, JSON.stringify(enc), this.persistenceMode);
      return;
    }
    const enc = this.encrypt(clean);
    storageDb.upsertEncryptedSecret(`${namespace}:${keyName}`, JSON.stringify(enc), this.persistenceMode);
  }

  public getSecret(namespace: string, keyName: string): string | null {
    const row = storageDb.getEncryptedSecret(`${namespace}:${keyName}`);
    if (!row) return null;
    try {
      const parsed = JSON.parse(row.encryptedBlob) as EncryptedSecretPayload;
      try {
        const value = this.decrypt(parsed);
        this.registerSensitiveValue(value);
        return value;
      } catch {
        // Backwards compatibility: if secret was encrypted under legacy ~/.config/lorph/master.key
        const legacyKey = this.readLegacyUserKeyfile();
        if (legacyKey) {
          const legacyVal = this.decryptWithKey(parsed, legacyKey);
          this.registerSensitiveValue(legacyVal);
          return legacyVal;
        }
        return null;
      }
    } catch {
      return null;
    }
  }

  public deleteSecret(namespace: string, keyName: string): void {
    storageDb.deleteEncryptedSecret(`${namespace}:${keyName}`);
  }

  public redactSecrets(input: string, extraSecrets: string[] = []): string {
    let out = String(input || '');
    if (!out) return '';

    const candidates = new Set<string>(this.runtimeSecrets);
    for (const s of extraSecrets) {
      const clean = String(s || '').trim();
      if (clean.length >= 6) candidates.add(clean);
    }
    for (const envKey of Object.keys(process.env)) {
      if (/(?:KEY|TOKEN|SECRET|PASSWORD|PASS|AUTH)$/i.test(envKey)) {
        const v = String(process.env[envKey] || '').trim();
        if (v.length >= 8) candidates.add(v);
      }
    }

    for (const secret of candidates) {
      if (out.includes(secret)) {
        out = out.split(secret).join('[REDACTED]');
      }
    }

    out = out
      .replace(/Bearer\s+[A-Za-z0-9\-._~+/=]{8,}/gi, 'Bearer [REDACTED]')
      .replace(/(?:sk-[A-Za-z0-9_-]{16,}|sk-ant-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|ghp_[A-Za-z0-9]{20,}|xai-[A-Za-z0-9_-]{16,})/g, '[REDACTED_TOKEN]');

    return out;
  }
}

export const secretVault = new SecretVault();
