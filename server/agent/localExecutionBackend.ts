import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { secretVault } from '../security/secretVault';
import { isSensitivePath } from './filesystemService';
import type {
  ExecutionBackend,
  ExecutionCapabilities,
  ExecutionRequest,
  ExecutionResult,
} from './executionBackend';

const execFileAsync = promisify(execFile);

const MAX_COMBINED_OUTPUT_BYTES = 128 * 1024; // 128 KB returned to LLM context
const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_TIMEOUT_MS = 120_000;

const SAFE_READONLY_SYSTEM_PATHS = [
  '/usr',
  '/lib',
  '/lib64',
  '/lib32',
  '/bin',
  '/sbin',
  '/etc/ssl',
  '/etc/ca-certificates',
  '/etc/alternatives',
  '/etc/ld.so.cache',
  '/etc/ld.so.conf',
  '/etc/ld.so.conf.d',
  '/etc/nsswitch.conf',
  '/etc/passwd',
  '/etc/group',
  '/etc/resolv.conf',
  '/etc/hosts',
];

const SENSITIVE_COMMAND_ENV_KEY_RE =
  /(?:api[_-]?key|token|secret|password|passwd|credential|private[_-]?key|lorph_master_key|lorph_session)/i;

function resolveCanonicalInsideRoot(workspaceRoot: string, targetCwd?: string): string {
  const rootReal = fs.realpathSync(workspaceRoot);
  if (!targetCwd || !targetCwd.trim()) {
    return rootReal;
  }
  if (targetCwd.includes('\0')) {
    throw new Error('Null byte in working directory');
  }
  const candidate = path.isAbsolute(targetCwd) ? targetCwd : path.resolve(rootReal, targetCwd);
  const candidateReal = fs.realpathSync(candidate);
  if (candidateReal !== rootReal && !candidateReal.startsWith(rootReal + path.sep)) {
    throw new Error(`Working directory "${targetCwd}" escapes authorized workspace root`);
  }
  if (!fs.statSync(candidateReal).isDirectory()) {
    throw new Error(`Working directory "${targetCwd}" is not a directory`);
  }
  return candidateReal;
}

function writeSpilloverArtifact(stdout: string, stderr: string, command: string): string | undefined {
  try {
    const dir = path.join(os.tmpdir(), 'lorph-exec-artifacts');
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const file = path.join(dir, `exec-${Date.now()}-${randomUUID().slice(0, 8)}.log`);
    const payload = [
      `# LORPH Execution Artifact`,
      `# Command: ${secretVault.redactSecrets(command)}`,
      `# Timestamp: ${new Date().toISOString()}`,
      '',
      '--- STDOUT ---',
      stdout,
      '',
      '--- STDERR ---',
      stderr,
    ].join('\n');
    fs.writeFileSync(file, payload, { mode: 0o600, encoding: 'utf8' });
    return file;
  } catch {
    return undefined;
  }
}

export class LocalExecutionBackend implements ExecutionBackend {
  private cachedBwrapProbe: {
    available: boolean;
    version?: string;
    pkexecAvailable: boolean;
    sudoAvailable: boolean;
    checkedAt: number;
  } | null = null;

