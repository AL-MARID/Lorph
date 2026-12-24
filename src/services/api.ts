import {
  AuthMethod,
  Message,
  ModelCapabilities,
  OllamaModelMetadata,
  ProviderEndpointOverrides,
  SupportedProtocolInfo,
  ManagedProviderItem,
  ProgressLedgerEntry,
  ResearchFunnelStats,
} from '../types';
import { lorphFetch as fetch } from './authClient';

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export class ProviderApiError extends Error {
  code?: string;
  providerId?: string;
  providerName?: string;

  constructor(message: string, details?: { code?: string; providerId?: string; providerName?: string }) {
    super(message);
    this.name = 'ProviderApiError';
    this.code = details?.code;
    this.providerId = details?.providerId;
    this.providerName = details?.providerName;
  }
}

function parseErrorPayload(rawText: string, status?: number): ProviderApiError {
  try {
    const parsed = JSON.parse(rawText);
    const msg = parsed.error || parsed.message || rawText;
    return new ProviderApiError(msg, {
      code: parsed.code,
      providerId: parsed.providerId,
      providerName: parsed.providerName
    });
  } catch {
    return new ProviderApiError(status ? `API Error (${status}): ${rawText}` : rawText);
  }
}

function normalizeStreamClientError(error: any, hadStreamedContent = false): Error {
  const rawMessage = String(error?.message || 'Unknown connection error').trim();
  const lower = rawMessage.toLowerCase();
  const isProviderErr = error instanceof ProviderApiError;

  const isFetchOrTransportFailure =
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    lower.includes('fetch failed') ||
    lower.includes('econnreset') ||
    lower.includes('econnrefused') ||
    lower.includes('enotfound') ||
    lower.includes('etimedout') ||
    lower.includes('err_network');

  const buildResult = (message: string, overrideCode?: string): Error => {
    if (isProviderErr) {
      return new ProviderApiError(message, {
        code: overrideCode || error.code,
        providerId: error.providerId,
        providerName: error.providerName,
      });
    }
    return new Error(message);
  };

  if (isFetchOrTransportFailure) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return buildResult(
        'No internet connection detected. Please check your network and try again.',
        'CLIENT_OFFLINE'
      );
    }
    if (isProviderErr || error?.code === 'PROVIDER_UNREACHABLE' || error?.code === 'STREAM_INTERRUPTED') {
      const targetName = error?.providerName || error?.providerId || 'the selected AI provider';
      if (hadStreamedContent || error?.code === 'STREAM_INTERRUPTED') {
        return buildResult(
          `Connection to ${targetName} was interrupted mid-response (${rawMessage}). Please retry or switch models.`,
          error?.code || 'STREAM_INTERRUPTED'
        );
      }
      return buildResult(
        `Could not reach upstream gateway for ${targetName} (${rawMessage}). The upstream provider node may be temporarily unreachable — please retry or select another model.`,
        error?.code || 'PROVIDER_UNREACHABLE'
      );
    }
    if (hadStreamedContent) {
      return new Error(
        'Stream interrupted before completion. Check your connection or retry.'
      );
    }
    return new Error(
      'Could not reach the application backend server. Check your connection or wait for the server to recover.'
    );
  }

  if (lower.includes('503') || lower.includes('overloaded')) {
    return buildResult(
      'The AI service is currently busy or overloaded. Please retry in a few seconds.',
      error?.code || 'HTTP_5XX'
    );
  }

  if (isProviderErr) {
    return error;
  }

  return new Error(rawMessage);
}

export const fetchKeySettings = async () => {
  try {
    const res = await fetch('/api/settings/keys');
    if (!res.ok) throw new Error('Failed to retrieve key settings');
    return await res.json();
  } catch (e) {
    console.warn('Unable to load key settings status from server:', (e as Error).message);
    return {
      hasOllamaKey: false,
      keyPreview: '',
      ollamaEndpoint: 'https://ollama.com/api/chat',
      ollamaLocalEndpoint: 'http://localhost:11434/api/chat'
    };
  }
};

export interface SaveKeySettingsPayload {
  ollamaApiKey?: string;
  clearOllamaKey?: boolean;
  ollamaEndpoint?: string;
  ollamaLocalEndpoint?: string;
}

