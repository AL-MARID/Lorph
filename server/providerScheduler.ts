export type OperationType =
  | 'user_chat'
  | 'agent'
  | 'deep_research'
  | 'title'
  | 'memory'
  | 'benchmark';

export const OPERATION_PRIORITY: Record<OperationType, number> = {
  user_chat: 100,
  agent: 90,
  deep_research: 80,
  title: 50,
  memory: 25,
  benchmark: 10,
};

export type FailureClass =
  | 'USER_ABORTED'
  | 'MISSING_PROVIDER_KEY'
  | 'PROVIDER_DISABLED'
  | 'AUTH_ERROR'
  | 'QUOTA_EXHAUSTED'
  | 'MODEL_NOT_FOUND'
  | 'CONCURRENCY_LIMITED'
  | 'RATE_LIMITED'
  | 'PROVIDER_UNREACHABLE'
  | 'REQUEST_TIMEOUT'
  | 'STREAM_INTERRUPTED'
  | 'HTTP_5XX'
  | 'EMPTY_OR_INVALID_RESPONSE'
  | 'UNKNOWN_ERROR';

export interface ProviderCapabilityProfile {
  providerId: string;
  maxConcurrency: number;
  minSpacingMs: number;
  supportsStreaming: boolean;
  supportsReasoning: boolean;
  supportsReasoningDetails: boolean;
  rateLimitScope: 'ip_single_flight' | 'ip_burst' | 'gateway_shared' | 'queue_worker' | 'account_key';
  defaultCooldownMs: number;
  recommendedTitleMaxTokens: number;
  recommendedMemoryMaxTokens: number;
  notes?: string;
}

const DEFAULT_CAPABILITY: Omit<ProviderCapabilityProfile, 'providerId'> = {
  maxConcurrency: 3,
  minSpacingMs: 120,
  supportsStreaming: true,
  supportsReasoning: true,
  supportsReasoningDetails: false,
  rateLimitScope: 'account_key',
  defaultCooldownMs: 3500,
  recommendedTitleMaxTokens: 1200,
  recommendedMemoryMaxTokens: 3600,
};