  public async probeCapabilities(): Promise<ExecutionCapabilities> {
    const platform = process.platform;
    const uid = typeof process.getuid === 'function' ? process.getuid() : null;
    const euid = typeof process.geteuid === 'function' ? process.geteuid() : uid;
    const isRoot = euid === 0 || uid === 0;

    let bwrapAvailable = false;
    let bwrapVersion: string | undefined;
    let pkexecAvailable = false;
    let sudoAvailable = false;

    if (
      this.cachedBwrapProbe &&
      Date.now() - this.cachedBwrapProbe.checkedAt < 15_000
    ) {
      bwrapAvailable = this.cachedBwrapProbe.available;
      bwrapVersion = this.cachedBwrapProbe.version;
      pkexecAvailable = this.cachedBwrapProbe.pkexecAvailable;
      sudoAvailable = this.cachedBwrapProbe.sudoAvailable;
    } else if (platform === 'linux') {
      try {
        const { stdout } = await execFileAsync('bwrap', ['--version'], { timeout: 2500 });
        bwrapAvailable = true;
        bwrapVersion = String(stdout || '').trim() || 'bwrap';
      } catch {
        bwrapAvailable = false;
      }
      try {
        await execFileAsync('which', ['pkexec'], { timeout: 1500 });
        pkexecAvailable = true;
      } catch {
        pkexecAvailable = fs.existsSync('/usr/bin/pkexec');
      }
      try {
        await execFileAsync('which', ['sudo'], { timeout: 1500 });
        sudoAvailable = true;
      } catch {
        sudoAvailable = fs.existsSync('/usr/bin/sudo');
      }
      this.cachedBwrapProbe = {
        available: bwrapAvailable,
        version: bwrapVersion,
        pkexecAvailable,
        sudoAvailable,
        checkedAt: Date.now(),
      };
    }

    let executionAvailable = false;
    let sandboxMode: ExecutionCapabilities['sandboxMode'] = 'unavailable';
    let reason: string | undefined;
    const setprivAvailable = platform === 'linux' && fs.existsSync('/usr/bin/setpriv');

    if (platform !== 'linux') {
      reason = `Sandboxed local execution requires Linux (detected platform: ${platform}).`;
    } else if (process.env.LORPH_DISABLE_ROOT_SUPERVISED === '1' && (isRoot || !bwrapAvailable)) {
      reason = isRoot
        ? 'Command execution disabled: backend is running as uid=0 (root) and LORPH_DISABLE_ROOT_SUPERVISED=1.'
        : 'Command execution disabled: bubblewrap (bwrap) is missing and LORPH_DISABLE_ROOT_SUPERVISED=1.';
    } else if (isRoot && setprivAvailable) {
      executionAvailable = true;
      sandboxMode = 'isolated_worker';
      reason =
        'Isolated low-privilege worker active (setpriv --no-new-privs, uid=65534 nobody): commands drop root privileges and require explicit approval; approved file tools remain restricted to authorized paths with sensitive/system paths hard-blocked.';
    } else if (isRoot) {
      executionAvailable = true;
      sandboxMode = 'root_supervised';
      reason =
        'Supervised root mode active (no bwrap/setpriv): writes, deletes, and commands require strict explicit approval; sensitive files, system paths, and destructive commands remain hard-blocked.';
    } else if (!bwrapAvailable) {
      executionAvailable = true;
      sandboxMode = 'supervised_no_bwrap';
      reason =
        'Supervised mode active (bubblewrap missing): writes, deletes, and commands require strict explicit approval; sensitive files, system paths, and destructive commands remain hard-blocked.';
    } else {
      executionAvailable = true;
      sandboxMode = 'bwrap';
      reason = `bubblewrap active (${bwrapVersion || 'ready'}, uid=${euid ?? '?'})`;
    }

    return {
      backendName:
        sandboxMode === 'bwrap'
          ? 'local_bwrap'
          : sandboxMode === 'isolated_worker'
          ? 'local_isolated_worker'
          : 'local_supervised',
      platform,
      uid,
      euid,
      isRoot,
      bwrapAvailable,
      ...(bwrapVersion ? { bwrapVersion } : {}),
      pkexecAvailable,
      sudoAvailable,
      executionAvailable,
      sandboxMode,
      reason: reason || 'Ready',
    };
  }