export const saveKeySettings = async (
  payloadOrKey: SaveKeySettingsPayload | string,
  legacyEndpoint?: string
) => {
  const body: SaveKeySettingsPayload =
    typeof payloadOrKey === 'string'
      ? { ollamaApiKey: payloadOrKey, ollamaEndpoint: legacyEndpoint }
      : payloadOrKey;
  const res = await fetch('/api/settings/keys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to save credentials on the server');
  }
  return data;
};

export interface OllamaDiscoveredModelItem extends OllamaModelMetadata {
  id: string;
  modelId: string;
  name: string;
  size?: number;
  description?: string;
  capabilities?: ModelCapabilities;
}

export const refreshOllamaCloudModels = async (endpoint?: string): Promise<{
  success: boolean;
  empty?: boolean;
  code?: string;
  models: OllamaDiscoveredModelItem[];
  message: string;
}> => {
  const res = await fetch('/api/settings/ollama/models/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(endpoint ? { endpoint } : {})
  });
  const data = await res.json().catch(() => ({ success: false, models: [], message: 'Invalid response' }));
  return {
    success: Boolean(res.ok && data.success),
    empty: Boolean(data.empty),
    code: data.code,
    models: Array.isArray(data.models) ? data.models : [],
    message: data.message || (res.ok ? 'Synced live models' : 'Failed to fetch Ollama Cloud models')
  };
};

export const refreshOllamaLocalModels = async (endpoint?: string): Promise<{
  success: boolean;
  reachable: boolean;
  empty?: boolean;
  code?: string;
  models: OllamaDiscoveredModelItem[];
  message: string;
}> => {
  const res = await fetch('/api/settings/ollama/local/models/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(endpoint ? { endpoint } : {})
  });
  const data = await res.json().catch(() => ({
    success: false,
    reachable: false,
    models: [],
    message: 'Invalid response'
  }));
  return {
    success: Boolean(res.ok && data.success),
    reachable: Boolean(data.reachable),
    empty: Boolean(data.empty),
    code: data.code,
    models: Array.isArray(data.models) ? data.models : [],
    message: data.message || (res.ok ? 'Synced local models' : 'Could not reach local Ollama daemon')
  };
};

export const testOllamaModel = async (payload: {
  mode: 'cloud' | 'local';
  modelId: string;
  endpoint?: string;
}): Promise<{
  ok: boolean;
  latencyMs?: number;
  modelId?: string;
  preview?: string;
  code?: string;
  error?: string;
}> => {
  const res = await fetch('/api/settings/ollama/models/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({ ok: false, error: 'Invalid response' }));
  return {
    ok: Boolean(res.ok && data.ok),
    latencyMs: data.latencyMs,
    modelId: data.modelId,
    preview: data.preview,
    code: data.code,
    error: data.error,
  };
};

export const fetchSettingsProviders = async (): Promise<{
  officialProviders: ManagedProviderItem[];
  customProviders: ManagedProviderItem[];
  supportedProtocols: SupportedProtocolInfo[];
}> => {
  const res = await fetch('/api/settings/providers');
  if (!res.ok) throw new Error('Failed to load providers');
  return await res.json();
};

export const setProviderApiKey = async (providerId: string, apiKey: string) => {
  const res = await fetch('/api/llm/providers/key', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ providerId, apiKey })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || data.message || 'Failed to update provider API key');
  return data;
};

export const toggleSettingsProvider = async (providerId: string, enabled: boolean) => {
  const res = await fetch('/api/llm/providers/toggle', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ providerId, enabled })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || data.message || 'Failed to toggle provider');
  return data;
};

export const updateProviderBaseUrl = async (providerId: string, baseUrl: string) => {
  const res = await fetch(`/api/settings/providers/${encodeURIComponent(providerId)}/endpoint`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseUrl })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error(data.message || data.error || 'Failed to update endpoint URL');
  return data;
};

export const refreshSettingsProviderModels = async (providerId: string) => {
  const res = await fetch(`/api/llm/providers/${encodeURIComponent(providerId)}/models/refresh`, {
    method: 'POST'
  });
  return await res.json().catch(() => ({ success: false, models: [], message: 'Failed to sync models' }));
};