const PROVIDER_CAPABILITIES: Record<string, Partial<ProviderCapabilityProfile>> = {
  pollinations: {
    maxConcurrency: 1,
    minSpacingMs: 3200,
    supportsStreaming: false,
    supportsReasoning: true,
    supportsReasoningDetails: false,
    rateLimitScope: 'ip_single_flight',
    defaultCooldownMs: 12000,
    recommendedTitleMaxTokens: 1200,
    recommendedMemoryMaxTokens: 3600,
    notes: 'Classic API enforces 1 concurrent request per IP and requires stream: false for keyless openai-fast.',
  },
  ovh: {
    maxConcurrency: 1,
    minSpacingMs: 1100,
    supportsStreaming: true,
    supportsReasoning: true,
    supportsReasoningDetails: false,
    rateLimitScope: 'ip_burst',
    defaultCooldownMs: 6500,
    recommendedTitleMaxTokens: 1100,
    recommendedMemoryMaxTokens: 3600,
    notes: 'Strict IP burst limits require single-flight spacing between foreground chat and background title/memory tasks.',
  },
  kilo: {
    maxConcurrency: 3,
    minSpacingMs: 220,
    supportsStreaming: true,
    supportsReasoning: true,
    supportsReasoningDetails: true,
    rateLimitScope: 'gateway_shared',
    defaultCooldownMs: 4000,
    recommendedTitleMaxTokens: 2048,
    recommendedMemoryMaxTokens: 4096,
    notes: 'Emits Vercel SSE with reasoning_details; auto-router may consume encrypted reasoning tokens if max_tokens is small.',
  },
  aihorde: {
    maxConcurrency: 1,
    minSpacingMs: 1200,
    supportsStreaming: false,
    supportsReasoning: true,
    supportsReasoningDetails: false,
    rateLimitScope: 'queue_worker',
    defaultCooldownMs: 6000,
    recommendedTitleMaxTokens: 600,
    recommendedMemoryMaxTokens: 2048,
    notes: 'Requires stream: false and max_tokens >= 16.',
  },
  llm7: {
    maxConcurrency: 3,
    minSpacingMs: 180,
    supportsStreaming: true,
    supportsReasoning: true,
    supportsReasoningDetails: false,
    rateLimitScope: 'ip_burst',
    defaultCooldownMs: 3500,
    recommendedTitleMaxTokens: 1100,
    recommendedMemoryMaxTokens: 3400,
  },
  gemini: {
    maxConcurrency: 3,
    minSpacingMs: 250,
    rateLimitScope: 'account_key',
    defaultCooldownMs: 4500,
    recommendedTitleMaxTokens: 1200,
    recommendedMemoryMaxTokens: 4096,
  },
  groq: {
    maxConcurrency: 3,
    minSpacingMs: 220,
    rateLimitScope: 'account_key',
    defaultCooldownMs: 4000,
  },
  cerebras: {
    maxConcurrency: 2,
    minSpacingMs: 280,
    rateLimitScope: 'account_key',
    defaultCooldownMs: 4500,
  },
  openrouter: {
    maxConcurrency: 3,
    minSpacingMs: 200,
    supportsReasoningDetails: true,
    rateLimitScope: 'account_key',
    defaultCooldownMs: 4000,
  },
  mistral: {
    maxConcurrency: 2,
    minSpacingMs: 350,
    rateLimitScope: 'account_key',
    defaultCooldownMs: 4500,
  },
  cohere: {
    maxConcurrency: 2,
    minSpacingMs: 350,
    rateLimitScope: 'account_key',
    defaultCooldownMs: 5000,
  },
  ollama: {
    maxConcurrency: 3,
    minSpacingMs: 150,
    rateLimitScope: 'account_key',
    defaultCooldownMs: 3500,
  },
  openai: {
    maxConcurrency: 4,
    minSpacingMs: 120,
    rateLimitScope: 'account_key',
    defaultCooldownMs: 3500,
    recommendedTitleMaxTokens: 1000,
    recommendedMemoryMaxTokens: 4096,
  },
  anthropic: {
    maxConcurrency: 3,
    minSpacingMs: 150,
    supportsReasoning: true,
    rateLimitScope: 'account_key',
    defaultCooldownMs: 4000,
    recommendedTitleMaxTokens: 1000,
    recommendedMemoryMaxTokens: 4096,
  },
  xai: {
    maxConcurrency: 3,
    minSpacingMs: 150,
    rateLimitScope: 'account_key',
    defaultCooldownMs: 3500,
  },
  deepseek: {
    maxConcurrency: 3,
    minSpacingMs: 150,
    supportsReasoning: true,
    rateLimitScope: 'account_key',
    defaultCooldownMs: 4000,
  },
  dashscope: {
    maxConcurrency: 3,
    minSpacingMs: 180,
    supportsReasoning: true,
    rateLimitScope: 'account_key',
    defaultCooldownMs: 4000,
  },
};

export function getProviderCapability(providerId: string): ProviderCapabilityProfile {
  const key = (providerId || 'default').toLowerCase().trim();
  const override = PROVIDER_CAPABILITIES[key] || {};
  return {
    providerId: key,
    ...DEFAULT_CAPABILITY,
    ...override,
  };
}

export function sanitizeUrlForDiagnostics(rawUrl?: string): string {
  if (!rawUrl) return '';
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.protocol}//${parsed.host}${parsed.pathname}`;
  } catch {
    return rawUrl.split('?')[0].slice(0, 120);
  }
}

export function redactSensitiveText(raw?: string): string {
  if (!raw) return '';
  return String(raw)
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/=]+/gi, 'Bearer [REDACTED]')
    .replace(/(?:api[_-]?key|token|secret|password|key)=([A-Za-z0-9\-._~+/=]{6,})/gi, 'key=[REDACTED]')
    .slice(0, 320);
}

export function parseRawRetryAfterSeconds(retryAfterHeader?: string | null): number | null {
  if (!retryAfterHeader) return null;
  const trimmed = String(retryAfterHeader).trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (Number.isFinite(num) && num >= 0) {
    return num;
  }
  const parsedDate = Date.parse(trimmed);
  if (!Number.isNaN(parsedDate)) {
    const deltaSec = (parsedDate - Date.now()) / 1000;
    if (deltaSec > 0) return deltaSec;
  }
  return null;
}

export function parseRetryAfterMs(retryAfterHeader?: string | null): number | null {
  const sec = parseRawRetryAfterSeconds(retryAfterHeader);
  if (sec === null) return null;
  // Retry-After in seconds; clamp short delays to [800ms, 45000ms]
  return Math.min(45000, Math.max(800, Math.round(sec * 1000)));
}

