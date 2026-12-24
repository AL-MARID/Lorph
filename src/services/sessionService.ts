import {
  ChatSession,
  MemoryJobStatus,
  MemoryStateResponse,
  UserMemoryProfile,
  UserMemorySettings,
} from '../types';
import { lorphFetch as fetch } from './authClient';

export const LOCAL_SESSIONS_KEY = 'lorph_chat_sessions_v1';
export const LOCAL_MEMORY_KEY = 'lorph_user_memory_v1';
export const LOCAL_ACTIVE_SESSION_KEY = 'lorph_active_session_v1';
export const LOCAL_SIDEBAR_OPEN_KEY = 'lorph_sidebar_open_v1';

export const EMPTY_MEMORY_PROFILE: UserMemoryProfile = {
  version: 0,
  updatedAt: 0,
  lastUpdatedByModel: '',
  totalSessionsAnalyzed: 0,
  totalTurnsAnalyzed: 0,
  profileAr: '',
  profileEn: '',
  compactContext: '',
  insightsCount: 0,
  memoryEpoch: 1,
};

export const DEFAULT_MEMORY_SETTINGS: UserMemorySettings = {
  memoryEnabled: true,
  allowCrossProviderFallback: false,
  useDedicatedMemoryModel: false,
  dedicatedMemoryModel: '',
  memoryEpoch: 1,
  lastStatus: 'idle',
  lastError: '',
  lastAttemptAt: 0,
  lastSuccessAt: 0,
  nextRetryAt: 0,
  waitingReason: '',
  errorClass: '',
  updatedAt: 0,
};

export const DEFAULT_MEMORY_JOB_STATUS: MemoryJobStatus = {
  activeCount: 0,
  pendingCount: 0,
  failedCount: 0,
  completedCount: 0,
  lastStatus: 'idle',
  lastError: '',
  lastAttemptAt: 0,
  lastSuccessAt: 0,
  nextRetryAt: 0,
  waitingReason: '',
  errorClass: '',
};

function sanitizeSessionForStorage(session: ChatSession, compactHeavyResearch = false): ChatSession {
  const cleanTitle = typeof session.title === 'string' ? session.title.trim() : '';
  return {
    ...session,
    title: cleanTitle,
    isGeneratingTitle: Boolean(session.isGeneratingTitle),
    messages: (session.messages || []).map((m) => ({
      ...m,
      isSearching: false,
      isThinking: false,
      ...(compactHeavyResearch && m.researchSteps
        ? {
            researchSteps: m.researchSteps.map((s) => ({
              ...s,
              results: s.results ? s.results.slice(0, 15) : undefined,
            })),
          }
        : {}),
    })),
  };
}

export function sortSessions(sessions: ChatSession[]): ChatSession[] {
  return [...sessions].sort((a, b) => {
    const savedDiff = Number(Boolean(b.isSaved)) - Number(Boolean(a.isSaved));
    if (savedDiff !== 0) return savedDiff;
    return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
  });
}

export function loadLocalSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(LOCAL_SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortSessions(
      parsed
        .filter((s: any) => s && typeof s.id === 'string' && Array.isArray(s.messages))
        .map((s: any) => {
          const rawTitle = typeof s.title === 'string' ? s.title.trim() : '';
          const rawMode = typeof s.interactionMode === 'string' ? s.interactionMode.trim() : '';
          const interactionMode =
            rawMode === 'chat' || rawMode === 'deep-research' || rawMode === 'agent'
              ? rawMode
              : undefined;
          return {
            ...s,
            title: rawTitle,
            ...(interactionMode ? { interactionMode } : {}),
            createdAt: Number(s.createdAt) || Date.now(),
            updatedAt: Number(s.updatedAt) || Number(s.createdAt) || Date.now(),
            isGeneratingTitle: false,
          };
        })
    );
  } catch {
    return [];
  }
}