export const testSettingsProvider = async (providerId: string) => {
  const res = await fetch(`/api/llm/benchmark/${encodeURIComponent(providerId)}`, {
    method: 'POST'
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to test provider');
  return data;
};

export interface AddProviderModelPayload {
  modelId: string;
  displayName?: string;
  description?: string;
  isEnabled?: boolean;
  isDefault?: boolean;
  contextWindow?: number;
  maxOutputTokens?: number;
  inputCapabilities?: string[];
  outputCapabilities?: string[];
  capabilities?: ModelCapabilities;
}

export const addSettingsProviderModel = async (
  providerId: string,
  modelOrPayload: string | AddProviderModelPayload,
  legacyDescription?: string
) => {
  const body: AddProviderModelPayload =
    typeof modelOrPayload === 'string'
      ? { modelId: modelOrPayload, description: legacyDescription }
      : modelOrPayload;
  const res = await fetch(`/api/llm/providers/${encodeURIComponent(providerId)}/models`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error(data.message || data.error || 'Failed to add model');
  return data;
};

export interface UpdateProviderModelPayload {
  targetModelId: string;
  newModelId?: string;
  displayName?: string | null;
  description?: string | null;
  isEnabled?: boolean;
  isDefault?: boolean;
  contextWindow?: number | null;
  maxOutputTokens?: number | null;
  inputCapabilities?: string[] | null;
  outputCapabilities?: string[] | null;
  capabilities?: ModelCapabilities | null;
}

export const updateSettingsProviderModel = async (
  providerId: string,
  payload: UpdateProviderModelPayload
) => {
  const res = await fetch(`/api/llm/providers/${encodeURIComponent(providerId)}/models`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error(data.message || data.error || 'Failed to update model');
  return data;
};

export const testSettingsProviderModel = async (
  providerId: string,
  modelId: string
): Promise<{
  ok: boolean;
  status: string;
  latencyMs: number;
  modelId: string;
  preview?: string;
  error?: string;
}> => {
  const res = await fetch(`/api/llm/providers/${encodeURIComponent(providerId)}/models/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ modelId })
  });
  const data = await res.json().catch(() => ({ ok: false, status: 'fail', latencyMs: 0, modelId, error: 'Failed to test model' }));
  return data;
};

export const removeSettingsProviderModel = async (providerId: string, modelId: string) => {
  const res = await fetch(`/api/llm/providers/${encodeURIComponent(providerId)}/models`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ modelId })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error(data.message || data.error || 'Failed to remove model');
  return data;
};

export interface CreateCustomProviderPayload {
  id?: string;
  name: string;
  description?: string;
  baseUrl: string;
  format: 'openai' | 'anthropic' | 'ollama';
  apiKey?: string;
  requiresKey?: boolean;
  authMethod?: AuthMethod;
  authHeaderName?: string;
  customHeaders?: Record<string, string>;
  timeoutMs?: number;
  docsUrl?: string;
  signupUrl?: string;
  endpoints?: ProviderEndpointOverrides;
  supportsDiscovery?: boolean;
  initialModel?: string | {
    modelId: string;
    displayName?: string;
    description?: string;
    contextWindow?: number;
    maxOutputTokens?: number;
    capabilities?: ModelCapabilities;
    isDefault?: boolean;
  };
}

export const createCustomProvider = async (payload: CreateCustomProviderPayload) => {
  const res = await fetch('/api/settings/custom-providers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error(data.message || data.error || 'Failed to create custom provider');
  return data;
};

export interface UpdateCustomProviderPayload {
  name?: string;
  description?: string;
  baseUrl?: string;
  format?: 'openai' | 'anthropic' | 'ollama';
  apiKey?: string;
  clearKey?: boolean;
  requiresKey?: boolean;
  authMethod?: AuthMethod;
  authHeaderName?: string;
  customHeaders?: Record<string, string>;
  clearSecretHeaders?: boolean;
  timeoutMs?: number | null;
  docsUrl?: string;
  signupUrl?: string;
  endpoints?: ProviderEndpointOverrides;
  supportsDiscovery?: boolean;
  defaultModelId?: string;
}

export const updateCustomProvider = async (
  providerId: string,
  patch: UpdateCustomProviderPayload
) => {
  const res = await fetch(`/api/settings/custom-providers/${encodeURIComponent(providerId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error(data.message || data.error || 'Failed to update custom provider');
  return data;
};

export const deleteCustomProvider = async (providerId: string) => {
  const res = await fetch(`/api/settings/custom-providers/${encodeURIComponent(providerId)}`, {
    method: 'DELETE'
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error(data.message || data.error || 'Failed to delete custom provider');
  return data;
};

export const streamDeepResearch = async (
  query: string,
  modelId: string,
  endpoint: string,
  apiKey: string,
  onChunk: (chunk: string) => void,
  onSources: (sources: any[], isPartial?: boolean) => void,
  onProgress: (event: any) => void,
  onResearchEvent: (event: any) => void,
  onComplete: () => void,
  onError: (error: Error) => void,
  signal?: AbortSignal,
  onReasoningChunk?: (reasoning: string) => void,
  onResetStream?: () => void,
  minPagesPerRound: number = 0,
  sessionMeta?: { sessionId?: string; sessionTitle?: string; turnKey?: string },
  onProgressLedger?: (entry: ProgressLedgerEntry) => void,
  onFunnelStats?: (stats: ResearchFunnelStats) => void
) => {
  let hadStreamedContent = false;
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (apiKey && apiKey.trim()) {
      headers['Authorization'] = `Bearer ${apiKey.trim()}`;
    }

    const payload: Record<string, any> = {
      query,
      model: modelId,
      ...(minPagesPerRound > 0 ? { minPagesPerRound: Math.floor(minPagesPerRound) } : {})
    };
    if (endpoint && !endpoint.startsWith('/')) {
      payload.endpoint = endpoint;
    }
    if (sessionMeta?.sessionId) {
      payload.sessionId = sessionMeta.sessionId;
    }
    if (sessionMeta?.sessionTitle) {
      payload.sessionTitle = sessionMeta.sessionTitle;
    }
    if (sessionMeta?.turnKey) {
      payload.turnKey = sessionMeta.turnKey;
    }

    const response = await fetch('/api/deep-research', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => response.statusText || 'Deep Research failed');
      throw parseErrorPayload(errText, response.status);
    }

    if (!response.body) {
      throw new Error('No response body received');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let done = false;
    let buffer = '';

    while (!done) {
      if (signal?.aborted) {
        reader.cancel();
        throw new Error('Aborted by user');
      }

      const { value, done: doneReading } = await reader.read();
      done = doneReading;
      const chunkValue = decoder.decode(value, { stream: true });
      
      buffer += chunkValue;
      const lines = buffer.split('\n');
      buffer = lines.pop() || ''; 

      for (const line of lines) {
        if (!line.trim()) continue;
        
        let json: any = null;
        try {
          json = JSON.parse(line);
        } catch {
          continue;
        }

        if (json.type === 'ping') {
          continue;
        } else if (json.type === 'reset_stream') {
          if (onResetStream) onResetStream();
          continue;
        } else if (json.type === 'error') {
          throw new ProviderApiError(json.error || 'Deep Research encountered an error', {
            code: json.code,
            providerId: json.providerId,
            providerName: json.providerName
          });
        } else if (json.type === 'sources') {
          hadStreamedContent = true;
          onSources(json.data, Boolean(json.isPartial));
        } else if (json.type === 'progress') {
          hadStreamedContent = true;
          onProgress(json.data);
        } else if (json.type === 'research_step' || json.type === 'research_step_update') {
          hadStreamedContent = true;
          onResearchEvent(json);
        } else if (json.type === 'progress_ledger') {
          hadStreamedContent = true;
          if (onProgressLedger && json.data) onProgressLedger(json.data);
        } else if (json.type === 'funnel_stats') {
          hadStreamedContent = true;
          if (onFunnelStats && json.data) onFunnelStats(json.data);
        } else {
          const rChunk = json.message?.reasoning || json.choices?.[0]?.delta?.reasoning || json.choices?.[0]?.delta?.reasoning_content || json.choices?.[0]?.message?.reasoning;
          if (rChunk && onReasoningChunk) {
            hadStreamedContent = true;
            onReasoningChunk(rChunk);
          }
          if (json.message && json.message.content) {
            hadStreamedContent = true;
            onChunk(json.message.content);
          } else if (json.choices && json.choices[0]?.delta?.content) {
            hadStreamedContent = true;
            onChunk(json.choices[0].delta.content);
          } else if (json.response) {
            hadStreamedContent = true;
            onChunk(json.response);
          }
        }
        
        if (json.done || json.finish_reason) {
          done = true;
        }
      }
    }

    if (buffer.trim()) {
      let json: any = null;
      try {
        json = JSON.parse(buffer);
      } catch {}
      if (json && json.type !== 'ping') {
        if (json.type === 'reset_stream') {
          if (onResetStream) onResetStream();
        } else if (json.type === 'error') {
          throw new ProviderApiError(json.error || 'Deep Research failed', {
            code: json.code,
            providerId: json.providerId,
            providerName: json.providerName
          });
        } else if (json.type === 'sources') {
          onSources(json.data, Boolean(json.isPartial));
        } else if (json.type === 'progress') {
          onProgress(json.data);
        } else if (json.type === 'research_step' || json.type === 'research_step_update') {
          onResearchEvent(json);
        } else if (json.type === 'progress_ledger') {
          if (onProgressLedger && json.data) onProgressLedger(json.data);
        } else if (json.type === 'funnel_stats') {
          if (onFunnelStats && json.data) onFunnelStats(json.data);
        } else {
          const rChunk = json.message?.reasoning || json.message?.thinking || json.choices?.[0]?.delta?.reasoning || json.choices?.[0]?.delta?.reasoning_content || json.choices?.[0]?.message?.reasoning || json.choices?.[0]?.message?.reasoning_content;
          if (rChunk && onReasoningChunk) {
            hadStreamedContent = true;
            onReasoningChunk(rChunk);
          }
          const cChunk = json.message?.content ?? json.choices?.[0]?.delta?.content ?? json.choices?.[0]?.message?.content ?? json.response;
          if (cChunk) {
            hadStreamedContent = true;
            onChunk(cChunk);
          }
        }
      }
    }

    onComplete();
  } catch (error: any) {
    if (error.message === 'Aborted by user' || error.name === 'AbortError' || signal?.aborted) {
      onComplete();
      return;
    }
    console.error('Deep Research Error:', error);
    onError(normalizeStreamClientError(error, hadStreamedContent));
  }
};

export const streamChatResponse = async (
  messages: Message[],
  modelId: string,
  endpoint: string,
  apiKey: string,
  onChunk: (chunk: string) => void,
  onComplete: () => void,
  onError: (error: Error) => void,
  signal?: AbortSignal,
  onReasoningChunk?: (reasoning: string) => void,
  sessionMeta?: { sessionId?: string; sessionTitle?: string; turnKey?: string },
  modelLimits?: { contextWindow?: number; maxOutputTokens?: number },
  onResetStream?: () => void
) => {
  let hadStreamedContent = false;
  try {
    const apiMessages = messages.map(m => ({
      role: m.role,
      content: m.content
    }));

    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (apiKey && apiKey.trim()) {
      headers['Authorization'] = `Bearer ${apiKey.trim()}`;
    }

    const targetUrl = '/api/chat';
    const requestPayload: Record<string, any> = {
      model: modelId,
      messages: apiMessages,
      stream: true,
      temperature: 0.7,
      top_p: 0.9,
      options: {
        temperature: 0.7,
        top_k: 40,
        top_p: 0.9
      }
    };

    if (endpoint && !endpoint.startsWith('/')) {
      requestPayload.endpoint = endpoint;
    }
    if (sessionMeta?.sessionId) {
      requestPayload.sessionId = sessionMeta.sessionId;
    }
    if (sessionMeta?.sessionTitle) {
      requestPayload.sessionTitle = sessionMeta.sessionTitle;
    }
    if (sessionMeta?.turnKey) {
      requestPayload.turnKey = sessionMeta.turnKey;
    }
    if (typeof modelLimits?.maxOutputTokens === 'number' && Number.isFinite(modelLimits.maxOutputTokens) && modelLimits.maxOutputTokens > 0) {
      requestPayload.maxOutputTokens = Math.floor(modelLimits.maxOutputTokens);
    }
    if (typeof modelLimits?.contextWindow === 'number' && Number.isFinite(modelLimits.contextWindow) && modelLimits.contextWindow > 0) {
      requestPayload.contextWindow = Math.floor(modelLimits.contextWindow);
    }

    let response: Response | undefined;
    let lastError: Error | undefined;
    const MAX_RETRIES = 2;

    for (let i = 0; i < MAX_RETRIES; i++) {
      if (signal?.aborted) {
        throw new Error('Aborted by user');
      }

      try {
        response = await fetch(targetUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify(requestPayload),
          signal
        });

        if (response && response.ok) {
          break;
        }

        if (response && [503, 502, 504].includes(response.status)) {
          const errorText = await response.text().catch(() => '');
          lastError = parseErrorPayload(errorText || `Server busy (Status ${response.status})`, response.status);
          if (i < MAX_RETRIES - 1) {
            await delay(1200 * (i + 1));
            continue;
          }
        } else if (response) {
          const errorText = await response.text().catch(() => response?.statusText || 'Unknown error');
          throw parseErrorPayload(errorText, response.status);
        }
      } catch (e: any) {
        if (e.name === 'AbortError' || e instanceof ProviderApiError) throw e;
        lastError = e;
        if (i < MAX_RETRIES - 1) {
          await delay(1000 * (i + 1));
          continue;
        }
      }
    }

    if (!response || !response.ok) {
      throw lastError || new Error('Unable to connect to the server after multiple attempts.');
    }

    if (!response.body) {
      throw new Error('No response body received');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let done = false;
    let buffer = '';

    while (!done) {
      if (signal?.aborted) {
        reader.cancel();
        throw new Error('Aborted by user');
      }

      const { value, done: doneReading } = await reader.read();
      done = doneReading;
      const chunkValue = decoder.decode(value, { stream: true });
      
      buffer += chunkValue;
      const lines = buffer.split('\n');
      buffer = lines.pop() || ''; 

      for (const line of lines) {
        if (!line.trim()) continue;
        
        let json: any = null;
        try {
          json = JSON.parse(line);
        } catch {
          continue;
        }

        if (json.type === 'ping') {
          continue;
        }
        if (json.type === 'reset_stream') {
          hadStreamedContent = false;
          if (onResetStream) onResetStream();
          continue;
        }
        if (json.type === 'error') {
          throw new ProviderApiError(json.error || 'Provider stream error', {
            code: json.code,
            providerId: json.providerId,
            providerName: json.providerName
          });
        }

        const rChunk = json.message?.reasoning || json.choices?.[0]?.delta?.reasoning || json.choices?.[0]?.delta?.reasoning_content || json.choices?.[0]?.message?.reasoning;
        if (rChunk && onReasoningChunk) {
          hadStreamedContent = true;
          onReasoningChunk(rChunk);
        }

        if (json.message && json.message.content) {
          hadStreamedContent = true;
          onChunk(json.message.content);
        } else if (json.choices && json.choices[0]?.delta?.content) {
          hadStreamedContent = true;
          onChunk(json.choices[0].delta.content);
        } else if (json.response) {
          hadStreamedContent = true;
          onChunk(json.response);
        }
        
        if (json.done || json.finish_reason) {
          done = true;
        }
      }
    }

    if (buffer.trim()) {
      let json: any = null;
      try {
        json = JSON.parse(buffer);
      } catch {}
      if (json && json.type !== 'ping') {
        if (json.type === 'error') {
          throw new ProviderApiError(json.error || 'Provider stream error', {
            code: json.code,
            providerId: json.providerId,
            providerName: json.providerName
          });
        }
        const rChunk = json.message?.reasoning || json.message?.thinking || json.choices?.[0]?.delta?.reasoning || json.choices?.[0]?.delta?.reasoning_content || json.choices?.[0]?.message?.reasoning || json.choices?.[0]?.message?.reasoning_content;
        if (rChunk && onReasoningChunk) {
          hadStreamedContent = true;
          onReasoningChunk(rChunk);
        }
        const cChunk = json.message?.content ?? json.choices?.[0]?.delta?.content ?? json.choices?.[0]?.message?.content ?? json.response;
        if (cChunk) {
          hadStreamedContent = true;
          onChunk(cChunk);
        }
      }
    }

    onComplete();
  } catch (error: any) {
    if (error.message === 'Aborted by user' || error.name === 'AbortError' || signal?.aborted) {
      onComplete();
      return;
    }
    console.error('API Error:', error);
    onError(normalizeStreamClientError(error, hadStreamedContent));
  }
};