export interface ClassifiedFailure {
  failureClass: FailureClass;
  retryable: boolean;
  isPermanent: boolean;
  isCapacityOrCooldown: boolean;
  cooldownMs: number;
  httpStatus?: number;
  cleanMessage: string;
}

export function classifyProviderFailure(input: {
  httpStatus?: number;
  errorMessage?: string;
  retryAfterHeader?: string | null;
  providerId?: string;
  hadOutput?: boolean;
}): ClassifiedFailure {
  const status = input.httpStatus;
  const rawMsg = redactSensitiveText(input.errorMessage || '').trim();
  const lower = rawMsg.toLowerCase();
  const cap = getProviderCapability(input.providerId || 'default');
  const rawRetryAfterSec = parseRawRetryAfterSeconds(input.retryAfterHeader);
  const retryAfterMs = parseRetryAfterMs(input.retryAfterHeader);

  if (lower.includes('aborted by user') || lower === 'aborted' || lower.includes('user aborted')) {
    return {
      failureClass: 'USER_ABORTED',
      retryable: false,
      isPermanent: false,
      isCapacityOrCooldown: false,
      cooldownMs: 0,
      httpStatus: status,
      cleanMessage: 'Aborted by user',
    };
  }

  if (/MISSING_PROVIDER_KEY|missing ollama api key/i.test(rawMsg)) {
    return {
      failureClass: 'MISSING_PROVIDER_KEY',
      retryable: false,
      isPermanent: true,
      isCapacityOrCooldown: false,
      cooldownMs: 0,
      httpStatus: status ?? 401,
      cleanMessage: rawMsg || 'Missing API key for provider',
    };
  }

  if (/PROVIDER_DISABLED|currently disabled/i.test(rawMsg)) {
    return {
      failureClass: 'PROVIDER_DISABLED',
      retryable: false,
      isPermanent: true,
      isCapacityOrCooldown: false,
      cooldownMs: 0,
      httpStatus: status ?? 400,
      cleanMessage: rawMsg || 'Provider is disabled',
    };
  }

  const inlineRetryMatch = rawMsg.match(/retry\s+after\s+(\d+(?:\.\d+)?)\s*(s|sec|secs|seconds|m|min|minutes)?/i);
  const parsedInlineSec = inlineRetryMatch
    ? Number(inlineRetryMatch[1]) * (inlineRetryMatch[2] && /^m/i.test(inlineRetryMatch[2]) ? 60 : 1)
    : null;
  const isTemporaryWindowLimit =
    /FREE_LIMIT|every \d+\s*seconds? per network|free limit reached.*retry after/i.test(rawMsg);

  if (isTemporaryWindowLimit) {
    const cooldownMs =
      retryAfterMs ??
      Math.min(45000, Math.max(3000, Math.round((parsedInlineSec && parsedInlineSec > 0 ? Math.min(parsedInlineSec, 45) : 15) * 1000)));
    return {
      failureClass: 'RATE_LIMITED',
      retryable: true,
      isPermanent: false,
      isCapacityOrCooldown: true,
      cooldownMs,
      httpStatus: status ?? 429,
      cleanMessage: rawMsg || 'Temporary free per-network rate limit reached',
    };
  }

  // Long Retry-After (> 5 min, e.g. OVH annual free-tier quota 2866049s = 33 days) OR billing exhaustion -> non-retryable QUOTA_EXHAUSTED
  if (
    (status === 429 && rawRetryAfterSec !== null && rawRetryAfterSec > 300) ||
    status === 402 ||
    /insufficient_quota|exceeded your current quota|billing|credit balance|payment required|free tier limit exhausted|upgrade plan|quota exceeded for quota metric/i.test(
      rawMsg
    )
  ) {
    const humanWait =
      rawRetryAfterSec !== null && rawRetryAfterSec > 300
        ? rawRetryAfterSec >= 86400
          ? `${Math.round(rawRetryAfterSec / 86400)}d`
          : `${Math.round(rawRetryAfterSec / 60)}m`
        : '';
    return {
      failureClass: 'QUOTA_EXHAUSTED',
      retryable: false,
      isPermanent: true,
      isCapacityOrCooldown: false,
      cooldownMs: 0,
      httpStatus: status ?? 429,
      cleanMessage: humanWait
        ? `HTTP ${status || 429}: Provider quota exhausted (Retry-After: ${humanWait}). Please switch models or providers.`
        : rawMsg || 'Provider quota exhausted or billing required',
    };
  }

  if (status === 401 || status === 403 || /invalid api key|unauthorized|forbidden|authentication failed/i.test(rawMsg)) {
    return {
      failureClass: 'AUTH_ERROR',
      retryable: false,
      isPermanent: true,
      isCapacityOrCooldown: false,
      cooldownMs: 0,
      httpStatus: status,
      cleanMessage: rawMsg || `Authentication error (HTTP ${status || 401})`,
    };
  }

  if (status === 404 || (/model.*not found|does not exist|unknown_provider/i.test(rawMsg) && !/previous request/i.test(rawMsg))) {
    return {
      failureClass: 'MODEL_NOT_FOUND',
      retryable: false,
      isPermanent: true,
      isCapacityOrCooldown: false,
      cooldownMs: 0,
      httpStatus: status,
      cleanMessage: rawMsg || 'Requested model or endpoint not found (HTTP 404)',
    };
  }

  // HTTP 429 & Worker Overload: Distinguish single-flight concurrency lock / AI Horde busy vs RPM rate limit
  if (
    status === 429 ||
    /\bhttp\s*429\b|rate[_\s-]*limit(?:ed)?|too many requests|previous request is still running|1 request at a time|busy or overloaded|currently overloaded|please retry in a few seconds|no worker available/i.test(
      rawMsg
    )
  ) {
    const isConcurrencyLock =
      /previous request is still running|1 request at a time|concurrent|simultaneous|already running|in[_\s-]flight|busy or overloaded|currently overloaded|no worker available/i.test(
        rawMsg
      ) || cap.rateLimitScope === 'ip_single_flight';

    const cooldownMs =
      retryAfterMs ?? (isConcurrencyLock ? Math.max(2600, cap.defaultCooldownMs) : cap.defaultCooldownMs);

    return {
      failureClass: isConcurrencyLock ? 'CONCURRENCY_LIMITED' : 'RATE_LIMITED',
      retryable: true,
      isPermanent: false,
      isCapacityOrCooldown: true,
      cooldownMs,
      httpStatus: status ?? 429,
      cleanMessage: rawMsg || 'HTTP 429: Rate limit reached',
    };
  }

  if (
    /timeout|timed out|etimedout|stage planning timeout|request timed out/i.test(lower)
  ) {
    return {
      failureClass: 'REQUEST_TIMEOUT',
      retryable: !input.hadOutput,
      isPermanent: false,
      isCapacityOrCooldown: false,
      cooldownMs: 0,
      httpStatus: status,
      cleanMessage: rawMsg || 'Upstream request timed out',
    };
  }

  if (input.hadOutput && /econnreset|premature close|aborted|socket hang up|stream|failed to fetch/i.test(lower)) {
    return {
      failureClass: 'STREAM_INTERRUPTED',
      retryable: false,
      isPermanent: false,
      isCapacityOrCooldown: false,
      cooldownMs: 0,
      httpStatus: status,
      cleanMessage: rawMsg || 'Response stream interrupted before completion',
    };
  }

  if (
    /failed to fetch|fetch failed|econnrefused|enotfound|eai_again|econnreset|socket hang up|networkerror|network error|unable to connect|err_connection|und_err_/i.test(
      lower
    )
  ) {
    return {
      failureClass: 'PROVIDER_UNREACHABLE',
      retryable: !input.hadOutput,
      isPermanent: false,
      isCapacityOrCooldown: false,
      cooldownMs: 1200,
      httpStatus: status,
      cleanMessage: rawMsg || 'Network connection to upstream provider failed',
    };
  }

  if (status && [500, 502, 503, 504].includes(status)) {
    return {
      failureClass: 'HTTP_5XX',
      retryable: !input.hadOutput,
      isPermanent: false,
      isCapacityOrCooldown: false,
      cooldownMs: 1500,
      httpStatus: status,
      cleanMessage: rawMsg || `Upstream server error (HTTP ${status})`,
    };
  }

  if (/returned 0 text tokens|reasoning-only output|empty completion|empty response/i.test(lower)) {
    return {
      failureClass: 'EMPTY_OR_INVALID_RESPONSE',
      retryable: !input.hadOutput,
      isPermanent: false,
      isCapacityOrCooldown: false,
      cooldownMs: 0,
      httpStatus: status,
      cleanMessage: rawMsg || 'Model returned empty completion payload',
    };
  }

  return {
    failureClass: 'UNKNOWN_ERROR',
    retryable: false,
    isPermanent: false,
    isCapacityOrCooldown: false,
    cooldownMs: 0,
    httpStatus: status,
    cleanMessage: rawMsg || 'Unknown provider failure',
  };
}