export function saveLocalSessions(sessions: ChatSession[]): void {
  const ordered = sortSessions(sessions).slice(0, 120);
  try {
    const cleaned = ordered.map((s) => sanitizeSessionForStorage(s, false));
    localStorage.setItem(LOCAL_SESSIONS_KEY, JSON.stringify(cleaned));
  } catch {
    // Quota fallback: compact older heavy research step arrays while SQLite retains full history
    try {
      const compact = ordered.slice(0, 60).map((s, idx) => sanitizeSessionForStorage(s, idx > 2));
      localStorage.setItem(LOCAL_SESSIONS_KEY, JSON.stringify(compact));
    } catch {}
  }
}

export function loadLocalMemory(): UserMemoryProfile {
  try {
    const raw = localStorage.getItem(LOCAL_MEMORY_KEY);
    if (!raw) return EMPTY_MEMORY_PROFILE;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return EMPTY_MEMORY_PROFILE;
    return {
      ...EMPTY_MEMORY_PROFILE,
      ...parsed,
    };
  } catch {
    return EMPTY_MEMORY_PROFILE;
  }
}

export function saveLocalMemory(memory: UserMemoryProfile): void {
  try {
    localStorage.setItem(LOCAL_MEMORY_KEY, JSON.stringify(memory));
  } catch {}
}

export function mergeLocalAndServerSessions(
  localList: ChatSession[],
  serverList: ChatSession[]
): { merged: ChatSession[]; toPushToServer: ChatSession[] } {
  const byId = new Map<string, ChatSession>();
  const serverIds = new Set<string>();

  for (const s of serverList) {
    if (!s?.id) continue;
    serverIds.add(s.id);
    byId.set(s.id, { ...s, isGeneratingTitle: false });
  }

  const toPushToServer: ChatSession[] = [];
  for (const loc of localList) {
    if (!loc?.id) continue;
    const srv = byId.get(loc.id);
    if (!srv) {
      byId.set(loc.id, { ...loc, isGeneratingTitle: Boolean(loc.isGeneratingTitle) });
      if ((loc.messages && loc.messages.length > 0) || loc.interactionMode === 'agent') {
        toPushToServer.push(loc);
      }
    } else if (
      ((loc.messages?.length || 0) > 0 && (srv.messages?.length || 0) === 0) ||
      ((loc.updatedAt || 0) > (srv.updatedAt || 0) && (loc.messages?.length || 0) >= (srv.messages?.length || 0))
    ) {
      const combined: ChatSession = {
        ...srv,
        ...loc,
        messages:
          (loc.messages?.length || 0) >= (srv.messages?.length || 0)
            ? loc.messages
            : srv.messages,
        isSaved: loc.isSaved ?? srv.isSaved,
        isTitleLocked: loc.isTitleLocked || srv.isTitleLocked,
        isGeneratingTitle: Boolean(loc.isGeneratingTitle),
      };
      byId.set(loc.id, combined);
      toPushToServer.push(combined);
    }
  }

  void serverIds;
  return {
    merged: sortSessions(Array.from(byId.values())),
    toPushToServer,
  };
}

export async function fetchSessionsFromServer(): Promise<ChatSession[] | null> {
  try {
    const res = await fetch('/api/sessions');
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data?.sessions)) return null;
    return sortSessions(data.sessions);
  } catch {
    return null;
  }
}

