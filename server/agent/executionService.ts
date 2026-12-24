import { execFileSync } from 'node:child_process';
import type { ExecutionBackend, ExecutionCapabilities, ExecutionRequest, ExecutionResult } from './executionBackend';
import { LocalExecutionBackend } from './localExecutionBackend';

export class ExecutionService {
  private backend: ExecutionBackend;
  private cachedCapabilities: { value: ExecutionCapabilities; checkedAt: number } | null = null;

  constructor(backend?: ExecutionBackend) {
    this.backend = backend || new LocalExecutionBackend();
  }

  public setBackend(backend: ExecutionBackend): void {
    this.backend = backend;
    this.cachedCapabilities = null;
  }

  public getCapabilitiesSync(): ExecutionCapabilities | null {
    if (this.cachedCapabilities && Date.now() - this.cachedCapabilities.checkedAt < 15_000) {
      return this.cachedCapabilities.value;
    }
    return null;
  }

  public async getCapabilities(forceRefresh = false): Promise<ExecutionCapabilities> {
    if (!forceRefresh && this.cachedCapabilities && Date.now() - this.cachedCapabilities.checkedAt < 10_000) {
      return this.cachedCapabilities.value;
    }
    const caps = await this.backend.probeCapabilities();
    this.cachedCapabilities = { value: caps, checkedAt: Date.now() };
    return caps;
  }

  public async execute(req: ExecutionRequest): Promise<ExecutionResult> {
    return this.backend.executeCommand(req);
  }
}

export const executionService = new ExecutionService();

let cachedSyncProbe: { reason: string | null; checkedAt: number } | null = null;

export function isUnsandboxedRuntimeSync(): boolean {
  const backendCaps = executionService.getCapabilitiesSync();
  if (backendCaps) {
    return backendCaps.sandboxMode !== 'bwrap' && (backendCaps.isRoot || !backendCaps.bwrapAvailable);
  }
  if (process.platform !== 'linux') return true;
  const uid = typeof process.geteuid === 'function' ? process.geteuid() : process.getuid ? process.getuid() : -1;
  if (uid === 0) return true;
  try {
    execFileSync('bwrap', ['--version'], { timeout: 2000, stdio: 'ignore' });
    return false;
  } catch {
    return true;
  }
}

export function getSandboxMutationBlockReasonSync(): string | null {
  if (process.env.LORPH_DISABLE_ROOT_SUPERVISED === '1') {
    const backendCaps = executionService.getCapabilitiesSync();
    if (backendCaps && (backendCaps.isRoot || !backendCaps.bwrapAvailable)) {
      return 'LORPH_DISABLE_ROOT_SUPERVISED=1 is set; mutations and command execution require non-root Linux + bubblewrap (bwrap).';
    }
  }

  if (cachedSyncProbe && Date.now() - cachedSyncProbe.checkedAt < 15_000) {
    return cachedSyncProbe.reason;
  }

  let reason: string | null = null;
  if (process.platform !== 'linux') {
    reason = `Supervised local execution requires a Linux host (current platform: ${process.platform}).`;
  } else {
    const uid = typeof process.geteuid === 'function' ? process.geteuid() : process.getuid ? process.getuid() : -1;
    if (uid === 0 && process.env.LORPH_DISABLE_ROOT_SUPERVISED === '1') {
      reason = 'Server running as root (uid=0) with LORPH_DISABLE_ROOT_SUPERVISED=1; non-root Linux + bwrap is required.';
    }
  }

  cachedSyncProbe = { reason, checkedAt: Date.now() };
  return reason;
}

export function assertSandboxMutationAllowedSync(actionLabel: string): void {
  const reason = getSandboxMutationBlockReasonSync();
  if (reason) {
    throw new Error(`SANDBOX_BLOCKED: Operation "${actionLabel}" is hard-blocked. ${reason}`);
  }
}