interface QueueWaiter {
  id: number;
  priority: number;
  operation: OperationType;
  enqueuedAt: number;
  resolve: (grant: SlotGrant) => void;
  reject: (err: Error) => void;
  cleanupAbort?: () => void;
}

interface ProviderLaneState {
  activeCount: number;
  foregroundActiveCount: number;
  foregroundSessionHoldCount: number;
  lastFinishedAt: number;
  lastForegroundFinishedAt: number;
  cooldownUntil: number;
  lastCooldownReason: string;
  queue: QueueWaiter[];
  drainTimer: ReturnType<typeof setTimeout> | null;
}

export interface SlotGrant {
  providerKey: string;
  operation: OperationType;
  waitedMs: number;
  release: () => void;
}

export interface SchedulerDiagnosticEntry {
  timestamp: string;
  providerId: string;
  operation: OperationType;
  phase: 'queued' | 'acquired' | 'cooldown' | 'failure' | 'completed';
  failureClass?: FailureClass;
  httpStatus?: number;
  endpoint?: string;
  waitedMs?: number;
  detail?: string;
}

export class ProviderScheduler {
  private lanes = new Map<string, ProviderLaneState>();
  private diagnostics: SchedulerDiagnosticEntry[] = [];
  private waiterSeq = 1;

  private getOrCreateLane(providerKey: string): ProviderLaneState {
    let lane = this.lanes.get(providerKey);
    if (!lane) {
      lane = {
        activeCount: 0,
        foregroundActiveCount: 0,
        foregroundSessionHoldCount: 0,
        lastFinishedAt: 0,
        lastForegroundFinishedAt: 0,
        cooldownUntil: 0,
        lastCooldownReason: '',
        queue: [],
        drainTimer: null,
      };
      this.lanes.set(providerKey, lane);
    }
    return lane;
  }