export async function syncSessionToServer(session: ChatSession): Promise<ChatSession | null> {
  try {
    const payload = sanitizeSessionForStorage(session, false);
    const res = await fetch('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.session || null;
  } catch {
    return null;
  }
}

export async function patchSessionOnServer(
  id: string,
  updates: { title?: string; isSaved?: boolean; interactionMode?: 'chat' | 'deep-research' | 'agent'; model?: string }
): Promise<ChatSession | null> {
  try {
    const res = await fetch(`/api/sessions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.session || null;
  } catch {
    return null;
  }
}

export async function deleteSessionOnServer(id: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/sessions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function streamSessionTitle(params: {
  sessionId: string;
  userMessage: string;
  assistantMessage?: string;
  model: string;
  endpoint?: string;
  apiKey?: string;
  onDelta: (delta: string, accumulated: string) => void;
  onDone: (finalTitle: string) => void;
  onPending?: () => void;
  signal?: AbortSignal;
}): Promise<string | null> {
  const { sessionId, userMessage, assistantMessage, model, endpoint, apiKey, onDelta, onDone, onPending, signal } = params;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey && apiKey.trim()) {
    headers['Authorization'] = `Bearer ${apiKey.trim()}`;
  }

  let accumulated = '';
  let finalTitle = '';
  let isPending = false;

  try {
    const payload: Record<string, any> = {
      userMessage,
      assistantMessage: assistantMessage || '',
      model,
    };
    if (endpoint && !endpoint.startsWith('/')) {
      payload.endpoint = endpoint;
    }

    const res = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/generate-title`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal,
    });

    if (!res.ok || !res.body) {
      throw new Error(`HTTP ${res.status}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      if (signal?.aborted) {
        try {
          await reader.cancel();
        } catch {}
        break;
      }
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const json = JSON.parse(trimmed);
          if (json.type === 'title_delta' && typeof json.delta === 'string') {
            accumulated += json.delta;
            onDelta(json.delta, accumulated);
          } else if (json.type === 'title_done' && typeof json.title === 'string') {
            finalTitle = json.title;
          } else if (json.type === 'title_pending') {
            isPending = true;
          }
        } catch {}
      }
    }

    if (buffer.trim()) {
      try {
        const json = JSON.parse(buffer.trim());
        if (json.type === 'title_done' && typeof json.title === 'string') {
          finalTitle = json.title;
        } else if (json.type === 'title_pending') {
          isPending = true;
        }
      } catch {}
    }
  } catch (err) {
    if ((err as any)?.name !== 'AbortError') {
      console.warn('Streaming title pending (awaiting working model):', (err as Error).message);
    }
    isPending = true;
  }

  if (signal?.aborted) {
    return null;
  }

  const resolved = (finalTitle || accumulated || '').trim();
  if (isPending || !resolved) {
    onPending?.();
    return null;
  }

  onDone(resolved);
  return resolved;
}

export function reconcileServerAndLocalMemory(
  serverMemory: UserMemoryProfile,
  localMemory: UserMemoryProfile
): UserMemoryProfile {
  const srvEpoch = Number(serverMemory.memoryEpoch || 1);
  const locEpoch = Number(localMemory.memoryEpoch || 1);

  if (srvEpoch > locEpoch) {
    return { ...EMPTY_MEMORY_PROFILE, ...serverMemory };
  }
  if (srvEpoch === locEpoch && (serverMemory.version >= 0 || serverMemory.updatedAt >= localMemory.updatedAt)) {
    return { ...EMPTY_MEMORY_PROFILE, ...serverMemory };
  }
  if (serverMemory.version > 0 && serverMemory.version >= localMemory.version) {
    return { ...EMPTY_MEMORY_PROFILE, ...serverMemory };
  }
  return { ...EMPTY_MEMORY_PROFILE, ...localMemory };
}

export async function fetchMemoryStateFromServer(): Promise<MemoryStateResponse | null> {
  try {
    const res = await fetch('/api/memory');
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.memory) return null;
    return {
      memory: { ...EMPTY_MEMORY_PROFILE, ...data.memory },
      settings: { ...DEFAULT_MEMORY_SETTINGS, ...(data.settings || {}) },
      jobStatus: { ...DEFAULT_MEMORY_JOB_STATUS, ...(data.jobStatus || {}) },
    };
  } catch {
    return null;
  }
}

export async function fetchMemoryFromServer(): Promise<UserMemoryProfile | null> {
  const state = await fetchMemoryStateFromServer();
  return state ? state.memory : null;
}

export async function updateMemorySettingsOnServer(
  patch: Partial<{
    memoryEnabled: boolean;
    allowCrossProviderFallback: boolean;
    useDedicatedMemoryModel: boolean;
    dedicatedMemoryModel: string;
  }>
): Promise<MemoryStateResponse | null> {
  const res = await fetch('/api/memory/settings', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = await res.json();
  return {
    memory: { ...EMPTY_MEMORY_PROFILE, ...(data.memory || {}) },
    settings: { ...DEFAULT_MEMORY_SETTINGS, ...(data.settings || {}) },
    jobStatus: { ...DEFAULT_MEMORY_JOB_STATUS, ...(data.jobStatus || {}) },
  };
}

export async function clearMemoryOnServer(): Promise<MemoryStateResponse> {
  const res = await fetch('/api/memory', {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = await res.json();
  const state: MemoryStateResponse = {
    memory: { ...EMPTY_MEMORY_PROFILE, ...(data.memory || {}) },
    settings: { ...DEFAULT_MEMORY_SETTINGS, ...(data.settings || {}) },
    jobStatus: { ...DEFAULT_MEMORY_JOB_STATUS, ...(data.jobStatus || {}) },
  };
  saveLocalMemory(state.memory);
  return state;
}

export async function updateMemoryOnServer(params: {
  sessionId: string;
  sessionTitle?: string;
  turnKey?: string;
  userMessage: string;
  assistantMessage: string;
  mode: 'chat' | 'deep-research';
  model: string;
  endpoint?: string;
  apiKey?: string;
}): Promise<{
  updated: boolean;
  queued?: boolean;
  skipped?: boolean;
  paused?: boolean;
  reason?: string;
  error?: string;
  memory: UserMemoryProfile;
  settings?: UserMemorySettings;
  jobStatus?: MemoryJobStatus;
} | null> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.apiKey && params.apiKey.trim()) {
      headers['Authorization'] = `Bearer ${params.apiKey.trim()}`;
    }
    const payload: Record<string, any> = {
      sessionId: params.sessionId,
      sessionTitle: params.sessionTitle || '',
      turnKey: params.turnKey,
      userMessage: params.userMessage,
      assistantMessage: params.assistantMessage,
      mode: params.mode,
      model: params.model,
      awaitCompletion: false,
    };
    if (params.endpoint && !params.endpoint.startsWith('/')) {
      payload.endpoint = params.endpoint;
    }

    const res = await fetch('/api/memory/update', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.memory) return null;
    return {
      updated: Boolean(data.updated),
      queued: Boolean(data.queued),
      skipped: Boolean(data.skipped),
      paused: Boolean(data.paused),
      reason: data.reason,
      error: data.error,
      memory: { ...EMPTY_MEMORY_PROFILE, ...data.memory },
      settings: data.settings ? { ...DEFAULT_MEMORY_SETTINGS, ...data.settings } : undefined,
      jobStatus: data.jobStatus ? { ...DEFAULT_MEMORY_JOB_STATUS, ...data.jobStatus } : undefined,
    };
  } catch {
    return null;
  }
}

export async function triggerMemorySyncOnServer(params?: {
  model?: string;
  endpoint?: string;
  apiKey?: string;
}): Promise<{
  updated: boolean;
  queued: boolean;
  skipped?: boolean;
  paused?: boolean;
  reason?: string;
  error?: string;
  state: MemoryStateResponse | null;
}> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params?.apiKey && params.apiKey.trim()) {
    headers['Authorization'] = `Bearer ${params.apiKey.trim()}`;
  }
  const payload: Record<string, any> = {};
  if (params?.model) payload.model = params.model;
  if (params?.endpoint && !params.endpoint.startsWith('/')) {
    payload.endpoint = params.endpoint;
  }
  const res = await fetch('/api/memory/sync', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = await res.json();
  return {
    updated: Boolean(data.updated),
    queued: Boolean(data.queued),
    skipped: Boolean(data.skipped),
    paused: Boolean(data.paused),
    reason: data.reason,
    error: typeof data.error === 'string' ? data.error : undefined,
    state: data?.memory
      ? {
          memory: { ...EMPTY_MEMORY_PROFILE, ...data.memory },
          settings: { ...DEFAULT_MEMORY_SETTINGS, ...(data.settings || {}) },
          jobStatus: { ...DEFAULT_MEMORY_JOB_STATUS, ...(data.jobStatus || {}) },
        }
      : null,
  };
}