  public async executeCommand(req: ExecutionRequest): Promise<ExecutionResult> {
    const startedAt = Date.now();
    const caps = await this.probeCapabilities();

    if (req.elevated) {
      if (caps.platform !== 'linux' || caps.isRoot) {
        return {
          ok: false,
          code: caps.isRoot ? 'EXECUTION_UNAVAILABLE_ROOT' : 'ELEVATED_UNSUPPORTED_OS',
          command: req.command,
          cwd: req.cwd || req.workspaceRoot || os.homedir(),
          exitCode: null,
          stdout: '',
          stderr: '',
          truncated: false,
          durationMs: Date.now() - startedAt,
          timedOut: false,
          cancelled: false,
          elevated: true,
          error: caps.isRoot
            ? 'LORPH refuses to run privileged actions when backend itself runs as root.'
            : 'Single-command OS privilege elevation is supported on Linux hosts only.',
        };
      }
      if (!caps.pkexecAvailable) {
        return {
          ok: false,
          code: 'ELEVATED_PKEXEC_MISSING',
          command: req.command,
          cwd: req.cwd || req.workspaceRoot || os.homedir(),
          exitCode: null,
          stdout: '',
          stderr: '',
          truncated: false,
          durationMs: Date.now() - startedAt,
          timedOut: false,
          cancelled: false,
          elevated: true,
          error:
            'pkexec is not installed on this Linux host. Install policykit-1/pkexec or run the approved command manually in a terminal with sudo.',
        };
      }
      const hasGuiPolkit = Boolean(process.env.DISPLAY || process.env.WAYLAND_DISPLAY || process.env.DBUS_SESSION_BUS_ADDRESS);
      if (!hasGuiPolkit) {
        return {
          ok: false,
          code: 'ELEVATED_NO_INTERACTIVE_AGENT',
          command: req.command,
          cwd: req.cwd || req.workspaceRoot || os.homedir(),
          exitCode: null,
          stdout: '',
          stderr: '',
          truncated: false,
          durationMs: Date.now() - startedAt,
          timedOut: false,
          cancelled: false,
          elevated: true,
          error:
            'No interactive desktop authentication agent (DISPLAY/WAYLAND/DBUS) detected for pkexec password prompt. Run the approved command directly in your Kali terminal with sudo.',
        };
      }
      return this.spawnProcess(
        'pkexec',
        ['/bin/sh', '-lc', String(req.command || '').trim()],
        req.cwd && fs.existsSync(req.cwd) ? req.cwd : os.homedir(),
        {
          PATH: process.env.PATH || '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
          LANG: process.env.LANG || 'C.UTF-8',
          ...(process.env.DISPLAY ? { DISPLAY: process.env.DISPLAY } : {}),
          ...(process.env.WAYLAND_DISPLAY ? { WAYLAND_DISPLAY: process.env.WAYLAND_DISPLAY } : {}),
          ...(process.env.XAUTHORITY ? { XAUTHORITY: process.env.XAUTHORITY } : {}),
          ...(process.env.DBUS_SESSION_BUS_ADDRESS
            ? { DBUS_SESSION_BUS_ADDRESS: process.env.DBUS_SESSION_BUS_ADDRESS }
            : {}),
        },
        Math.min(MAX_TIMEOUT_MS, Math.max(5000, Math.round(req.timeoutMs || 60_000))),
        req,
        startedAt,
        true
      );
    }

    if (!caps.executionAvailable) {
      const code = caps.isRoot
        ? 'EXECUTION_UNAVAILABLE_ROOT'
        : !caps.bwrapAvailable
        ? 'EXECUTION_UNAVAILABLE_NO_BWRAP'
        : 'EXECUTION_UNAVAILABLE';
      return {
        ok: false,
        code,
        command: req.command,
        cwd: req.workspaceRoot || req.cwd || '',
        exitCode: null,
        stdout: '',
        stderr: '',
        truncated: false,
        durationMs: Date.now() - startedAt,
        timedOut: false,
        cancelled: false,
        error: caps.reason || 'Sandboxed execution is unavailable',
      };
    }

    let rootReal = '';
    let resolvedCwd = '';
    try {
      const baseRoot =
        req.workspaceRoot && fs.existsSync(req.workspaceRoot)
          ? req.workspaceRoot
          : req.cwd && fs.existsSync(req.cwd)
          ? path.resolve(req.cwd)
          : os.tmpdir();

      if (!baseRoot || !fs.existsSync(baseRoot)) {
        throw new Error('Authorized execution directory does not exist');
      }
      const statRoot = fs.statSync(baseRoot);
      rootReal = fs.realpathSync(statRoot.isFile() ? path.dirname(baseRoot) : baseRoot);

      const hasExtraBind = [
        ...(req.extraBindPaths || []),
        ...(req.extraRoBindPaths || []),
      ].some((p) => {
        try {
          const cand = path.resolve(req.cwd || rootReal);
          const bindReal = fs.realpathSync(p);
          return cand === bindReal || cand.startsWith(bindReal + path.sep);
        } catch {
          return false;
        }
      });

      if (hasExtraBind && req.cwd && fs.existsSync(req.cwd)) {
        resolvedCwd = fs.realpathSync(req.cwd);
      } else {
        resolvedCwd = resolveCanonicalInsideRoot(rootReal, req.cwd);
      }
    } catch (err: any) {
      return {
        ok: false,
        code: 'INVALID_WORKSPACE_CWD',
        command: req.command,
        cwd: req.cwd || req.workspaceRoot,
        exitCode: null,
        stdout: '',
        stderr: '',
        truncated: false,
        durationMs: Date.now() - startedAt,
        timedOut: false,
        cancelled: false,
        error: err?.message || 'Invalid execution workspace or working directory',
      };
    }

    const commandText = String(req.command || '').trim();
    if (!commandText || commandText.includes('\0')) {
      return {
        ok: false,
        code: 'INVALID_COMMAND',
        command: commandText,
        cwd: resolvedCwd,
        exitCode: null,
        stdout: '',
        stderr: '',
        truncated: false,
        durationMs: Date.now() - startedAt,
        timedOut: false,
        cancelled: false,
        error: 'Command must be a non-empty string without null bytes',
      };
    }

    // Defense-in-depth for supervised execution without bwrap
    if (caps.sandboxMode !== 'bwrap') {
      const blockedPatterns: RegExp[] = [
        /\brm\s+-[a-zA-Z]*[rf][a-zA-Z]*\s+\/(?:\s|$|\*)/i,
        /\bmkfs(?:\.[a-z0-9]+)?\b/i,
        /\bdd\s+if=.*?\bof=\/dev\//i,
        /:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/,
        /\b(?:shutdown|reboot|poweroff|halt|init\s+0)\b/i,
        /\bcurl\b[^|]*\|\s*(?:sh|bash|zsh)\b|\bwget\b[^|]*\|\s*(?:sh|bash|zsh)\b/i,
        />\s*\/etc\/(?:passwd|shadow|sudoers|hosts)/i,
        /(?:^|[\s/'"`])(?:master\.key|lorph\.db(?:-wal|-shm|-journal)?|\/etc\/shadow|\/etc\/gshadow|\/etc\/sudoers|\.ssh\/|\.env(?:\.(?!example\b|sample\b|template\b)[A-Za-z0-9_.-]+)?)(?:\s|$|['"`/])/i,
      ];
      if (blockedPatterns.some((re) => re.test(commandText))) {
        return {
          ok: false,
          code: 'POLICY_BLOCKED',
          command: commandText,
          cwd: resolvedCwd,
          exitCode: null,
          stdout: '',
          stderr: '',
          truncated: false,
          durationMs: Date.now() - startedAt,
          timedOut: false,
          cancelled: false,
          error: 'POLICY_BLOCKED: Destructive or sensitive-credential command blocked by supervised runtime guard.',
        };
      }
    }

    const timeoutMs = Math.min(
      MAX_TIMEOUT_MS,
      Math.max(1000, Math.round(req.timeoutMs || DEFAULT_TIMEOUT_MS))
    );

    // Strip all host/app secrets from child environment
    const cleanEnv: Record<string, string> = {
      PATH: process.env.PATH || '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
      LANG: process.env.LANG || 'C.UTF-8',
      LC_ALL: process.env.LC_ALL || 'C.UTF-8',
      HOME: '/tmp',
      TMPDIR: '/tmp',
      TERM: 'xterm-256color',
      CI: 'true',
      NODE_ENV: 'development',
    };
    if (req.envOverrides && typeof req.envOverrides === 'object') {
      for (const [k, v] of Object.entries(req.envOverrides)) {
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) continue;
        if (SENSITIVE_COMMAND_ENV_KEY_RE.test(k)) continue;
        cleanEnv[k] = String(v ?? '');
      }
    }

    if (caps.sandboxMode === 'isolated_worker' && fs.existsSync('/usr/bin/setpriv')) {
      const workerHome = path.join(os.tmpdir(), 'lorph-worker-home');
      const workerNpmCache = path.join(workerHome, '.npm');
      const workerXdgCache = path.join(workerHome, '.cache');
      const workerPipCache = path.join(workerXdgCache, 'pip');
      try {
        for (const d of [workerHome, workerNpmCache, workerXdgCache, workerPipCache]) {
          fs.mkdirSync(d, { recursive: true, mode: 0o700 });
          try {
            fs.chownSync(d, 65534, 65534);
          } catch {}
        }
        cleanEnv.HOME = workerHome;
        cleanEnv.TMPDIR = os.tmpdir();
        cleanEnv.npm_config_cache = workerNpmCache;
        cleanEnv.XDG_CACHE_HOME = workerXdgCache;
        cleanEnv.PIP_CACHE_DIR = workerPipCache;
      } catch {}
      return this.spawnProcess(
        '/usr/bin/setpriv',
        ['--no-new-privs', '--reuid=65534', '--regid=65534', '--clear-groups', '--', '/bin/sh', '-lc', commandText],
        resolvedCwd,
        cleanEnv,
        timeoutMs,
        req,
        startedAt,
        false
      );
    }

    if (caps.sandboxMode !== 'bwrap') {
      return this.spawnProcess('/bin/sh', ['-lc', commandText], resolvedCwd, cleanEnv, timeoutMs, req, startedAt, false);
    }

    // Build strict bubblewrap argument vector (spawn with shell: false)
    const bwrapArgs: string[] = [
      '--unshare-pid',
      '--die-with-parent',
      '--new-session',
    ];
    if (!req.allowNetwork) {
      bwrapArgs.push('--unshare-net');
    }
    for (const sysPath of SAFE_READONLY_SYSTEM_PATHS) {
      if (fs.existsSync(sysPath)) {
        bwrapArgs.push('--ro-bind', sysPath, sysPath);
      }
    }
    bwrapArgs.push('--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp');
    bwrapArgs.push(req.readOnly ? '--ro-bind' : '--bind', rootReal, rootReal);

    const isUnsafeExtraMount = (p: string) =>
      isSensitivePath(p) ||
      /(?:^|\/)(?:\.ssh|\.gnupg|\.docker|\.kube|lorph\.db|master\.key|\/etc\/shadow|\/etc\/gshadow|\/etc\/sudoers)/i.test(
        p
      );

    for (const roPath of req.extraRoBindPaths || []) {
      try {
        const real = fs.realpathSync(roPath);
        if (real !== rootReal && !isUnsafeExtraMount(real) && fs.existsSync(real)) {
          bwrapArgs.push('--ro-bind', real, real);
        }
      } catch {}
    }

    for (const rwPath of req.extraBindPaths || []) {
      try {
        const real = fs.realpathSync(rwPath);
        if (real !== rootReal && !isUnsafeExtraMount(real) && fs.existsSync(real)) {
          bwrapArgs.push('--bind', real, real);
        }
      } catch {}
    }

    bwrapArgs.push('--chdir', resolvedCwd);
    bwrapArgs.push('--', '/bin/sh', '-lc', commandText);

    return this.spawnProcess('bwrap', bwrapArgs, resolvedCwd, cleanEnv, timeoutMs, req, startedAt, false);
  }

  private spawnProcess(
    bin: string,
    args: string[],
    resolvedCwd: string,
    env: Record<string, string>,
    timeoutMs: number,
    req: ExecutionRequest,
    startedAt: number,
    elevated: boolean
  ): Promise<ExecutionResult> {
    const commandText = String(req.command || '').trim();
    return new Promise<ExecutionResult>((resolve) => {
      let stdoutRaw = '';
      let stderrRaw = '';
      let timedOut = false;
      let cancelled = false;
      let settled = false;

      const child = spawn(bin, args, {
        cwd: resolvedCwd,
        env,
        detached: true,
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      const killProcessGroup = () => {
        if (!child.pid) return;
        try {
          process.kill(-child.pid, 'SIGTERM');
        } catch {}
        setTimeout(() => {
          try {
            if (child.pid) process.kill(-child.pid, 'SIGKILL');
          } catch {}
        }, 500).unref();
      };

      const timeoutTimer = setTimeout(() => {
        timedOut = true;
        killProcessGroup();
      }, timeoutMs);

      const onAbort = () => {
        cancelled = true;
        killProcessGroup();
      };
      if (req.signal) {
        if (req.signal.aborted) {
          onAbort();
        } else {
          req.signal.addEventListener('abort', onAbort, { once: true });
        }
      }

      child.stdout?.on('data', (chunk: Buffer) => {
        const text = secretVault.redactSecrets(chunk.toString('utf8'));
        stdoutRaw += text;
        req.onStdoutChunk?.(text);
      });

      child.stderr?.on('data', (chunk: Buffer) => {
        const text = secretVault.redactSecrets(chunk.toString('utf8'));
        stderrRaw += text;
        req.onStderrChunk?.(text);
      });

      const finalize = (exitCode: number | null, errMsg?: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutTimer);
        if (req.signal) req.signal.removeEventListener('abort', onAbort);

        const combinedBytes = Buffer.byteLength(stdoutRaw + stderrRaw, 'utf8');
        const truncated = combinedBytes > MAX_COMBINED_OUTPUT_BYTES;
        let artifactPath: string | undefined;
        let finalStdout = stdoutRaw;
        let finalStderr = stderrRaw;

        if (truncated) {
          artifactPath = writeSpilloverArtifact(stdoutRaw, stderrRaw, commandText);
          const halfCap = Math.floor(MAX_COMBINED_OUTPUT_BYTES / 2);
          if (Buffer.byteLength(finalStdout, 'utf8') > halfCap) {
            finalStdout =
              finalStdout.slice(0, halfCap) +
              `\n... [TRUNCATED stdout — full log saved at ${artifactPath || 'temp artifact'}]`;
          }
          if (Buffer.byteLength(finalStderr, 'utf8') > halfCap) {
            finalStderr =
              finalStderr.slice(0, halfCap) +
              `\n... [TRUNCATED stderr — full log saved at ${artifactPath || 'temp artifact'}]`;
          }
        }

        const ok = !timedOut && !cancelled && !errMsg && exitCode === 0;
        resolve({
          ok,
          command: commandText,
          cwd: resolvedCwd,
          exitCode,
          stdout: finalStdout,
          stderr: finalStderr,
          truncated,
          durationMs: Date.now() - startedAt,
          timedOut,
          cancelled,
          ...(elevated ? { elevated: true } : {}),
          ...(artifactPath ? { artifactPath } : {}),
          ...(errMsg
            ? { error: secretVault.redactSecrets(errMsg) }
            : timedOut
            ? { error: `Command timed out after ${timeoutMs}ms` }
            : cancelled
            ? { error: 'Command cancelled' }
            : undefined),
        });
      };

      child.on('error', (err) => {
        finalize(null, err.message);
      });
      child.on('close', (code) => {
        finalize(code);
      });
    });
  }
}
