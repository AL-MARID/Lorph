export interface ExecutionCapabilities {
  backendName: string;
  platform: string;
  uid: number | null;
  euid: number | null;
  isRoot: boolean;
  bwrapAvailable: boolean;
  bwrapVersion?: string;
  pkexecAvailable?: boolean;
  sudoAvailable?: boolean;
  executionAvailable: boolean;
  sandboxMode?: 'bwrap' | 'isolated_worker' | 'root_supervised' | 'supervised_no_bwrap' | 'unavailable';
  reason: string;
}

export interface ExecutionRequest {
  workspaceRoot: string;
  cwd?: string;
  command: string;
  timeoutMs?: number;
  allowNetwork?: boolean;
  readOnly?: boolean;
  elevated?: boolean;
  extraBindPaths?: string[];
  extraRoBindPaths?: string[];
  envOverrides?: Record<string, string>;
  onStdoutChunk?: (chunk: string) => void;
  onStderrChunk?: (chunk: string) => void;
  signal?: AbortSignal;
}

export interface ExecutionResult {
  ok: boolean;
  code?: string;
  command: string;
  cwd: string;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  truncated: boolean;
  durationMs: number;
  timedOut: boolean;
  cancelled: boolean;
  artifactPath?: string;
  elevated?: boolean;
  error?: string;
}

export interface ExecutionBackend {
  probeCapabilities(): Promise<ExecutionCapabilities>;
  executeCommand(req: ExecutionRequest): Promise<ExecutionResult>;
}
