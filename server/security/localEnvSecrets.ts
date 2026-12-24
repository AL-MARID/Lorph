import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

export const MIN_SECRET_LENGTH = 16;

export class LocalSecretsBootstrapError extends Error {
  public readonly code: string;
  constructor(message: string, code = 'LOCAL_SECRETS_INIT_FAILED') {
    super(message);
    this.name = 'LocalSecretsBootstrapError';
    this.code = code;
  }
}

export interface EnsureLocalSecretsOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  argv?: string[];
  /** Allows isolated test suites to exercise local bootstrap without modifying the project repo */
  allowInTestOrHosted?: boolean;
}

export interface EnsureLocalSecretsResult {
  status: 'skipped_non_local' | 'existing' | 'created' | 'updated';
  envPath: string;
  createdKeys: Array<'LORPH_MASTER_KEY' | 'LORPH_SESSION_SECRET'>;
  preservedKeys: Array<'LORPH_MASTER_KEY' | 'LORPH_SESSION_SECRET'>;
}

export function isHostedOrBuildEnvironment(
  env: NodeJS.ProcessEnv = process.env,
  argv: string[] = process.argv
): boolean {
  if (
    env.APPLET_ID ||
    env.APPLET_DIR ||
    env.K_SERVICE ||
    env.K_REVISION ||
    env.K_CONFIGURATION ||
    env.GOOGLE_RUNTIME ||
    env.CLOUD_RUN_TIMEOUT_SECONDS ||
    env.CONTROL_PLANE_API_DIR
  ) {
    return true;
  }

  if (env.VITEST === 'true' || env.NODE_ENV === 'test' || env.LORPH_DISABLE_AUTO_ENV_SECRETS === '1') {
    return true;
  }

  const joinedArgs = argv.join(' ').toLowerCase();
  if (
    /\bvite(?:\.m?js)?\b/.test(joinedArgs) &&
    /\bbuild\b/.test(joinedArgs)
  ) {
    return true;
  }
  if (/\btsc\b/.test(joinedArgs) || /\bvitest\b/.test(joinedArgs)) {
    return true;
  }

  return false;
}

function isPlaceholderOrInvalidSecret(val: unknown): boolean {
  if (typeof val !== 'string') return true;
  const trimmed = val.trim();
  if (trimmed.length < MIN_SECRET_LENGTH) return true;
  if (/^<.*>$/.test(trimmed)) return true;
  if (/^MY_[A-Z0-9_]+$/i.test(trimmed)) return true;
  if (/^(?:replace_me|changeme|placeholder|example|dummy|test_only)$/i.test(trimmed)) return true;
  return false;
}

function generateSecureHexSecret(): string {
  return crypto.randomBytes(32).toString('hex');
}

function upsertEnvKeyLine(
  existingContent: string,
  key: 'LORPH_MASTER_KEY' | 'LORPH_SESSION_SECRET',
  value: string
): string {
  const lineRegex = new RegExp(`^([ \\t]*(?:export[ \\t]+)?${key}[ \\t]*=).*$`, 'm');
  const formatted = `${key}="${value}"`;
  if (lineRegex.test(existingContent)) {
    return existingContent.replace(lineRegex, formatted);
  }
  if (!existingContent) {
    return `${formatted}\n`;
  }
  const needsLeadingNewline = !existingContent.endsWith('\n') && !existingContent.endsWith('\r\n');
  return `${existingContent}${needsLeadingNewline ? '\n' : ''}${formatted}\n`;
}

function writeFileAtomically0600(targetPath: string, content: string): void {
  const dir = path.dirname(targetPath);
  const tmpName = `.env.tmp.${process.pid}.${crypto.randomBytes(6).toString('hex')}`;
  const tmpPath = path.join(dir, tmpName);
  let fd: number | null = null;

  try {
    fd = fs.openSync(tmpPath, 'wx', 0o600);
    fs.writeFileSync(fd, content, 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;

    fs.chmodSync(tmpPath, 0o600);
    fs.renameSync(tmpPath, targetPath);
    fs.chmodSync(targetPath, 0o600);
  } catch (err: any) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {}
    }
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {}
    const reason = err?.code ? `${err.code}: ${err.message}` : err?.message || 'Unknown filesystem error';
    throw new LocalSecretsBootstrapError(
      `Failed to securely persist local runtime secrets to "${targetPath}" (${reason}). ` +
        `Check directory write permissions or define LORPH_MASTER_KEY and LORPH_SESSION_SECRET in your environment.`
    );
  }
}

export function loadLocalDotenvFiles(
  cwd: string = process.cwd(),
  env: NodeJS.ProcessEnv = process.env
): void {
  const envLocalPath = path.join(cwd, '.env.local');
  const envPath = path.join(cwd, '.env');

  if (fs.existsSync(envLocalPath)) {
    dotenv.config({ path: envLocalPath, processEnv: env as Record<string, string>, quiet: true });
  }
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, processEnv: env as Record<string, string>, quiet: true });
  }
}