  public recordDiagnostic(entry: Omit<SchedulerDiagnosticEntry, 'timestamp'>): void {
    this.diagnostics.unshift({
      timestamp: new Date().toISOString(),
      ...entry,
      endpoint: entry.endpoint ? sanitizeUrlForDiagnostics(entry.endpoint) : undefined,
      detail: entry.detail ? redactSensitiveText(entry.detail) : undefined,
    });
    if (this.diagnostics.length > 200) {
      this.diagnostics.length = 200;
    }
  }

  public getDiagnostics(limit = 60): SchedulerDiagnosticEntry[] {
    return this.diagnostics.slice(0, limit);
  }

  public getCooldownRemainingMs(providerId: string): number {
    const lane = this.lanes.get((providerId || 'default').toLowerCase().trim());
    if (!lane) return 0;
    return Math.max(0, lane.cooldownUntil - Date.now());
  }

  public isCoolingDown(providerId: string): boolean {
    return this.getCooldownRemainingMs(providerId) > 0;
  }

  public markCooldown(
    providerId: string,
    cooldownMs: number,
    reason: string,
    operation: OperationType = 'user_chat',
    httpStatus?: number
  ): number {
    const key = (providerId || 'default').toLowerCase().trim();
    const lane = this.getOrCreateLane(key);
    const clamped = Math.min(45000, Math.max(500, Math.round(cooldownMs)));
    // Small jitter (+0..250ms) prevents thundering herd on simultaneous waiters
    const jitter = Math.floor(Math.random() * 250);
    const targetUntil = Date.now() + clamped + jitter;
    if (targetUntil > lane.cooldownUntil) {
      lane.cooldownUntil = targetUntil;
      lane.lastCooldownReason = redactSensitiveText(reason);
    }
    this.recordDiagnostic({
      providerId: key,
      operation,
      phase: 'cooldown',
      failureClass: httpStatus === 429 ? 'RATE_LIMITED' : undefined,
      httpStatus,
      detail: `Cooldown ${clamped}ms (${lane.lastCooldownReason})`,
    });
    this.scheduleDrain(key);
    return Math.max(0, lane.cooldownUntil - Date.now());
  }

  public getLaneSnapshots(): Record<
    string,
    { activeCount: number; queuedCount: number; cooldownRemainingMs: number; lastCooldownReason?: string }
  > {
    const out: Record<
      string,
      { activeCount: number; queuedCount: number; cooldownRemainingMs: number; lastCooldownReason?: string }
    > = {};
    const now = Date.now();
    for (const [k, lane] of this.lanes.entries()) {
      const cooldownRemainingMs = Math.max(0, lane.cooldownUntil - now);
      if (lane.activeCount > 0 || lane.queue.length > 0 || cooldownRemainingMs > 0) {
        out[k] = {
          activeCount: lane.activeCount,
          queuedCount: lane.queue.length,
          cooldownRemainingMs,
          ...(cooldownRemainingMs > 0 && lane.lastCooldownReason
            ? { lastCooldownReason: lane.lastCooldownReason }
            : {}),
        };
      }
    }
    return out;
  }

  public hasForegroundWaitingOrActive(providerId: string): boolean {
    const lane = this.lanes.get((providerId || 'default').toLowerCase().trim());
    if (!lane) return false;
    if (lane.foregroundActiveCount > 0 || lane.foregroundSessionHoldCount > 0) return true;
    return lane.queue.some((w) => this.isForegroundOp(w.operation));
  }