export function ensureLocalRuntimeSecrets(
  options: EnsureLocalSecretsOptions = {}
): EnsureLocalSecretsResult {
  const cwd = path.resolve(options.cwd || process.cwd());
  const env = options.env || process.env;
  const argv = options.argv || process.argv;
  const envPath = path.join(cwd, '.env');

  if (!options.allowInTestOrHosted && isHostedOrBuildEnvironment(env, argv)) {
    return {
      status: 'skipped_non_local',
      envPath,
      createdKeys: [],
      preservedKeys: [],
    };
  }

  let existingRaw = '';
  let parsedFileEnv: Record<string, string> = {};
  const fileExists = fs.existsSync(envPath);

  if (fileExists) {
    try {
      existingRaw = fs.readFileSync(envPath, 'utf8');
      parsedFileEnv = dotenv.parse(existingRaw);
    } catch (err: any) {
      env.LORPH_SECRETS_BOOTSTRAP_FAILED = '1';
      throw new LocalSecretsBootstrapError(
        `Failed to read existing ".env" file at "${envPath}" (${err?.code || err?.message || 'Read error'}).`
      );
    }
  }

  const currentMaster = !isPlaceholderOrInvalidSecret(env.LORPH_MASTER_KEY)
    ? env.LORPH_MASTER_KEY!.trim()
    : !isPlaceholderOrInvalidSecret(parsedFileEnv.LORPH_MASTER_KEY)
    ? parsedFileEnv.LORPH_MASTER_KEY.trim()
    : '';

  const currentSession = !isPlaceholderOrInvalidSecret(env.LORPH_SESSION_SECRET)
    ? env.LORPH_SESSION_SECRET!.trim()
    : !isPlaceholderOrInvalidSecret(parsedFileEnv.LORPH_SESSION_SECRET)
    ? parsedFileEnv.LORPH_SESSION_SECRET.trim()
    : '';

  const preservedKeys: Array<'LORPH_MASTER_KEY' | 'LORPH_SESSION_SECRET'> = [];
  if (currentMaster) preservedKeys.push('LORPH_MASTER_KEY');
  if (currentSession) preservedKeys.push('LORPH_SESSION_SECRET');

  if (currentMaster && currentSession) {
    if (!env.LORPH_MASTER_KEY) env.LORPH_MASTER_KEY = currentMaster;
    if (!env.LORPH_SESSION_SECRET) env.LORPH_SESSION_SECRET = currentSession;
    delete env.LORPH_SECRETS_BOOTSTRAP_FAILED;
    return {
      status: 'existing',
      envPath,
      createdKeys: [],
      preservedKeys,
    };
  }

  const createdKeys: Array<'LORPH_MASTER_KEY' | 'LORPH_SESSION_SECRET'> = [];
  const nextMaster = currentMaster || generateSecureHexSecret();
  const nextSession = currentSession || generateSecureHexSecret();

  let nextContent = existingRaw;
  if (!fileExists) {
    nextContent = [
      '# LORPH AI local runtime configuration (auto-generated on first local launch)',
      '# Keep this file private (chmod 600) and never commit it to version control.',
      'LORPH_AUTH_MODE="local_single_user"',
      'LORPH_BIND_HOST="127.0.0.1"',
      '',
    ].join('\n');
  }

  if (!currentMaster) {
    nextContent = upsertEnvKeyLine(nextContent, 'LORPH_MASTER_KEY', nextMaster);
    createdKeys.push('LORPH_MASTER_KEY');
  }
  if (!currentSession) {
    nextContent = upsertEnvKeyLine(nextContent, 'LORPH_SESSION_SECRET', nextSession);
    createdKeys.push('LORPH_SESSION_SECRET');
  }

  try {
    writeFileAtomically0600(envPath, nextContent);
  } catch (err) {
    env.LORPH_SECRETS_BOOTSTRAP_FAILED = '1';
    throw err;
  }

  env.LORPH_MASTER_KEY = nextMaster;
  env.LORPH_SESSION_SECRET = nextSession;
  if (!env.LORPH_AUTH_MODE) env.LORPH_AUTH_MODE = parsedFileEnv.LORPH_AUTH_MODE || 'local_single_user';
  if (!env.LORPH_BIND_HOST) env.LORPH_BIND_HOST = parsedFileEnv.LORPH_BIND_HOST || '127.0.0.1';
  delete env.LORPH_SECRETS_BOOTSTRAP_FAILED;

  return {
    status: fileExists ? 'updated' : 'created',
    envPath,
    createdKeys,
    preservedKeys,
  };
}