  public beginForegroundActivity(providerId: string): () => void {
    const key = (providerId || 'default').toLowerCase().trim();
    const lane = this.getOrCreateLane(key);
    lane.foregroundSessionHoldCount++;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      lane.foregroundSessionHoldCount = Math.max(0, lane.foregroundSessionHoldCount - 1);
      lane.lastForegroundFinishedAt = Date.now();
      this.scheduleDrain(key);
    };
  }

  private isForegroundOp(op: OperationType): boolean {
    return op === 'user_chat' || op === 'agent' || op === 'deep_research';
  }

  private computeWaitForOperationMs(
    lane: ProviderLaneState,
    cap: ProviderCapabilityProfile,
    operation: OperationType,
    now: number
  ): number {
    const cooldownWait = Math.max(0, lane.cooldownUntil - now);
    const spacingWait =
      lane.lastFinishedAt > 0
        ? Math.max(0, lane.lastFinishedAt + cap.minSpacingMs - now)
        : 0;
    let waitMs = Math.max(cooldownWait, spacingWait);

    // Background jobs MUST yield while foreground chat/research holds a constrained provider lane
    const isConstrainedScope =
      cap.rateLimitScope === 'ip_single_flight' ||
      cap.rateLimitScope === 'ip_burst' ||
      cap.rateLimitScope === 'queue_worker';

    if (!this.isForegroundOp(operation) && isConstrainedScope) {
      const hasFgQueued = lane.queue.some((w) => this.isForegroundOp(w.operation));
      if (lane.foregroundActiveCount > 0 || lane.foregroundSessionHoldCount > 0 || hasFgQueued) {
        waitMs = Math.max(waitMs, 450);
      } else if (lane.lastForegroundFinishedAt > 0) {
        const postQuietMs = cap.rateLimitScope === 'ip_single_flight' ? 1100 : 500;
        const quietRem = Math.max(0, lane.lastForegroundFinishedAt + postQuietMs - now);
        waitMs = Math.max(waitMs, quietRem);
      }
    }
    return waitMs;
  }

  private scheduleDrain(providerKey: string): void {
    const lane = this.lanes.get(providerKey);
    if (!lane || lane.queue.length === 0) return;

    const cap = getProviderCapability(providerKey);
    const now = Date.now();
    const nextWaiter = lane.queue[0];
    const waitMs = this.computeWaitForOperationMs(
      lane,
      cap,
      nextWaiter?.operation || 'user_chat',
      now
    );

    if (lane.activeCount >= cap.maxConcurrency) {
      return;
    }

    if (waitMs <= 5) {
      this.drainLane(providerKey);
      return;
    }

    if (lane.drainTimer) {
      clearTimeout(lane.drainTimer);
      lane.drainTimer = null;
    }
    lane.drainTimer = setTimeout(() => {
      lane.drainTimer = null;
      this.drainLane(providerKey);
    }, waitMs);
  }

  private drainLane(providerKey: string): void {
    const lane = this.lanes.get(providerKey);
    if (!lane) return;
    const cap = getProviderCapability(providerKey);

    while (lane.queue.length > 0 && lane.activeCount < cap.maxConcurrency) {
      const now = Date.now();
      const head = lane.queue[0];
      const waitMs = this.computeWaitForOperationMs(lane, cap, head.operation, now);
      if (waitMs > 5) {
        this.scheduleDrain(providerKey);
        return;
      }

      // Queue is kept sorted by descending priority, ascending enqueue timestamp (FIFO within same priority)
      const waiter = lane.queue.shift();
      if (!waiter) break;
      waiter.cleanupAbort?.();

      const isFg = this.isForegroundOp(waiter.operation);
      lane.activeCount++;
      if (isFg) lane.foregroundActiveCount++;
      let released = false;
      const grant: SlotGrant = {
        providerKey,
        operation: waiter.operation,
        waitedMs: Math.max(0, Date.now() - waiter.enqueuedAt),
        release: () => {
          if (released) return;
          released = true;
          lane.activeCount = Math.max(0, lane.activeCount - 1);
          if (isFg) {
            lane.foregroundActiveCount = Math.max(0, lane.foregroundActiveCount - 1);
            lane.lastForegroundFinishedAt = Date.now();
          }
          lane.lastFinishedAt = Date.now();
          this.scheduleDrain(providerKey);
        },
      };
      this.recordDiagnostic({
        providerId: providerKey,
        operation: waiter.operation,
        phase: 'acquired',
        waitedMs: grant.waitedMs,
      });
      waiter.resolve(grant);
    }
  }

  private buildAbortError(signal?: AbortSignal): Error {
    const reasonStr = String((signal as any)?.reason ?? '').toLowerCase();
    if (reasonStr.includes('timeout')) {
      const timeoutErr: any = new Error('Request timed out while waiting for provider capacity');
      timeoutErr.failureClass = 'REQUEST_TIMEOUT' as FailureClass;
      return timeoutErr;
    }
    return new Error('Aborted by user');
  }

  public async acquireSlot(
    providerId: string,
    operation: OperationType = 'user_chat',
    signal?: AbortSignal
  ): Promise<SlotGrant> {
    if (signal?.aborted) {
      throw this.buildAbortError(signal);
    }

    const key = (providerId || 'default').toLowerCase().trim();
    const lane = this.getOrCreateLane(key);
    const cap = getProviderCapability(key);
    const priority = OPERATION_PRIORITY[operation] ?? OPERATION_PRIORITY.user_chat;
    const now = Date.now();
    const waitNeeded = this.computeWaitForOperationMs(lane, cap, operation, now);
    const isFg = this.isForegroundOp(operation);

    // Fast path when lane is clear and no foreground hold / higher-priority item waits ahead
    if (
      lane.queue.length === 0 &&
      lane.activeCount < cap.maxConcurrency &&
      waitNeeded <= 0
    ) {
      lane.activeCount++;
      if (isFg) lane.foregroundActiveCount++;
      let released = false;
      return {
        providerKey: key,
        operation,
        waitedMs: 0,
        release: () => {
          if (released) return;
          released = true;
          lane.activeCount = Math.max(0, lane.activeCount - 1);
          if (isFg) {
            lane.foregroundActiveCount = Math.max(0, lane.foregroundActiveCount - 1);
            lane.lastForegroundFinishedAt = Date.now();
          }
          lane.lastFinishedAt = Date.now();
          this.scheduleDrain(key);
        },
      };
    }

    this.recordDiagnostic({
      providerId: key,
      operation,
      phase: 'queued',
      detail: `Active=${lane.activeCount}/${cap.maxConcurrency}, queue=${lane.queue.length}, waitMs=${waitNeeded}`,
    });

    return new Promise<SlotGrant>((resolve, reject) => {
      const waiter: QueueWaiter = {
        id: this.waiterSeq++,
        priority,
        operation,
        enqueuedAt: Date.now(),
        resolve,
        reject,
      };

      if (signal) {
        const onAbort = () => {
          const idx = lane.queue.indexOf(waiter);
          if (idx !== -1) {
            lane.queue.splice(idx, 1);
          }
          waiter.cleanupAbort = undefined;
          reject(this.buildAbortError(signal));
        };
        signal.addEventListener('abort', onAbort, { once: true });
        waiter.cleanupAbort = () => signal.removeEventListener('abort', onAbort);
      }

      lane.queue.push(waiter);
      lane.queue.sort((a, b) => {
        if (b.priority !== a.priority) return b.priority - a.priority;
        return a.enqueuedAt - b.enqueuedAt;
      });

      this.scheduleDrain(key);
    });
  }
}

export const providerScheduler = new ProviderScheduler();
