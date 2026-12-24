import fetch from 'node-fetch';
import net from 'node:net';
import { FREELMM_CATALOG_PROVIDERS, CatalogProviderEntry } from './freellmCatalogData';
import { storageDb, StoredCustomModelRecord } from './storageDb';
import {
  classifyProviderFailure,
  FailureClass,
  getProviderCapability,
  OperationType,
  ProviderCapabilityProfile,
  providerScheduler,
} from './providerScheduler';
import {
  AdapterProviderContext,
  AuthMethod,
  ModelCapabilities,
  NormalizedDiscoveredModel,
  ProviderEndpointOverrides,
  SupportedProtocol,
  getProviderAdapter,
  isSensitiveHeaderName,
  isSupportedProtocol,
  listSupportedProtocols,
  maskHeadersForClient,
  sanitizeCustomHeaders,
  sanitizeEndpointOverrides,
  sanitizeMessagesArray,
  splitNonSecretHeaders,
} from './providerAdapters';

import { validateUrlSyntaxWithPolicy } from './security/urlGuard';
import { secretVault } from './security/secretVault';
import { ToolCallAssembler } from './agent/toolCallAssembler';
import { extractPromptToolCalls } from './agent/promptToolProtocol';
import type {
  ModelToolCapability,
  ModelToolCapabilityDetail,
  StructuredStreamChunk,
  ToolChoice,
  ToolDefinition,
} from '../src/types';

export type { SupportedProtocol, AuthMethod, ModelCapabilities, ProviderEndpointOverrides };
export { listSupportedProtocols, isSupportedProtocol };

export function validateExternalProviderUrl(
  rawUrl: string,
  options: { allowLoopback?: boolean } = {}
): { ok: boolean; normalized?: string; error?: string } {
  const res = validateUrlSyntaxWithPolicy(rawUrl, {
    policy: options.allowLoopback ? 'local_inference' : 'external_provider',
    allowLoopback: options.allowLoopback,
  });
  return {
    ok: res.ok,
    ...(res.normalized ? { normalized: res.normalized } : {}),
    ...(res.error ? { error: res.error } : {}),
  };
}

export function validateOptionalHttpUrl(rawUrl?: string): { ok: boolean; normalized?: string; error?: string } {
  if (rawUrl === undefined || rawUrl === null) return { ok: true, normalized: undefined };
  const trimmed = String(rawUrl).trim();
  if (!trimmed) return { ok: true, normalized: '' };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid URL syntax' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// URLs are allowed' };
  }
  return { ok: true, normalized: parsed.toString() };
}

if (typeof (net as any).setDefaultAutoSelectFamilyAttemptTimeout === 'function') {
  try {
    const current = (net as any).getDefaultAutoSelectFamilyAttemptTimeout?.() ?? 250;
    if (current < 1500) {
      (net as any).setDefaultAutoSelectFamilyAttemptTimeout(2000);
    }
  } catch {}
}

function isTimeoutAbortSignal(signal?: AbortSignal): boolean {
  if (!signal?.aborted) return false;
  const reasonStr = String((signal as any)?.reason ?? '').toLowerCase();
  return reasonStr.includes('timeout');
}

function createSignalAbortError(signal?: AbortSignal): Error {
  if (isTimeoutAbortSignal(signal)) {
    const timeoutErr: any = new Error('Request timed out');
    timeoutErr.failureClass = 'REQUEST_TIMEOUT' as FailureClass;
    return timeoutErr;
  }
  return new Error('Aborted by user');
}

export function sanitizeMessagesForJson(messages: any[]): any[] {
  return sanitizeMessagesArray(messages);
}

export interface ModelDescriptor {
  id: string;
  modelId?: string;
  displayName?: string;
  name: string;
  providerId: string;
  providerName: string;
  contextWindow?: number;
  maxOutputTokens?: number;
  inputCapabilities?: string[];
  outputCapabilities?: string[];
  capabilities?: ModelCapabilities;
  toolCapability?: ModelToolCapability;
  metadata?: Record<string, string | number | boolean>;
  description?: string;
  isKeyless?: boolean;
  isCustom?: boolean;
  isEnabled?: boolean;
  isDefault?: boolean;
  source?: 'manual' | 'discovered' | 'builtin';
  discoveryStatus?: 'available' | 'missing_from_discovery';
  category?: 'general' | 'code' | 'reasoning' | 'vision';
}

export interface ModelHealthEntry {
  ok: boolean;
  latencyMs: number;
  error?: string;
  preview?: string;
  checkedAt?: string;
}

export interface ProviderRegionPreset {
  id: string;
  labelAr: string;
  labelEn: string;
  baseUrl: string;
}

export interface ProviderDescriptor {
  id: string;
  name: string;
  description?: string;
  tierLabel: string;
  category: 'keyless' | 'key_optional' | 'key_required';
  catalogScope?: 'free_hub' | 'official_settings' | 'both' | 'custom_settings';
  signupUrl: string;
  docsUrl?: string;
  messagesEndpoint?: string;
  allowEndpointOverride?: boolean;
  regionPresets?: ProviderRegionPreset[];
  isUserCustomProvider?: boolean;
  keyHint?: string;
  baseUrl: string;
  format: 'openai' | 'anthropic' | 'ollama' | 'gemini' | 'aihorde';
  authMethod?: AuthMethod;
  authHeaderName?: string;
  customHeaders?: Record<string, string>;
  timeoutMs?: number;
  endpoints?: ProviderEndpointOverrides;
  supportsDiscovery?: boolean;
  defaultModelId?: string;
  supportedEndpointFields?: Array<'modelsPath' | 'chatPath' | 'responsesPath' | 'messagesPath'>;
  keyEnvVar: string;
  key: string;
  isEnabled: boolean;
  status: 'healthy' | 'degraded' | 'fail' | 'not_configured';
  latencyMs: number;
  lastChecked?: string;
  lastError?: string | null;
  modelsSyncedAt?: string;
  modelHealth?: Record<string, ModelHealthEntry>;
  models: ModelDescriptor[];
}

export interface CallLogEntry {
  id: string;
  timestamp: string;
  client: string;
  provider: string;
  model: string;
  status: 'success' | 'error';
  latencyMs: number;
  tokensIn: number;
  tokensOut: number;
  clientIp: string;
  errorMsg?: string | null;
  fallbackChain?: Array<{ step: number; provider: string; status: 'ok' | 'fail'; note?: string }>;
}

export interface SystemLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  source: string;
  message: string;
}

export interface BenchmarkResult {
  id: string;
  name: string;
  status: string;
  latencyMs: number;
  note: string;
  modelTested?: string;
  responsePreview?: string;
  errorDetail?: string;
  testedModels?: number;
  healthyModels?: number;
  modelHealth?: Record<string, ModelHealthEntry>;
}

function isLikelyChatModel(slug: string): boolean {
  const s = slug.toLowerCase();
  if (!s) return false;
  const excludePatterns = [
    'embed', 'embedding', 'bge-', 'rerank', 'whisper', 'tts', 'nvr-tts',
    'stable-diffusion', 'dall-e', 'imagen', 'veo', 'lyria', 'flux',
    '-image', 'gpt-image', 'kling-', 'seedance-', 'audio', 'speech',
    'moderation', 'guard', 'deplot', 'kosmos', 'robotics'
  ];
  return !excludePatterns.some(pat => s.includes(pat));
}

export function extractHttpErrorMessage(rawText: string, statusText?: string, maxLen = 240): string {
  const trimmed = String(rawText || '').trim();
  if (trimmed) {
    try {
      const parsed = JSON.parse(trimmed);
      const item = Array.isArray(parsed) ? parsed[0] : parsed;
      const msg =
        item?.error?.message ||
        (typeof item?.error === 'string' ? item.error : '') ||
        item?.detail ||
        item?.message ||
        '';
      if (typeof msg === 'string' && msg.trim()) {
        return msg.trim().slice(0, maxLen);
      }
    } catch {}
    return trimmed.slice(0, maxLen);
  }
  return (statusText || '').trim() || 'Empty error response';
}

export class LLMRouterEngine {
  private providers: Map<string, ProviderDescriptor> = new Map();
  private secretCustomHeaders: Map<string, Record<string, string>> = new Map();
  private zhipuGlobalKeys: Set<string> = new Set();
  private verifiedToolProbeCache: Map<
    string,
    {
      verified: boolean;
      mode: 'native' | 'engine_prompt_tools';
      toolName: string;
      reason: string;
      cachedAt: number;
    }
  > = new Map();
  private callLogs: CallLogEntry[] = [];
  private systemLogs: SystemLogEntry[] = [];
  private logIdCounter = 1;
  private callIdCounter = 1;
  private readonly allowLoopbackCustom: boolean;
  private ollamaRuntimeGetter:
    | (() => { ollamaApiKey: string; ollamaEndpoint: string; ollamaLocalEndpoint: string })
    | null = null;

  constructor(options: { allowLoopbackCustom?: boolean } = {}) {
    this.allowLoopbackCustom = Boolean(options.allowLoopbackCustom);
    this.initializeProviders();
  }

  public configureOllamaRuntime(
    getter: () => { ollamaApiKey: string; ollamaEndpoint: string; ollamaLocalEndpoint: string }
  ): void {
    this.ollamaRuntimeGetter = getter;
  }

  private initializeProviders() {
    // STRICT PRODUCTION SECURITY: NEVER auto-load developer/host process.env API keys.
    // Key-required providers ALWAYS start unconfigured until the user enters their own key at runtime.
    for (const entry of FREELMM_CATALOG_PROVIDERS as CatalogProviderEntry[]) {
      const isGemini = entry.id === 'gemini';
      this.providers.set(entry.id, {
        ...entry,
        catalogScope: isGemini ? 'both' : 'free_hub',
        ...(isGemini
          ? {
              keyEnvVar: 'GEMINI_API_KEY',
              docsUrl: 'https://ai.google.dev/gemini-api/docs/openai',
            }
          : {}),
        key: '',
        modelHealth: {},
        models: entry.models.map(m => ({ ...m }))
      });
    }

    const savedDashscopeBase = storageDb.getAppEndpoint('provider_base_url:dashscope');
    const officialBuiltIns: ProviderDescriptor[] = [
      {
        id: 'openai',
        name: 'OpenAI',
        tierLabel: 'Official API Key',
        category: 'key_required',
        catalogScope: 'official_settings',
        signupUrl: 'https://platform.openai.com/api-keys',
        docsUrl: 'https://developers.openai.com/api/docs',
        keyHint: 'sk-...',
        baseUrl: 'https://api.openai.com/v1',
        format: 'openai',
        keyEnvVar: 'OPENAI_API_KEY',
        key: '',
        isEnabled: false,
        status: 'not_configured',
        latencyMs: 0,
        modelHealth: {},
        models: [
          { id: 'openai/gpt-4o', name: 'gpt-4o', providerId: 'openai', providerName: 'OpenAI', description: 'GPT-4o (OpenAI)' },
          { id: 'openai/gpt-4o-mini', name: 'gpt-4o-mini', providerId: 'openai', providerName: 'OpenAI', description: 'GPT-4o Mini (OpenAI)' },
          { id: 'openai/gpt-4.1', name: 'gpt-4.1', providerId: 'openai', providerName: 'OpenAI', description: 'GPT-4.1 (OpenAI)' },
          { id: 'openai/gpt-4.1-mini', name: 'gpt-4.1-mini', providerId: 'openai', providerName: 'OpenAI', description: 'GPT-4.1 Mini (OpenAI)' },
          { id: 'openai/o3-mini', name: 'o3-mini', providerId: 'openai', providerName: 'OpenAI', description: 'o3-mini Reasoning (OpenAI)' },
        ]
      },
      {
        id: 'anthropic',
        name: 'Anthropic',
        tierLabel: 'Anthropic Messages API',
        category: 'key_required',
        catalogScope: 'official_settings',
        signupUrl: 'https://platform.claude.com/',
        docsUrl: 'https://platform.claude.com/docs/en/api/overview',
        messagesEndpoint: '/v1/messages',
        keyHint: 'sk-ant-...',
        baseUrl: 'https://api.anthropic.com',
        format: 'anthropic',
        keyEnvVar: 'ANTHROPIC_API_KEY',
        key: '',
        isEnabled: false,
        status: 'not_configured',
        latencyMs: 0,
        modelHealth: {},
        models: [
          { id: 'anthropic/claude-sonnet-4-20250514', name: 'claude-sonnet-4-20250514', providerId: 'anthropic', providerName: 'Anthropic', description: 'Claude Sonnet 4 (Anthropic)' },
          { id: 'anthropic/claude-3-7-sonnet-20250219', name: 'claude-3-7-sonnet-20250219', providerId: 'anthropic', providerName: 'Anthropic', description: 'Claude 3.7 Sonnet (Anthropic)' },
          { id: 'anthropic/claude-3-5-haiku-20241022', name: 'claude-3-5-haiku-20241022', providerId: 'anthropic', providerName: 'Anthropic', description: 'Claude 3.5 Haiku (Anthropic)' },
        ]
      },
      {
        id: 'xai',
        name: 'xAI Grok',
        tierLabel: 'OpenAI Compatible API',
        category: 'key_required',
        catalogScope: 'official_settings',
        signupUrl: 'https://console.x.ai/',
        docsUrl: 'https://api.x.ai/docs/',
        keyHint: 'xai-...',
        baseUrl: 'https://api.x.ai/v1',
        format: 'openai',
        keyEnvVar: 'XAI_API_KEY',
        key: '',
        isEnabled: false,
        status: 'not_configured',
        latencyMs: 0,
        modelHealth: {},
        models: [
          { id: 'xai/grok-3', name: 'grok-3', providerId: 'xai', providerName: 'xAI Grok', description: 'Grok 3 (xAI)' },
          { id: 'xai/grok-3-mini', name: 'grok-3-mini', providerId: 'xai', providerName: 'xAI Grok', description: 'Grok 3 Mini (xAI)' },
          { id: 'xai/grok-2-latest', name: 'grok-2-latest', providerId: 'xai', providerName: 'xAI Grok', description: 'Grok 2 Latest (xAI)' },
        ]
      },
      {
        id: 'deepseek',
        name: 'DeepSeek',
        tierLabel: 'OpenAI Compatible API',
        category: 'key_required',
        catalogScope: 'official_settings',
        signupUrl: 'https://platform.deepseek.com/api_keys',
        docsUrl: 'https://api-docs.deepseek.com/',
        keyHint: 'sk-...',
        baseUrl: 'https://api.deepseek.com',
        format: 'openai',
        keyEnvVar: 'DEEPSEEK_API_KEY',
        key: '',
        isEnabled: false,
        status: 'not_configured',
        latencyMs: 0,
        modelHealth: {},
        models: [
          { id: 'deepseek/deepseek-chat', name: 'deepseek-chat', providerId: 'deepseek', providerName: 'DeepSeek', description: 'DeepSeek V3 Chat' },
          { id: 'deepseek/deepseek-reasoner', name: 'deepseek-reasoner', providerId: 'deepseek', providerName: 'DeepSeek', description: 'DeepSeek R1 Reasoner' },
        ]
      },
      {
        id: 'dashscope',
        name: 'Alibaba Qwen / DashScope',
        tierLabel: 'Regional OpenAI Compatible',
        category: 'key_required',
        catalogScope: 'official_settings',
        signupUrl: 'https://bailian.console.aliyun.com/',
        docsUrl: 'https://help.aliyun.com/en/model-studio/base-url',
        allowEndpointOverride: true,
        regionPresets: [
          {
            id: 'intl',
            labelAr: 'الدولي — سنغافورة (International)',
            labelEn: 'International (Singapore)',
            baseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1'
          },
          {
            id: 'us',
            labelAr: 'الولايات المتحدة — فرجينيا (US)',
            labelEn: 'United States (Virginia)',
            baseUrl: 'https://dashscope-us.aliyuncs.com/compatible-mode/v1'
          },
          {
            id: 'cn',
            labelAr: 'الصين — بكين (China Mainland)',
            labelEn: 'China Mainland (Beijing)',
            baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1'
          }
        ],
        keyHint: 'sk-...',
        baseUrl: savedDashscopeBase || 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
        format: 'openai',
        keyEnvVar: 'DASHSCOPE_API_KEY',
        key: '',
        isEnabled: false,
        status: 'not_configured',
        latencyMs: 0,
        modelHealth: {},
        models: [
          { id: 'dashscope/qwen-plus', name: 'qwen-plus', providerId: 'dashscope', providerName: 'Alibaba Qwen / DashScope', description: 'Qwen Plus (Alibaba DashScope)' },
          { id: 'dashscope/qwen-max', name: 'qwen-max', providerId: 'dashscope', providerName: 'Alibaba Qwen / DashScope', description: 'Qwen Max (Alibaba DashScope)' },
          { id: 'dashscope/qwen-turbo', name: 'qwen-turbo', providerId: 'dashscope', providerName: 'Alibaba Qwen / DashScope', description: 'Qwen Turbo (Alibaba DashScope)' },
          { id: 'dashscope/qwq-plus', name: 'qwq-plus', providerId: 'dashscope', providerName: 'Alibaba Qwen / DashScope', description: 'QwQ Plus Reasoning (Alibaba DashScope)' },
        ]
      }
    ];

    for (const official of officialBuiltIns) {
      this.providers.set(official.id, official);
    }

    // Rehydrate non-secret user-defined custom providers from SQLite (keys remain strictly runtime in-memory)
    try {
      const savedCustomProviders = storageDb.listCustomProviders();
      for (const rec of savedCustomProviders) {
        const adapterMeta = getProviderAdapter(rec.format).metadata;
        const safePersistedHeaders = splitNonSecretHeaders(sanitizeCustomHeaders(rec.customHeaders));
        this.providers.set(rec.id, {
          id: rec.id,
          name: rec.name,
          ...(rec.description ? { description: rec.description } : {}),
          tierLabel: adapterMeta.label,
          category: rec.requiresKey ? 'key_required' : 'key_optional',
          catalogScope: 'custom_settings',
          isUserCustomProvider: true,
          allowEndpointOverride: true,
          signupUrl: rec.signupUrl || '',
          ...(rec.docsUrl ? { docsUrl: rec.docsUrl } : {}),
          baseUrl: rec.baseUrl,
          format: rec.format,
          authMethod: rec.authMethod || (rec.requiresKey ? adapterMeta.defaultAuthMethod : 'none'),
          ...(rec.authHeaderName ? { authHeaderName: rec.authHeaderName } : {}),
          ...(Object.keys(safePersistedHeaders).length > 0 ? { customHeaders: safePersistedHeaders } : {}),
          ...(rec.timeoutMs ? { timeoutMs: rec.timeoutMs } : {}),
          ...(rec.endpoints ? { endpoints: rec.endpoints } : {}),
          supportsDiscovery: rec.supportsDiscovery !== false,
          ...(rec.defaultModelId ? { defaultModelId: rec.defaultModelId } : {}),
          supportedEndpointFields: adapterMeta.supportedEndpointFields,
          keyEnvVar: '',
          key: '',
          isEnabled: rec.isEnabled,
          status: rec.requiresKey ? 'not_configured' : 'healthy',
          latencyMs: 0,
          modelHealth: {},
          models: (rec.models || []).map((m) => {
            const rawModelId =
              String(m.modelId || m.name || (m.id.startsWith(`${rec.id}/`) ? m.id.slice(rec.id.length + 1) : m.id)).trim();
            return {
              id: `${rec.id}/${rawModelId}`,
              modelId: rawModelId,
              name: rawModelId,
              ...(m.displayName ? { displayName: m.displayName } : {}),
              providerId: rec.id,
              providerName: rec.name,
              isKeyless: !rec.requiresKey,
              isCustom: m.source !== 'discovered',
              isEnabled: m.isEnabled !== false,
              ...(m.isDefault ? { isDefault: true } : {}),
              source: m.source || 'manual',
              ...(m.discoveryStatus ? { discoveryStatus: m.discoveryStatus } : {}),
              ...(typeof m.contextWindow === 'number' ? { contextWindow: m.contextWindow } : {}),
              ...(typeof m.maxOutputTokens === 'number' ? { maxOutputTokens: m.maxOutputTokens } : {}),
              ...(Array.isArray(m.inputCapabilities) ? { inputCapabilities: m.inputCapabilities } : {}),
              ...(Array.isArray(m.outputCapabilities) ? { outputCapabilities: m.outputCapabilities } : {}),
              ...(m.capabilities ? { capabilities: m.capabilities } : {}),
              ...(m.metadata ? { metadata: m.metadata } : {}),
              ...(m.description ? { description: m.description } : {}),
            };
          }),
        });
      }
    } catch (e) {
      console.warn('Could not rehydrate custom providers:', e);
    }

    // Rehydrate ONLY user-entered API keys explicitly saved in secret_vault (never auto-load host process.env keys)
    try {
      for (const [pid, prov] of this.providers.entries()) {
        const stored = storageDb.getEncryptedSecret(`provider_key:${pid}`);
        if (!stored?.encryptedBlob) continue;
        try {
          const payload = JSON.parse(stored.encryptedBlob);
          const decrypted = secretVault.decrypt(payload).trim();
          if (decrypted.length > 3) {
            prov.key = decrypted;
            prov.isEnabled = true;
            prov.status = 'healthy';
            prov.lastError = null;
            secretVault.registerSensitiveValue(decrypted);
          }
        } catch {
          // Key could not be decrypted (e.g., ephemeral key rotated); leave unconfigured cleanly
        }
      }
    } catch {}

    const keylessNames = Array.from(this.providers.values())
      .filter(p => p.category === 'keyless' || p.category === 'key_optional')
      .map(p => p.name)
      .join(', ');

    this.addSystemLog(
      'info',
      'Router',
      `Initialized ${this.providers.size} providers (Active keyless: ${keylessNames}; key-required providers await user runtime keys).`
    );
  }

  public getSupportedProtocols() {
    return listSupportedProtocols();
  }

  private redactProviderError(rawMsg: string, provider: ProviderDescriptor): string {
    let out = secretVault.redactSecrets(String(rawMsg || ''));
    const secretsToScrub: string[] = [];
    if (provider.key && provider.key.length >= 4) secretsToScrub.push(provider.key);
    for (const val of Object.values(this.secretCustomHeaders.get(provider.id) || {})) {
      if (val && val.length >= 4) secretsToScrub.push(val);
    }
    for (const secret of secretsToScrub) {
      out = out.split(secret).join('[REDACTED]');
    }
    return out;
  }

  private getMergedHeadersForProvider(provider: ProviderDescriptor): Record<string, string> {
    return {
      ...(provider.customHeaders || {}),
      ...(this.secretCustomHeaders.get(provider.id) || {}),
    };
  }

  private toAdapterContext(provider: ProviderDescriptor): AdapterProviderContext {
    return {
      id: provider.id,
      name: provider.name,
      baseUrl: provider.baseUrl,
      format: provider.format,
      requiresKey: provider.category === 'key_required',
      authMethod: provider.authMethod,
      authHeaderName: provider.authHeaderName,
      apiKey: provider.key,
      customHeaders: this.getMergedHeadersForProvider(provider),
      endpoints: provider.endpoints,
      timeoutMs: provider.timeoutMs,
      supportsDiscovery: provider.supportsDiscovery,
    };
  }

  private normalizeProviderPrefix(prefix: string): string {
    const clean = (prefix || '').toLowerCase().trim();
    if (clean === 'google') return 'gemini';
    if (clean === 'grok') return 'xai';
    if (clean === 'qwen' || clean === 'alibaba') return 'dashscope';
    return clean;
  }

  private resolveModelDescriptor(provider: ProviderDescriptor, modelIdOrSlug: string): ModelDescriptor | undefined {
    const raw = String(modelIdOrSlug || '').trim();
    if (!raw) return undefined;
    const stripped = raw.toLowerCase().startsWith(`${provider.id.toLowerCase()}/`)
      ? raw.slice(provider.id.length + 1)
      : raw;
    return provider.models.find(
      (m) =>
        m.id === raw ||
        m.id.toLowerCase() === `${provider.id.toLowerCase()}/${stripped.toLowerCase()}` ||
        (m.modelId || m.name).toLowerCase() === stripped.toLowerCase() ||
        m.name.toLowerCase() === stripped.toLowerCase()
    );
  }

  private getRawUpstreamModelId(provider: ProviderDescriptor, modelIdOrSlug: string, matched?: ModelDescriptor): string {
    const found = matched || this.resolveModelDescriptor(provider, modelIdOrSlug);
    const resolved =
      found?.modelId && found.modelId.trim()
        ? found.modelId.trim()
        : found?.name && found.name.trim()
        ? found.name.trim()
        : (() => {
            const raw = String(modelIdOrSlug || '').trim();
            return raw.toLowerCase().startsWith(`${provider.id.toLowerCase()}/`)
              ? raw.slice(provider.id.length + 1)
              : raw;
          })();
    if (provider.id === 'pollinations' && !provider.key && resolved.toLowerCase() === 'openai-fast') {
      return 'openai';
    }
    return resolved;
  }

  public resolveProviderId(modelId: string): string | null {
    if (!modelId) return null;
    if (modelId.includes('/')) {
      const prefix = this.normalizeProviderPrefix(modelId.split('/')[0]);
      if (this.providers.has(prefix)) return prefix;
    }
    for (const p of this.providers.values()) {
      if (this.resolveModelDescriptor(p, modelId)) {
        return p.id;
      }
    }
    return null;
  }

  public getProviderCapability(providerOrModelId: string): ProviderCapabilityProfile {
    const resolved = this.resolveProviderId(providerOrModelId) || providerOrModelId;
    return getProviderCapability(resolved);
  }

  public isRouterModel(modelId: string): boolean {
    if (!modelId || !modelId.includes('/')) return false;
    const prefix = this.normalizeProviderPrefix(modelId.split('/')[0]);
    return this.providers.has(prefix);
  }

  public validateModelAccess(modelId: string): {
    ok: boolean;
    code?: string;
    providerId?: string;
    providerName?: string;
    message?: string;
  } {
    const [rawPrefix] = modelId.split('/');
    const prefix = this.normalizeProviderPrefix(rawPrefix || '');
    const provider = this.providers.get(prefix);
    if (!provider) {
      return { ok: false, code: 'UNKNOWN_PROVIDER', message: `Unknown provider for model "${modelId}".` };
    }
    if (provider.category === 'key_required' && provider.authMethod !== 'none' && !provider.key) {
      return {
        ok: false,
        code: 'MISSING_PROVIDER_KEY',
        providerId: provider.id,
        providerName: provider.name,
        message: `MISSING_PROVIDER_KEY:${provider.id}:${provider.name} — An API key for ${provider.name} is required to run "${modelId}".`
      };
    }
    if (!provider.isEnabled) {
      return {
        ok: false,
        code: 'PROVIDER_DISABLED',
        providerId: provider.id,
        providerName: provider.name,
        message: `${provider.name} is currently disabled. Enable it in Providers Settings to use "${modelId}".`
      };
    }
    const matched = this.resolveModelDescriptor(provider, modelId);
    if (matched && matched.isEnabled === false) {
      return {
        ok: false,
        code: 'MODEL_DISABLED',
        providerId: provider.id,
        providerName: provider.name,
        message: `Model "${matched.displayName || matched.name}" is currently disabled on ${provider.name}.`
      };
    }
    return { ok: true, providerId: provider.id, providerName: provider.name };
  }

  private resolveRequestConfig(provider: ProviderDescriptor): {
    endpointUrl: string;
    authHeader?: string;
    extraHeaders: Record<string, string>;
  } {
    const extraHeaders: Record<string, string> = this.getMergedHeadersForProvider(provider);

    if (provider.id === 'pollinations') {
      return {
        endpointUrl: 'https://text.pollinations.ai/openai',
        authHeader: provider.key ? `Bearer ${provider.key}` : undefined,
        extraHeaders
      };
    }

    if (provider.id === 'aihorde') {
      const token = provider.key && provider.key !== 'no-key' ? provider.key : '0000000000';
      return {
        endpointUrl: 'https://oai.aihorde.net/v1/chat/completions',
        authHeader: `Bearer ${token}`,
        extraHeaders
      };
    }

    if (provider.id === 'cloudflare') {
      const parts = provider.key.split(':');
      if (parts.length < 2 || !parts[0].trim() || !parts[1].trim()) {
        throw new Error('Cloudflare Workers AI requires key formatted as ACCOUNT_ID:API_TOKEN');
      }
      const accountId = parts[0].trim();
      const apiToken = parts.slice(1).join(':').trim();
      return {
        endpointUrl: `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1/chat/completions`,
        authHeader: `Bearer ${apiToken}`,
        extraHeaders
      };
    }

    if (provider.id === 'zhipu') {
      const base = this.zhipuGlobalKeys.has(provider.key)
        ? 'https://api.z.ai/api/paas/v4'
        : 'https://open.bigmodel.cn/api/paas/v4';
      return {
        endpointUrl: `${base}/chat/completions`,
        authHeader: provider.key ? `Bearer ${provider.key}` : undefined,
        extraHeaders
      };
    }

    const adapter = getProviderAdapter(provider.format);
    const built = adapter.buildChatRequest(this.toAdapterContext(provider), {
      rawModelId: 'probe',
      messages: [{ role: 'user', content: 'hi' }],
      stream: false,
      useResponsesApi: Boolean(provider.endpoints?.responsesPath && !provider.endpoints?.chatPath),
    });
    const { Authorization, authorization, 'Content-Type': _ct, 'Accept-Encoding': _ae, ...rest } = built.headers;
    return {
      endpointUrl: built.url,
      authHeader: Authorization || authorization,
      extraHeaders: rest,
    };
  }

  private mapProviderSummary(p: ProviderDescriptor): ProviderDescriptor {
    const adapterMeta = isSupportedProtocol(p.format) ? getProviderAdapter(p.format).metadata : undefined;
    const maskedHeaders = maskHeadersForClient(this.getMergedHeadersForProvider(p));
    return {
      ...p,
      key: p.key ? `${p.key.slice(0, 4)}...${p.key.slice(-4)}` : '',
      ...(Object.keys(maskedHeaders).length > 0 ? { customHeaders: maskedHeaders } : { customHeaders: undefined }),
      ...(adapterMeta && !p.supportedEndpointFields ? { supportedEndpointFields: adapterMeta.supportedEndpointFields } : {}),
      modelHealth: p.modelHealth ? { ...p.modelHealth } : {},
      models: p.models.map((m) => ({
        ...m,
        modelId: m.modelId || m.name,
        isEnabled: m.isEnabled !== false,
      })),
    };
  }

  public getProviders(scope: 'free_hub' | 'official_settings' | 'custom_settings' | 'all' = 'free_hub'): ProviderDescriptor[] {
    if (scope === 'official_settings') {
      const officialOrder = ['openai', 'anthropic', 'gemini', 'xai', 'deepseek', 'dashscope'];
      return officialOrder
        .map(id => this.providers.get(id))
        .filter((p): p is ProviderDescriptor => Boolean(p))
        .map(p => this.mapProviderSummary(p));
    }
    if (scope === 'custom_settings') {
      return Array.from(this.providers.values())
        .filter(p => p.catalogScope === 'custom_settings')
        .map(p => this.mapProviderSummary(p));
    }
    if (scope === 'all') {
      return Array.from(this.providers.values()).map(p => this.mapProviderSummary(p));
    }
    // free_hub: exclude official-only & user-custom settings entries, keeping Gemini (shared) & free catalog intact
    return Array.from(this.providers.values())
      .filter(p => !p.catalogScope || p.catalogScope === 'free_hub' || p.catalogScope === 'both')
      .map(p => this.mapProviderSummary(p));
  }

  public getModelToolCapabilityDetail(modelId: string): ModelToolCapabilityDetail {
    const raw = String(modelId || '').trim();
    if (!raw) {
      return {
        modelId: raw,
        providerId: '',
        capability: 'unverified',
        reason: 'No model selected.',
      };
    }

    const providerId = this.resolveProviderId(raw);
    if (!providerId) {
      const slug = raw.replace(/^ollama_(?:cloud|local)::/i, '').toLowerCase();
      if (/(?:embed|embedding|whisper|imagen|flux|tts|stable-diffusion)/i.test(slug)) {
        return {
          modelId: raw,
          providerId: 'ollama',
          capability: 'unsupported',
          reason: `Model "${slug}" is not a chat/tool-calling model.`,
        };
      }
      if (/(?:qwen3|qwen2\.5|llama3\.[1-3]|llama-?3\.[1-3]|mistral|gpt-oss|deepseek-v3|kimi|glm-4|command-r|devstral|gemma|phi-?4|nemotron|granite)/i.test(slug)) {
        return {
          modelId: raw,
          providerId: 'ollama',
          capability: 'verified',
          reason: 'Supports Ollama /api/chat native tool calling.',
        };
      }
      return {
        modelId: raw,
        providerId: 'ollama',
        capability: raw.startsWith('ollama_') ? 'verified' : 'unverified',
        reason: raw.startsWith('ollama_')
          ? 'Ollama chat endpoint supports native tool payloads when enabled by the loaded model.'
          : 'Tool calling capability could not be pre-verified statically.',
      };
    }

    const provider = this.providers.get(providerId);
    if (!provider) {
      return {
        modelId: raw,
        providerId,
        capability: 'unverified',
        reason: 'Provider configuration unavailable.',
      };
    }
    if (provider.id === 'aihorde' || provider.format === 'aihorde') {
      return {
        modelId: raw,
        providerId: provider.id,
        capability: 'unsupported',
        reason: 'AI Horde volunteer worker cluster does not support structured tool calling.',
      };
    }

    const desc = this.resolveModelDescriptor(provider, raw);
    if (desc?.capabilities?.tools === true) {
      return {
        modelId: raw,
        providerId: provider.id,
        capability: 'verified',
        reason: 'Explicitly advertises structured tool calling.',
      };
    }
    if (desc?.capabilities?.tools === false) {
      return {
        modelId: raw,
        providerId: provider.id,
        capability: 'unsupported',
        reason: 'Model metadata indicates structured tool calling is disabled.',
      };
    }

    const slug = (desc?.modelId || desc?.name || raw).toLowerCase();
    if (/(?:deepseek-reasoner|r1-distill|embed|embedding|whisper|imagen|flux|tts|guard|stable-diffusion)/i.test(slug)) {
      return {
        modelId: raw,
        providerId: provider.id,
        capability: 'unsupported',
        reason: 'Reasoning-only / media / safety-guard model does not support tool calling.',
      };
    }

    const verifiedToolProviders = new Set([
      'openai',
      'anthropic',
      'xai',
      'dashscope',
      'mistral',
      'groq',
      'openrouter',
      'gemini',
      'kilo',
      'cerebras',
      'cohere',
      'ovh',
      'nvidia',
    ]);
    if (verifiedToolProviders.has(provider.id)) {
      return {
        modelId: raw,
        providerId: provider.id,
        capability: 'verified',
        reason: `${provider.name} gateway supports OpenAI/Anthropic structured tool calling.`,
      };
    }

    if (provider.id === 'deepseek' && slug.includes('deepseek-chat')) {
      return {
        modelId: raw,
        providerId: provider.id,
        capability: 'verified',
        reason: 'DeepSeek Chat (V3) supports OpenAI function calling.',
      };
    }

    if (provider.isUserCustomProvider && (provider.format === 'openai' || provider.format === 'anthropic' || provider.format === 'ollama')) {
      return {
        modelId: raw,
        providerId: provider.id,
        capability: 'verified',
        reason: `Configured ${provider.format.toUpperCase()} endpoint passes native tools payload.`,
      };
    }

    if (/(?:qwen3|qwen2\.5|llama-?3\.[1-3]|mistral-small|mistral-large|gpt-4|gpt-oss|claude|nemotron|north-|kimi|glm-4|devstral)/i.test(slug)) {
      return {
        modelId: raw,
        providerId: provider.id,
        capability: 'verified',
        reason: 'Model family supports structured tool calling.',
      };
    }

    return {
      modelId: raw,
      providerId: provider.id,
      capability: 'unverified',
      reason: 'Tool calling capability depends on upstream gateway routing.',
    };
  }

  public getModelToolCapability(modelId: string): ModelToolCapability {
    return this.getModelToolCapabilityDetail(modelId).capability;
  }

  public getAllModels(): ModelDescriptor[] {
    const models: ModelDescriptor[] = [];
    for (const p of this.providers.values()) {
      if (p.isEnabled) {
        for (const m of p.models) {
          if (m.isEnabled === false) continue;
          const detail = this.getModelToolCapabilityDetail(m.id);
          models.push({
            ...m,
            modelId: m.modelId || m.name,
            toolCapability: detail.capability,
            isCustom: Boolean(m.isCustom || m.source === 'manual' || p.isUserCustomProvider),
            isEnabled: true,
            providerId: p.id,
            providerName: m.providerName || p.name
          });
        }
      }
    }
    return models;
  }

  private persistCustomProviderState(provider: ProviderDescriptor) {
    if (!provider.isUserCustomProvider) return;
    const safeHeaders = splitNonSecretHeaders(provider.customHeaders);
    const storedModels: StoredCustomModelRecord[] = provider.models.map((m) => ({
      id: m.id,
      modelId: m.modelId || m.name,
      name: m.modelId || m.name,
      ...(m.displayName ? { displayName: m.displayName } : {}),
      ...(m.description ? { description: m.description } : {}),
      isEnabled: m.isEnabled !== false,
      ...(m.isDefault ? { isDefault: true } : {}),
      source: m.source === 'discovered' ? 'discovered' : 'manual',
      ...(m.discoveryStatus ? { discoveryStatus: m.discoveryStatus } : {}),
      ...(typeof m.contextWindow === 'number' ? { contextWindow: m.contextWindow } : {}),
      ...(typeof m.maxOutputTokens === 'number' ? { maxOutputTokens: m.maxOutputTokens } : {}),
      ...(Array.isArray(m.inputCapabilities) ? { inputCapabilities: m.inputCapabilities } : {}),
      ...(Array.isArray(m.outputCapabilities) ? { outputCapabilities: m.outputCapabilities } : {}),
      ...(m.capabilities ? { capabilities: m.capabilities } : {}),
      ...(m.metadata ? { metadata: m.metadata } : {}),
    }));

    storageDb.upsertCustomProvider({
      id: provider.id,
      name: provider.name,
      ...(provider.description ? { description: provider.description } : {}),
      baseUrl: provider.baseUrl,
      format: provider.format === 'anthropic' || provider.format === 'ollama' ? provider.format : 'openai',
      requiresKey: provider.category === 'key_required',
      authMethod: provider.authMethod,
      ...(provider.authHeaderName ? { authHeaderName: provider.authHeaderName } : {}),
      ...(Object.keys(safeHeaders).length > 0 ? { customHeaders: safeHeaders } : {}),
      ...(typeof provider.timeoutMs === 'number' ? { timeoutMs: provider.timeoutMs } : {}),
      ...(provider.docsUrl ? { docsUrl: provider.docsUrl } : {}),
      ...(provider.signupUrl ? { signupUrl: provider.signupUrl } : {}),
      ...(provider.endpoints ? { endpoints: provider.endpoints } : {}),
      supportsDiscovery: provider.supportsDiscovery !== false,
      ...(provider.defaultModelId ? { defaultModelId: provider.defaultModelId } : {}),
      isEnabled: provider.isEnabled,
      models: storedModels,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  }

  public updateProviderBaseUrl(providerId: string, rawBaseUrl: string): { success: boolean; baseUrl?: string; message: string } {
    const provider = this.providers.get(providerId);
    if (!provider) {
      return { success: false, message: `Provider "${providerId}" not found` };
    }
    const validation = validateExternalProviderUrl(rawBaseUrl, { allowLoopback: this.allowLoopbackCustom });
    if (!validation.ok || !validation.normalized) {
      return { success: false, message: validation.error || 'Invalid endpoint URL' };
    }
    provider.baseUrl = validation.normalized;
    if (provider.isUserCustomProvider) {
      this.persistCustomProviderState(provider);
    } else {
      storageDb.setAppEndpoint(`provider_base_url:${provider.id}`, provider.baseUrl);
    }
    this.addSystemLog('info', provider.name, `Updated base endpoint to ${provider.baseUrl}`);
    return { success: true, baseUrl: provider.baseUrl, message: `Endpoint updated for ${provider.name}` };
  }

  public createCustomProvider(input: {
    id?: string;
    name: string;
    description?: string;
    baseUrl: string;
    format: string;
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
      inputCapabilities?: string[];
      outputCapabilities?: string[];
      capabilities?: ModelCapabilities;
    };
  }): { success: boolean; code?: string; provider?: ProviderDescriptor; message: string } {
    const cleanName = String(input.name || '').trim();
    if (!cleanName) {
      return { success: false, code: 'INVALID_NAME', message: 'Provider name is required' };
    }

    const rawFmt = String(input.format || 'openai').toLowerCase().trim();
    if (!isSupportedProtocol(rawFmt)) {
      return {
        success: false,
        code: 'UNSUPPORTED_PROTOCOL',
        message: `Unsupported protocol "${input.format}". Supported protocols: ${listSupportedProtocols().map((p) => p.protocol).join(', ')}.`,
      };
    }

    const validation = validateExternalProviderUrl(input.baseUrl, { allowLoopback: this.allowLoopbackCustom });
    if (!validation.ok || !validation.normalized) {
      return { success: false, code: 'INVALID_URL', message: validation.error || 'Invalid endpoint URL' };
    }

    const epValidation = sanitizeEndpointOverrides(input.endpoints);
    if (!epValidation.ok) {
      return { success: false, code: 'INVALID_ENDPOINT_OVERRIDE', message: epValidation.error || 'Invalid endpoint override' };
    }

    const docsValidation = validateOptionalHttpUrl(input.docsUrl);
    if (!docsValidation.ok) {
      return { success: false, code: 'INVALID_DOCS_URL', message: `Docs URL: ${docsValidation.error}` };
    }
    const signupValidation = validateOptionalHttpUrl(input.signupUrl);
    if (!signupValidation.ok) {
      return { success: false, code: 'INVALID_SIGNUP_URL', message: `API Key URL: ${signupValidation.error}` };
    }

    let id = '';
    if (typeof input.id === 'string' && input.id.trim()) {
      const requestedSlug = input.id
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48);
      if (!requestedSlug) {
        return { success: false, code: 'INVALID_PROVIDER_ID', message: 'Provider ID must contain alphanumeric characters' };
      }
      id = requestedSlug.startsWith('custom_') ? requestedSlug : `custom_${requestedSlug}`;
      if (this.providers.has(id)) {
        return { success: false, code: 'DUPLICATE_PROVIDER_ID', message: `Provider ID "${id}" already exists` };
      }
    } else {
      const slugBase = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'custom';
      id = `custom_${slugBase}`;
      let counter = 2;
      while (this.providers.has(id)) {
        id = `custom_${slugBase}_${counter++}`;
      }
    }

    const adapterMeta = getProviderAdapter(rawFmt).metadata;
    const cleanKey = String(input.apiKey || '').replace(/^(bearer\s*)+/ig, '').trim();
    const authMethod: AuthMethod =
      input.authMethod === 'bearer' || input.authMethod === 'x-api-key' || input.authMethod === 'custom_header' || input.authMethod === 'none'
        ? input.authMethod
        : input.requiresKey === false
        ? 'none'
        : adapterMeta.defaultAuthMethod;
    const requiresKey =
      authMethod === 'none'
        ? false
        : input.requiresKey !== undefined
        ? Boolean(input.requiresKey)
        : cleanKey.length > 0;

    if (authMethod === 'custom_header') {
      const hdr = String(input.authHeaderName || '').trim();
      if (!hdr || !/^[A-Za-z0-9\-_]+$/.test(hdr)) {
        return { success: false, code: 'INVALID_AUTH_HEADER', message: 'Valid custom auth header name is required for custom_header auth mode' };
      }
    }

    const sanitizedHeaders = sanitizeCustomHeaders(input.customHeaders);
    const nonSecretHeaders = splitNonSecretHeaders(sanitizedHeaders);
    const secretHeaders: Record<string, string> = {};
    for (const [k, v] of Object.entries(sanitizedHeaders)) {
      if (isSensitiveHeaderName(k)) secretHeaders[k] = v;
    }
    if (Object.keys(secretHeaders).length > 0) {
      this.secretCustomHeaders.set(id, secretHeaders);
    }

    const timeoutMs =
      typeof input.timeoutMs === 'number' && Number.isFinite(input.timeoutMs) && input.timeoutMs > 0
        ? Math.min(600000, Math.max(1000, Math.round(input.timeoutMs)))
        : undefined;

    const models: ModelDescriptor[] = [];
    let defaultModelId: string | undefined;
    if (input.initialModel) {
      const mObj =
        typeof input.initialModel === 'string'
          ? { modelId: input.initialModel }
          : input.initialModel;
      let mSlug = String(mObj.modelId || '').trim();
      if (mSlug.toLowerCase().startsWith(`${id.toLowerCase()}/`)) {
        mSlug = mSlug.slice(id.length + 1);
      }
      if (mSlug) {
        const fullId = `${id}/${mSlug}`;
        defaultModelId = fullId;
        models.push({
          id: fullId,
          modelId: mSlug,
          name: mSlug,
          ...(mObj.displayName?.trim() ? { displayName: mObj.displayName.trim() } : {}),
          providerId: id,
          providerName: cleanName,
          isKeyless: !requiresKey,
          isCustom: true,
          isEnabled: true,
          isDefault: true,
          source: 'manual',
          ...(typeof mObj.contextWindow === 'number' && mObj.contextWindow > 0 ? { contextWindow: Math.round(mObj.contextWindow) } : {}),
          ...(typeof mObj.maxOutputTokens === 'number' && mObj.maxOutputTokens > 0 ? { maxOutputTokens: Math.round(mObj.maxOutputTokens) } : {}),
          ...(Array.isArray(mObj.inputCapabilities) && mObj.inputCapabilities.length > 0 ? { inputCapabilities: mObj.inputCapabilities } : {}),
          ...(Array.isArray(mObj.outputCapabilities) && mObj.outputCapabilities.length > 0 ? { outputCapabilities: mObj.outputCapabilities } : {}),
          ...(this.sanitizeCapabilities(mObj.capabilities) ? { capabilities: this.sanitizeCapabilities(mObj.capabilities) } : {}),
          ...(mObj.description?.trim() ? { description: mObj.description.trim() } : {}),
        });
      }
    }

    const descriptor: ProviderDescriptor = {
      id,
      name: cleanName,
      ...(typeof input.description === 'string' && input.description.trim() ? { description: input.description.trim() } : {}),
      tierLabel: adapterMeta.label,
      category: requiresKey ? 'key_required' : 'key_optional',
      catalogScope: 'custom_settings',
      isUserCustomProvider: true,
      allowEndpointOverride: true,
      signupUrl: signupValidation.normalized || '',
      ...(docsValidation.normalized ? { docsUrl: docsValidation.normalized } : {}),
      baseUrl: validation.normalized,
      format: rawFmt,
      authMethod,
      ...(authMethod === 'custom_header' && input.authHeaderName ? { authHeaderName: input.authHeaderName.trim() } : {}),
      ...(Object.keys(nonSecretHeaders).length > 0 ? { customHeaders: nonSecretHeaders } : {}),
      ...(timeoutMs ? { timeoutMs } : {}),
      ...(epValidation.normalized && Object.keys(epValidation.normalized).length > 0 ? { endpoints: epValidation.normalized } : {}),
      supportsDiscovery: input.supportsDiscovery !== undefined ? Boolean(input.supportsDiscovery) : adapterMeta.supportsModelsDiscovery,
      ...(defaultModelId ? { defaultModelId } : {}),
      supportedEndpointFields: adapterMeta.supportedEndpointFields,
      keyEnvVar: '',
      key: cleanKey,
      isEnabled: true,
      status: cleanKey.length > 0 || !requiresKey ? 'healthy' : 'not_configured',
      latencyMs: 0,
      modelHealth: {},
      models,
    };

    if (cleanKey.length > 3) {
      secretVault.registerSensitiveValue(cleanKey);
    }
    for (const val of Object.values(secretHeaders)) {
      secretVault.registerSensitiveValue(val);
    }
    this.providers.set(id, descriptor);
    this.persistCustomProviderState(descriptor);
    this.addSystemLog('info', cleanName, `Created custom provider (${rawFmt}) at ${descriptor.baseUrl}`);
    return { success: true, provider: this.mapProviderSummary(descriptor), message: `Created custom provider "${cleanName}"` };
  }

  public updateCustomProvider(
    providerId: string,
    patch: {
      name?: string;
      description?: string;
      baseUrl?: string;
      format?: string;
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
  ): { success: boolean; code?: string; provider?: ProviderDescriptor; message: string } {
    const provider = this.providers.get(providerId);
    if (!provider || !provider.isUserCustomProvider) {
      return { success: false, code: 'NOT_FOUND', message: 'Custom provider not found' };
    }
    if (typeof patch.name === 'string') {
      const cleanName = patch.name.trim();
      if (!cleanName) return { success: false, code: 'INVALID_NAME', message: 'Provider name cannot be empty' };
      provider.name = cleanName;
      provider.models = provider.models.map(m => ({ ...m, providerName: provider.name }));
    }
    if (typeof patch.description === 'string') {
      provider.description = patch.description.trim() || undefined;
    }
    if (typeof patch.baseUrl === 'string' && patch.baseUrl.trim()) {
      const validation = validateExternalProviderUrl(patch.baseUrl, { allowLoopback: this.allowLoopbackCustom });
      if (!validation.ok || !validation.normalized) {
        return { success: false, code: 'INVALID_URL', message: validation.error || 'Invalid endpoint URL' };
      }
      provider.baseUrl = validation.normalized;
    }
    if (typeof patch.format === 'string') {
      const rawFmt = patch.format.toLowerCase().trim();
      if (!isSupportedProtocol(rawFmt)) {
        return { success: false, code: 'UNSUPPORTED_PROTOCOL', message: `Unsupported protocol "${patch.format}"` };
      }
      const adapterMeta = getProviderAdapter(rawFmt).metadata;
      provider.format = rawFmt;
      provider.tierLabel = adapterMeta.label;
      provider.supportedEndpointFields = adapterMeta.supportedEndpointFields;
    }
    if (patch.endpoints !== undefined) {
      const epValidation = sanitizeEndpointOverrides(patch.endpoints);
      if (!epValidation.ok) {
        return { success: false, code: 'INVALID_ENDPOINT_OVERRIDE', message: epValidation.error || 'Invalid endpoint override' };
      }
      provider.endpoints = epValidation.normalized && Object.keys(epValidation.normalized).length > 0
        ? epValidation.normalized
        : undefined;
    }
    if (patch.docsUrl !== undefined) {
      const docsCheck = validateOptionalHttpUrl(patch.docsUrl);
      if (!docsCheck.ok) return { success: false, code: 'INVALID_DOCS_URL', message: `Docs URL: ${docsCheck.error}` };
      provider.docsUrl = docsCheck.normalized || undefined;
    }
    if (patch.signupUrl !== undefined) {
      const signupCheck = validateOptionalHttpUrl(patch.signupUrl);
      if (!signupCheck.ok) return { success: false, code: 'INVALID_SIGNUP_URL', message: `API Key URL: ${signupCheck.error}` };
      provider.signupUrl = signupCheck.normalized || '';
    }
    if (patch.authMethod !== undefined) {
      if (patch.authMethod === 'custom_header') {
        const hdrName = String(patch.authHeaderName ?? provider.authHeaderName ?? '').trim();
        if (!hdrName || !/^[A-Za-z0-9\-_]+$/.test(hdrName)) {
          return { success: false, code: 'INVALID_AUTH_HEADER', message: 'Valid custom auth header name is required' };
        }
        provider.authHeaderName = hdrName;
      }
      provider.authMethod = patch.authMethod;
      if (patch.authMethod === 'none') {
        provider.category = 'key_optional';
      }
    } else if (typeof patch.authHeaderName === 'string') {
      const hdrName = patch.authHeaderName.trim();
      if (hdrName && !/^[A-Za-z0-9\-_]+$/.test(hdrName)) {
        return { success: false, code: 'INVALID_AUTH_HEADER', message: 'Invalid header name syntax' };
      }
      provider.authHeaderName = hdrName || undefined;
    }
    if (typeof patch.requiresKey === 'boolean') {
      provider.category = patch.requiresKey ? 'key_required' : 'key_optional';
      if (!patch.requiresKey && !provider.isEnabled) {
        provider.isEnabled = true;
        provider.status = 'healthy';
      }
      if (patch.requiresKey && !provider.key) {
        provider.isEnabled = false;
        provider.status = 'not_configured';
      }
    }
    if (patch.clearSecretHeaders) {
      this.secretCustomHeaders.delete(providerId);
    }
    if (patch.customHeaders !== undefined) {
      const sanitized = sanitizeCustomHeaders(patch.customHeaders);
      const nonSecret = splitNonSecretHeaders(sanitized);
      const secret: Record<string, string> = {};
      for (const [k, v] of Object.entries(sanitized)) {
        if (isSensitiveHeaderName(k)) secret[k] = v;
      }
      provider.customHeaders = Object.keys(nonSecret).length > 0 ? nonSecret : undefined;
      if (Object.keys(secret).length > 0) {
        this.secretCustomHeaders.set(providerId, secret);
      } else if (patch.clearSecretHeaders) {
        this.secretCustomHeaders.delete(providerId);
      }
    }
    if (patch.timeoutMs === null) {
      provider.timeoutMs = undefined;
    } else if (typeof patch.timeoutMs === 'number' && Number.isFinite(patch.timeoutMs) && patch.timeoutMs > 0) {
      provider.timeoutMs = Math.min(600000, Math.max(1000, Math.round(patch.timeoutMs)));
    }
    if (typeof patch.supportsDiscovery === 'boolean') {
      provider.supportsDiscovery = patch.supportsDiscovery;
    }
    if (typeof patch.defaultModelId === 'string') {
      const defTarget = patch.defaultModelId.trim();
      if (!defTarget) {
        provider.defaultModelId = undefined;
        provider.models = provider.models.map((m) => ({ ...m, isDefault: false }));
      } else {
        const matched = this.resolveModelDescriptor(provider, defTarget);
        if (matched) {
          provider.defaultModelId = matched.id;
          provider.models = provider.models.map((m) => ({ ...m, isDefault: m.id === matched.id }));
        }
      }
    }
    if (patch.clearKey) {
      secretVault.unregisterSensitiveValue(provider.key);
      provider.key = '';
      if (provider.category === 'key_required') {
        provider.isEnabled = false;
        provider.status = 'not_configured';
      }
    } else if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) {
      secretVault.unregisterSensitiveValue(provider.key);
      provider.key = patch.apiKey.replace(/^(bearer\s*)+/ig, '').trim();
      secretVault.registerSensitiveValue(provider.key);
      provider.isEnabled = true;
      provider.status = 'healthy';
      provider.lastError = null;
    }
    this.persistCustomProviderState(provider);
    this.addSystemLog('info', provider.name, `Updated custom provider configuration.`);
    return { success: true, provider: this.mapProviderSummary(provider), message: `Updated ${provider.name}` };
  }

  public deleteCustomProvider(providerId: string): { success: boolean; message: string } {
    const provider = this.providers.get(providerId);
    if (!provider || !provider.isUserCustomProvider) {
      return { success: false, message: 'Custom provider not found' };
    }
    secretVault.unregisterSensitiveValue(provider.key);
    this.providers.delete(providerId);
    this.secretCustomHeaders.delete(providerId);
    storageDb.deleteCustomProvider(providerId);
    this.addSystemLog('info', provider.name, `Deleted custom provider`);
    return { success: true, message: `Deleted ${provider.name}` };
  }

  public setProviderKey(providerId: string, rawKey: string): { success: boolean; message: string } {
    const provider = this.providers.get(providerId);
    if (!provider) {
      return { success: false, message: `Provider "${providerId}" not found` };
    }
    const cleanKey = rawKey.replace(/^(bearer\s*)+/ig, '').trim();
    if (providerId === 'cloudflare' && cleanKey.length > 0 && !cleanKey.includes(':')) {
      return { success: false, message: 'Cloudflare requires ACCOUNT_ID:API_TOKEN format' };
    }
    secretVault.unregisterSensitiveValue(provider.key);
    provider.key = cleanKey;
    if (cleanKey.length > 3) {
      secretVault.registerSensitiveValue(cleanKey);
      provider.isEnabled = true;
      provider.status = 'healthy';
      provider.lastError = null;
      if (providerId === 'zhipu') {
        this.zhipuGlobalKeys.delete(cleanKey);
      }
      try {
        storageDb.upsertEncryptedSecret(
          `provider_key:${providerId}`,
          JSON.stringify(secretVault.encrypt(cleanKey)),
          secretVault.persistenceMode
        );
      } catch {}
      this.addSystemLog('info', provider.name, `API key saved (${cleanKey.slice(0, 4)}...${cleanKey.slice(-4)})`);
    } else if (provider.category === 'key_required') {
      provider.isEnabled = false;
      provider.status = 'not_configured';
      provider.lastError = null;
      try {
        storageDb.deleteEncryptedSecret(`provider_key:${providerId}`);
      } catch {}
      this.addSystemLog('info', provider.name, `API key cleared; provider set to not_configured.`);
    } else {
      provider.lastError = null;
      try {
        storageDb.deleteEncryptedSecret(`provider_key:${providerId}`);
      } catch {}
      this.addSystemLog('info', provider.name, `Optional token cleared; running keyless.`);
    }
    if (provider.isUserCustomProvider) {
      this.persistCustomProviderState(provider);
    }
    return { success: true, message: cleanKey.length > 3 ? `Key updated for ${provider.name}` : `Key cleared for ${provider.name}` };
  }

  public toggleProvider(providerId: string, enabled: boolean): { success: boolean } {
    const provider = this.providers.get(providerId);
    if (provider) {
      provider.isEnabled = enabled;
      if (provider.isUserCustomProvider) {
        this.persistCustomProviderState(provider);
      }
      this.addSystemLog('info', provider.name, `Provider ${enabled ? 'enabled' : 'disabled'}`);
      return { success: true };
    }
    return { success: false };
  }

  public addCustomProviderModel(
    providerId: string,
    modelInput: string | {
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
    },
    legacyDescription?: string
  ): { success: boolean; code?: string; model?: ModelDescriptor; message: string } {
    const provider = this.providers.get(providerId);
    if (!provider) {
      return { success: false, code: 'PROVIDER_NOT_FOUND', message: `Provider "${providerId}" not found` };
    }

    const payload = typeof modelInput === 'string'
      ? { modelId: modelInput, description: legacyDescription }
      : (modelInput || { modelId: '' });

    let slug = String(payload.modelId || '').trim();
    if (!slug) {
      return { success: false, code: 'EMPTY_MODEL_ID', message: 'Model identifier cannot be empty' };
    }
    if (slug.toLowerCase().startsWith(`${provider.id.toLowerCase()}/`)) {
      slug = slug.slice(provider.id.length + 1).trim();
    }
    if (!slug) {
      return { success: false, code: 'EMPTY_MODEL_ID', message: 'Model identifier cannot be empty' };
    }
    const fullId = `${provider.id}/${slug}`;
    const existing = provider.models.find(
      (m) => m.id.toLowerCase() === fullId.toLowerCase() || (m.modelId || m.name).toLowerCase() === slug.toLowerCase()
    );
    if (existing) {
      return {
        success: false,
        code: 'DUPLICATE_MODEL',
        model: existing,
        message: `Model "${slug}" already exists under ${provider.name}`,
      };
    }

    const isDefault = Boolean(payload.isDefault);
    if (isDefault) {
      provider.defaultModelId = fullId;
      provider.models = provider.models.map((m) => ({ ...m, isDefault: false }));
    }

    const newModel: ModelDescriptor = {
      id: fullId,
      modelId: slug,
      name: slug,
      ...(payload.displayName?.trim() ? { displayName: payload.displayName.trim() } : {}),
      providerId: provider.id,
      providerName: provider.name,
      isKeyless: provider.category === 'keyless' || provider.category === 'key_optional',
      isCustom: true,
      isEnabled: payload.isEnabled !== undefined ? Boolean(payload.isEnabled) : true,
      ...(isDefault ? { isDefault: true } : {}),
      source: 'manual',
      ...(typeof payload.contextWindow === 'number' && payload.contextWindow > 0 ? { contextWindow: Math.round(payload.contextWindow) } : {}),
      ...(typeof payload.maxOutputTokens === 'number' && payload.maxOutputTokens > 0 ? { maxOutputTokens: Math.round(payload.maxOutputTokens) } : {}),
      ...(Array.isArray(payload.inputCapabilities) && payload.inputCapabilities.length > 0 ? { inputCapabilities: payload.inputCapabilities } : {}),
      ...(Array.isArray(payload.outputCapabilities) && payload.outputCapabilities.length > 0 ? { outputCapabilities: payload.outputCapabilities } : {}),
      ...(this.sanitizeCapabilities(payload.capabilities) ? { capabilities: this.sanitizeCapabilities(payload.capabilities) } : {}),
      ...(payload.description?.trim() ? { description: payload.description.trim() } : {}),
    };

    provider.models.unshift(newModel);
    if (provider.isUserCustomProvider) {
      this.persistCustomProviderState(provider);
    }
    this.addSystemLog('info', provider.name, `Added model: ${slug}`);
    return { success: true, model: newModel, message: `Added ${slug} to ${provider.name}` };
  }

  private sanitizeCapabilities(raw: any): ModelCapabilities | undefined {
    if (!raw || typeof raw !== 'object') return undefined;
    const nextCaps: ModelCapabilities = {};
    if (typeof raw.streaming === 'boolean') nextCaps.streaming = raw.streaming;
    if (typeof raw.tools === 'boolean') {
      nextCaps.tools = raw.tools;
    } else if (typeof raw.toolCalling === 'boolean') {
      nextCaps.tools = raw.toolCalling;
    }
    if (typeof raw.vision === 'boolean') nextCaps.vision = raw.vision;
    if (typeof raw.reasoning === 'boolean') nextCaps.reasoning = raw.reasoning;
    if (typeof raw.jsonMode === 'boolean') nextCaps.jsonMode = raw.jsonMode;
    return Object.keys(nextCaps).length > 0 ? nextCaps : undefined;
  }

  public updateProviderModel(
    providerId: string,
    targetModelIdOrSlug: string,
    patch: {
      modelId?: string;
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
  ): { success: boolean; code?: string; model?: ModelDescriptor; message: string } {
    const provider = this.providers.get(providerId);
    if (!provider) {
      return { success: false, code: 'PROVIDER_NOT_FOUND', message: `Provider "${providerId}" not found` };
    }
    const idx = provider.models.findIndex((m) => {
      const targetLower = String(targetModelIdOrSlug || '').trim().toLowerCase();
      return (
        m.id.toLowerCase() === targetLower ||
        m.id.toLowerCase() === `${provider.id.toLowerCase()}/${targetLower}` ||
        (m.modelId || m.name).toLowerCase() === targetLower
      );
    });
    if (idx < 0) {
      return { success: false, code: 'MODEL_NOT_FOUND', message: `Model not found on ${provider.name}` };
    }

    const current = { ...provider.models[idx] };
    const previousId = current.id;

    // Rename upstream modelId only if explicitly provided and changed
    if (typeof patch.modelId === 'string') {
      let nextSlug = patch.modelId.trim();
      if (nextSlug.toLowerCase().startsWith(`${provider.id.toLowerCase()}/`)) {
        nextSlug = nextSlug.slice(provider.id.length + 1).trim();
      }
      if (!nextSlug) {
        return { success: false, code: 'EMPTY_MODEL_ID', message: 'Model identifier cannot be empty' };
      }
      const nextFullId = `${provider.id}/${nextSlug}`;
      const conflict = provider.models.some(
        (m, i) => i !== idx && (m.id.toLowerCase() === nextFullId.toLowerCase() || (m.modelId || m.name).toLowerCase() === nextSlug.toLowerCase())
      );
      if (conflict) {
        return { success: false, code: 'DUPLICATE_MODEL', message: `Model "${nextSlug}" already exists` };
      }
      current.id = nextFullId;
      current.modelId = nextSlug;
      current.name = nextSlug;
      if (provider.modelHealth && provider.modelHealth[previousId]) {
        provider.modelHealth[nextFullId] = provider.modelHealth[previousId];
        delete provider.modelHealth[previousId];
      }
      if (provider.defaultModelId === previousId) {
        provider.defaultModelId = nextFullId;
      }
    }

    if (patch.displayName === null) {
      delete current.displayName;
    } else if (typeof patch.displayName === 'string') {
      const cleanDisp = patch.displayName.trim();
      if (cleanDisp) current.displayName = cleanDisp;
      else delete current.displayName;
    }

    if (patch.description === null) {
      delete current.description;
    } else if (typeof patch.description === 'string') {
      const cleanDesc = patch.description.trim();
      if (cleanDesc) current.description = cleanDesc;
      else delete current.description;
    }

    if (typeof patch.isEnabled === 'boolean') {
      current.isEnabled = patch.isEnabled;
    }

    if (typeof patch.isDefault === 'boolean') {
      if (patch.isDefault) {
        provider.defaultModelId = current.id;
        provider.models = provider.models.map((m, i) => (i === idx ? m : { ...m, isDefault: false }));
        current.isDefault = true;
      } else {
        current.isDefault = false;
        if (provider.defaultModelId === current.id) {
          provider.defaultModelId = undefined;
        }
      }
    }

    if (patch.contextWindow === null) {
      delete current.contextWindow;
    } else if (typeof patch.contextWindow === 'number' && Number.isFinite(patch.contextWindow) && patch.contextWindow > 0) {
      current.contextWindow = Math.round(patch.contextWindow);
    }

    if (patch.maxOutputTokens === null) {
      delete current.maxOutputTokens;
    } else if (typeof patch.maxOutputTokens === 'number' && Number.isFinite(patch.maxOutputTokens) && patch.maxOutputTokens > 0) {
      current.maxOutputTokens = Math.round(patch.maxOutputTokens);
    }

    if (patch.inputCapabilities === null) {
      delete current.inputCapabilities;
    } else if (Array.isArray(patch.inputCapabilities)) {
      const cleanCaps = patch.inputCapabilities.map((s) => String(s).trim()).filter(Boolean);
      if (cleanCaps.length > 0) current.inputCapabilities = cleanCaps;
      else delete current.inputCapabilities;
    }

    if (patch.outputCapabilities === null) {
      delete current.outputCapabilities;
    } else if (Array.isArray(patch.outputCapabilities)) {
      const cleanCaps = patch.outputCapabilities.map((s) => String(s).trim()).filter(Boolean);
      if (cleanCaps.length > 0) current.outputCapabilities = cleanCaps;
      else delete current.outputCapabilities;
    }

    if (patch.capabilities === null) {
      delete current.capabilities;
    } else if (patch.capabilities && typeof patch.capabilities === 'object') {
      const nextCaps = this.sanitizeCapabilities(patch.capabilities);
      if (nextCaps) current.capabilities = nextCaps;
      else delete current.capabilities;
    }

    provider.models[idx] = current;
    if (provider.isUserCustomProvider) {
      this.persistCustomProviderState(provider);
    }
    this.addSystemLog('info', provider.name, `Updated model: ${current.modelId || current.name}`);
    return { success: true, model: current, message: `Updated ${current.displayName || current.name}` };
  }

  public removeCustomProviderModel(providerId: string, modelIdOrSlug: string): { success: boolean; message: string } {
    const provider = this.providers.get(providerId);
    if (!provider) {
      return { success: false, message: `Provider "${providerId}" not found` };
    }
    const targetFullId = modelIdOrSlug.startsWith(`${provider.id}/`) ? modelIdOrSlug : `${provider.id}/${modelIdOrSlug}`;
    const before = provider.models.length;
    provider.models = provider.models.filter(
      (m) => m.id !== targetFullId && m.name !== modelIdOrSlug && m.modelId !== modelIdOrSlug
    );
    if (provider.models.length < before) {
      if (provider.modelHealth) {
        delete provider.modelHealth[targetFullId];
        delete provider.modelHealth[modelIdOrSlug];
      }
      if (provider.defaultModelId === targetFullId) {
        provider.defaultModelId = undefined;
      }
      if (provider.isUserCustomProvider) {
        this.persistCustomProviderState(provider);
      }
      this.addSystemLog('info', provider.name, `Removed model: ${modelIdOrSlug}`);
      return { success: true, message: `Removed model from ${provider.name}` };
    }
    return { success: false, message: `Model not found on ${provider.name}` };
  }

  /**
   * Queries live discovery endpoint for a provider and merges discovered models safely without wiping manual models or customized user config.
   */
  public async refreshProviderModels(providerId: string): Promise<{
    success: boolean;
    models: ModelDescriptor[];
    addedCount: number;
    missingCount?: number;
    message: string;
  }> {
    const provider = this.providers.get(providerId);
    if (!provider) {
      return { success: false, models: [], addedCount: 0, message: `Provider "${providerId}" not found` };
    }
    if (provider.supportsDiscovery === false) {
      return {
        success: false,
        models: provider.models,
        addedCount: 0,
        message: `Live model discovery is disabled for ${provider.name}. Add models manually.`
      };
    }
    if (provider.category === 'key_required' && provider.authMethod !== 'none' && !provider.key) {
      return {
        success: false,
        models: provider.models,
        addedCount: 0,
        message: `Configure a ${provider.name} API key first to query live models.`
      };
    }

    const controller = new AbortController();
    const timeoutBudget = Math.min(30000, Math.max(5000, provider.timeoutMs || 14000));
    const timer = setTimeout(() => controller.abort(), timeoutBudget);

    try {
      let discoveredEntries: NormalizedDiscoveredModel[] = [];

      if (provider.id === 'gemini') {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(provider.key)}`,
          { signal: controller.signal }
        );
        if (!res.ok) {
          const txt = await res.text().catch(() => '');
          throw new Error(`HTTP ${res.status}: ${extractHttpErrorMessage(txt, res.statusText, 180)}`);
        }
        const json: any = await res.json();
        const modelsArr = Array.isArray(json.models) ? json.models : [];
        discoveredEntries = modelsArr
          .filter((m: any) =>
            Array.isArray(m.supportedGenerationMethods) &&
            m.supportedGenerationMethods.includes('generateContent')
          )
          .map((m: any): NormalizedDiscoveredModel => ({
            modelId: String(m.name || '').replace(/^models\//, ''),
            ...(typeof m.displayName === 'string' && m.displayName.trim() ? { displayName: m.displayName.trim() } : {}),
            ...(typeof m.description === 'string' && m.description.trim() ? { description: m.description.trim() } : {}),
            ...(typeof m.inputTokenLimit === 'number' && m.inputTokenLimit > 0 ? { contextWindow: m.inputTokenLimit } : {}),
            ...(typeof m.outputTokenLimit === 'number' && m.outputTokenLimit > 0 ? { maxOutputTokens: m.outputTokenLimit } : {}),
          }))
          .filter((m: NormalizedDiscoveredModel) => Boolean(m.modelId) && isLikelyChatModel(m.modelId));
      } else if (provider.id === 'pollinations') {
        const res = await fetch('https://gen.pollinations.ai/v1/models', { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json: any = await res.json();
        const arr = Array.isArray(json) ? json : (Array.isArray(json.data) ? json.data : []);
        for (const item of arr) {
          if (item?.id && (item?.category === 'text' || !item?.category)) {
            discoveredEntries.push({
              modelId: String(item.id),
              description: item.description || item.owned_by || 'Keyless Pollinations model'
            });
            if (Array.isArray(item.aliases)) {
              for (const al of item.aliases.slice(0, 2)) {
                discoveredEntries.push({ modelId: String(al), description: `Pollinations alias for ${item.id}` });
              }
            }
          }
        }
      } else if (provider.id === 'aihorde') {
        const token = provider.key && provider.key !== 'no-key' ? provider.key : '0000000000';
        const res = await fetch('https://oai.aihorde.net/v1/models', {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json: any = await res.json();
        const arr = Array.isArray(json.data) ? json.data : [];
        discoveredEntries = arr
          .map((m: any) => ({ modelId: String(m.id || ''), description: 'AI Horde community worker model' }))
          .filter((m: NormalizedDiscoveredModel) => Boolean(m.modelId));
      } else if (provider.id === 'cloudflare') {
        const parts = provider.key.split(':');
        if (parts.length < 2) throw new Error('Cloudflare key must be ACCOUNT_ID:API_TOKEN');
        const accountId = parts[0].trim();
        const apiToken = parts.slice(1).join(':').trim();
        const res = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/models/search?task=Text%20Generation&per_page=50`,
          {
            headers: { Authorization: `Bearer ${apiToken}` },
            signal: controller.signal
          }
        );
        if (!res.ok) {
          const txt = await res.text().catch(() => '');
          throw new Error(`HTTP ${res.status}: ${txt.slice(0, 140)}`);
        }
        const json: any = await res.json();
        const arr = Array.isArray(json.result) ? json.result : [];
        discoveredEntries = arr
          .map((m: any) => ({
            modelId: String(m.name || m.id || ''),
            description: m.description || 'Cloudflare Workers AI Text Generation'
          }))
          .filter((m: NormalizedDiscoveredModel) => Boolean(m.modelId) && isLikelyChatModel(m.modelId));
      } else {
        const adapter = getProviderAdapter(provider.format);
        const ctx = this.toAdapterContext(provider);
        const discReq = adapter.buildModelsDiscoveryRequest(ctx);
        if (!discReq) {
          throw new Error(`Model discovery is unavailable for ${provider.name}`);
        }

        let res = await fetch(discReq.url, { headers: discReq.headers, signal: controller.signal });

        if (provider.id === 'zhipu' && (res.status === 401 || res.status === 403) && provider.key) {
          const globalRes = await fetch('https://api.z.ai/api/paas/v4/models', {
            headers: discReq.headers,
            signal: controller.signal
          });
          if (globalRes.ok) {
            this.zhipuGlobalKeys.add(provider.key);
            res = globalRes;
          }
        }

        if (!res.ok && provider.id === 'deepseek') {
          const v1Res = await fetch('https://api.deepseek.com/v1/models', {
            headers: discReq.headers,
            signal: controller.signal
          });
          if (v1Res.ok) res = v1Res;
        }

        if (!res.ok) {
          const txt = await res.text().catch(() => '');
          throw new Error(`HTTP ${res.status}: ${txt.slice(0, 140)}`);
        }

        const rawJson = await res.json();
        const parsed = adapter.parseModelsDiscoveryResponse(rawJson, ctx);
        const rawArr = Array.isArray((rawJson as any)?.data) ? (rawJson as any).data : [];
        const rawById = new Map<string, any>(
          rawArr.map((item: any) => [String(item?.id || item?.name || '').trim().toLowerCase(), item])
        );

        discoveredEntries = parsed.filter((m) => {
          if (!m.modelId) return false;
          if (!provider.isUserCustomProvider && !isLikelyChatModel(m.modelId)) return false;
          if (provider.id === 'openrouter' || provider.id === 'kilo') {
            const raw = rawById.get(m.modelId.toLowerCase());
            const isFreeTag = m.modelId.includes(':free') || m.modelId.includes('/free') || m.modelId.endsWith('-free');
            const isZeroPrice = raw?.pricing && Number(raw.pricing.prompt) === 0 && Number(raw.pricing.completion) === 0;
            return isFreeTag || isZeroPrice;
          }
          return true;
        });
      }

      clearTimeout(timer);

      if (discoveredEntries.length === 0) {
        this.addSystemLog('warn', provider.name, 'Live models endpoint returned 0 models; keeping existing list.');
        return {
          success: true,
          models: provider.models,
          addedCount: 0,
          missingCount: 0,
          message: `Endpoint responded, but no models were returned. Existing models kept intact.`
        };
      }

      const existingBySlug = new Map<string, ModelDescriptor>();
      for (const existing of provider.models) {
        const key = (existing.modelId || existing.name).toLowerCase();
        existingBySlug.set(key, existing);
      }

      const seen = new Set<string>();
      const merged: ModelDescriptor[] = [];
      let newlyAdded = 0;

      for (const entry of discoveredEntries.slice(0, 150)) {
        const cleanSlug = entry.modelId.toLowerCase().startsWith(`${provider.id.toLowerCase()}/`)
          ? entry.modelId.slice(provider.id.length + 1)
          : entry.modelId;
        const slugKey = cleanSlug.toLowerCase();
        if (!cleanSlug || seen.has(slugKey)) continue;
        seen.add(slugKey);

        const prev = existingBySlug.get(slugKey);
        if (prev) {
          // Preserve all user edits (displayName, description, isEnabled, isDefault, custom capabilities)
          merged.push({
            ...prev,
            modelId: prev.modelId || cleanSlug,
            name: prev.name || cleanSlug,
            discoveryStatus: 'available',
            ...(prev.contextWindow === undefined && entry.contextWindow ? { contextWindow: entry.contextWindow } : {}),
            ...(prev.maxOutputTokens === undefined && entry.maxOutputTokens ? { maxOutputTokens: entry.maxOutputTokens } : {}),
            ...(prev.description === undefined && entry.description ? { description: entry.description } : {}),
            ...(!prev.displayName && entry.displayName ? { displayName: entry.displayName } : {}),
            ...(!prev.capabilities && entry.capabilities ? { capabilities: entry.capabilities } : {}),
            ...(entry.metadata ? { metadata: { ...(prev.metadata || {}), ...entry.metadata } } : {}),
          });
        } else {
          newlyAdded++;
          merged.push({
            id: `${provider.id}/${cleanSlug}`,
            modelId: cleanSlug,
            name: cleanSlug,
            ...(entry.displayName ? { displayName: entry.displayName } : {}),
            providerId: provider.id,
            providerName: provider.name,
            isKeyless: provider.category === 'keyless' || provider.category === 'key_optional',
            isEnabled: true,
            source: 'discovered',
            discoveryStatus: 'available',
            ...(entry.contextWindow ? { contextWindow: entry.contextWindow } : {}),
            ...(entry.maxOutputTokens ? { maxOutputTokens: entry.maxOutputTokens } : {}),
            ...(entry.capabilities ? { capabilities: entry.capabilities } : {}),
            ...(entry.metadata ? { metadata: entry.metadata } : {}),
            ...(entry.description ? { description: entry.description } : {}),
          });
        }
      }

      // Preserve ALL manual/builtin models and safely mark stale discovered models as missing_from_discovery
      let missingCount = 0;
      for (const prev of provider.models) {
        const slugKey = (prev.modelId || prev.name).toLowerCase();
        if (seen.has(slugKey)) continue;
        seen.add(slugKey);

        const isManualOrCustom = prev.source === 'manual' || Boolean(prev.isCustom);
        if (isManualOrCustom || prev.source === 'builtin') {
          merged.push(prev);
        } else {
          missingCount++;
          merged.push({
            ...prev,
            discoveryStatus: 'missing_from_discovery',
            isEnabled: false,
          });
        }
      }

      provider.models = merged;
      provider.modelsSyncedAt = new Date().toISOString();
      if (provider.isUserCustomProvider) {
        this.persistCustomProviderState(provider);
      }
      this.addSystemLog(
        'info',
        provider.name,
        `Synced ${merged.length} models (${newlyAdded} new${missingCount > 0 ? `, ${missingCount} missing from upstream` : ''}).`
      );

      return {
        success: true,
        models: merged,
        addedCount: newlyAdded,
        missingCount,
        message: `Synced ${merged.length} models from ${provider.name}${newlyAdded > 0 ? ` (+${newlyAdded} new)` : ''}.`
      };
    } catch (err: any) {
      clearTimeout(timer);
      const safeMsg = this.redactProviderError(
        err.name === 'AbortError' ? 'Timed out fetching /models' : String(err.message || 'Discovery failed'),
        provider
      );
      this.addSystemLog('warn', provider.name, `Model sync failed: ${safeMsg}`);
      return {
        success: false,
        models: provider.models,
        addedCount: 0,
        message: `Could not sync live models: ${safeMsg}`
      };
    }
  }

  private async probeModelOnce(
    provider: ProviderDescriptor,
    m: ModelDescriptor,
    benchTimeout: number
  ): Promise<{
    modelId: string;
    slug: string;
    ok: boolean;
    latencyMs: number;
    httpStatus?: number;
    retryAfterHeader?: string | null;
    preview?: string;
    error?: string;
  }> {
    const slot = await providerScheduler.acquireSlot(provider.id, 'benchmark');
    const rawSlug = this.getRawUpstreamModelId(provider, m.id, m);
    const start = Date.now();
    const controller = new AbortController();
    const effectiveTimeout = Math.min(30000, Math.max(2500, provider.timeoutMs || benchTimeout));
    const timer = setTimeout(() => controller.abort('Timeout'), effectiveTimeout);

    try {
      let targetUrl = '';
      let headers: Record<string, string> = {};
      let payloadObj: Record<string, any> = {};
      let apiMode: 'chat_completions' | 'responses' | 'anthropic_messages' | 'ollama_chat' = 'chat_completions';

      if (provider.id === 'pollinations' || provider.id === 'aihorde' || provider.id === 'cloudflare' || provider.id === 'zhipu') {
        const endpointConfig = this.resolveRequestConfig(provider);
        targetUrl = endpointConfig.endpointUrl;
        headers = { 'Content-Type': 'application/json', ...endpointConfig.extraHeaders };
        if (endpointConfig.authHeader) headers['Authorization'] = endpointConfig.authHeader;
        payloadObj = {
          model: rawSlug,
          messages: [{ role: 'user', content: 'Reply with OK' }],
          stream: false,
          max_tokens: provider.id === 'aihorde' ? 48 : 64,
          temperature: 0.1,
        };
      } else {
        const adapter = getProviderAdapter(provider.format);
        const built = adapter.buildChatRequest(this.toAdapterContext(provider), {
          rawModelId: rawSlug,
          messages: [{ role: 'user', content: 'Reply with OK' }],
          temperature: 0.1,
          maxTokens: provider.format === 'anthropic' ? 32 : 64,
          stream: false,
          useResponsesApi: Boolean(provider.endpoints?.responsesPath && !provider.endpoints?.chatPath),
        });
        targetUrl = built.url;
        headers = built.headers;
        payloadObj = built.body;
        apiMode = built.apiMode;
      }

      const payload = JSON.stringify(payloadObj);
      let res = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: payload,
        signal: controller.signal
      });

      if (provider.id === 'zhipu' && (res.status === 401 || res.status === 403) && provider.key && !this.zhipuGlobalKeys.has(provider.key)) {
        const globalRes = await fetch('https://api.z.ai/api/paas/v4/chat/completions', {
          method: 'POST',
          headers,
          body: payload,
          signal: controller.signal
        });
        if (globalRes.ok || (globalRes.status !== 401 && globalRes.status !== 403)) {
          this.zhipuGlobalKeys.add(provider.key);
          res = globalRes;
        }
      }

      let rawText = await res.text().catch(() => '');
      if (
        provider.id === 'pollinations' &&
        !res.ok &&
        payloadObj.model !== 'openai' &&
        /invalid model or alias|gpt-6-luna/i.test(rawText)
      ) {
        res = await fetch(targetUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({ ...payloadObj, model: 'openai', stream: false }),
          signal: controller.signal
        });
        rawText = await res.text().catch(() => '');
      }
      const retryAfterHeader = res.headers.get('retry-after');
      clearTimeout(timer);
      const latency = Date.now() - start;

      if (!res.ok) {
        let shortErr = extractHttpErrorMessage(rawText, res.statusText, 180);
        shortErr = this.redactProviderError(String(shortErr), provider);
        if (res.status === 429) {
          const classified = classifyProviderFailure({
            httpStatus: res.status,
            errorMessage: shortErr,
            retryAfterHeader,
            providerId: provider.id,
          });
          providerScheduler.markCooldown(provider.id, classified.cooldownMs, classified.cleanMessage, 'benchmark', 429);
        }
        return {
          modelId: m.id,
          slug: rawSlug,
          ok: false,
          latencyMs: latency,
          httpStatus: res.status,
          retryAfterHeader,
          error: `HTTP ${res.status}: ${shortErr.slice(0, 140)}`
        };
      }

      const adapter = getProviderAdapter(provider.format);
      const parsedOut = adapter.parseNonStreamResponse(rawText, apiMode);
      if (parsedOut.ok) {
        return { modelId: m.id, slug: rawSlug, ok: true, latencyMs: latency, httpStatus: res.status, preview: parsedOut.preview };
      }
      return {
        modelId: m.id,
        slug: rawSlug,
        ok: false,
        latencyMs: latency,
        httpStatus: res.status,
        error: 'Empty completion payload'
      };
    } catch (e: any) {
      clearTimeout(timer);
      const latency = Date.now() - start;
      const safeErr = this.redactProviderError(String(e?.message || 'Network error'), provider);
      return {
        modelId: m.id,
        slug: rawSlug,
        ok: false,
        latencyMs: latency,
        error: e?.name === 'AbortError' ? `Timeout (> ${Math.round(effectiveTimeout / 1000)}s)` : safeErr.slice(0, 140)
      };
    } finally {
      slot.release();
    }
  }

  public async testProviderModel(providerId: string, modelIdOrSlug: string): Promise<{
    ok: boolean;
    providerId: string;
    modelId: string;
    rawModelId: string;
    latencyMs: number;
    preview?: string;
    error?: string;
    status: 'healthy' | 'degraded' | 'fail' | 'not_configured';
  }> {
    const provider = this.providers.get(providerId);
    if (!provider) {
      return { ok: false, providerId, modelId: modelIdOrSlug, rawModelId: modelIdOrSlug, latencyMs: 0, error: 'Provider not found', status: 'fail' };
    }
    if (provider.category === 'key_required' && provider.authMethod !== 'none' && !provider.key) {
      return { ok: false, providerId, modelId: modelIdOrSlug, rawModelId: modelIdOrSlug, latencyMs: 0, error: 'API key not configured', status: 'not_configured' };
    }
    const matched = this.resolveModelDescriptor(provider, modelIdOrSlug) || {
      id: modelIdOrSlug.includes('/') ? modelIdOrSlug : `${provider.id}/${modelIdOrSlug}`,
      modelId: modelIdOrSlug.startsWith(`${provider.id}/`) ? modelIdOrSlug.slice(provider.id.length + 1) : modelIdOrSlug,
      name: modelIdOrSlug.startsWith(`${provider.id}/`) ? modelIdOrSlug.slice(provider.id.length + 1) : modelIdOrSlug,
      providerId: provider.id,
      providerName: provider.name,
    };

    const benchTimeout = provider.id === 'aihorde' ? 14000 : 12000;
    const res = await this.probeModelOnce(provider, matched, benchTimeout);
    if (!provider.modelHealth) provider.modelHealth = {};
    provider.modelHealth[matched.id] = {
      ok: res.ok,
      latencyMs: res.latencyMs,
      checkedAt: new Date().toISOString(),
      ...(res.error ? { error: res.error } : {}),
      ...(res.preview ? { preview: res.preview } : {}),
    };
    provider.lastChecked = new Date().toISOString();
    if (res.ok) {
      provider.status = 'healthy';
      provider.latencyMs = res.latencyMs;
      provider.lastError = null;
      this.addSystemLog('info', provider.name, `Model ${res.slug} OK (${res.latencyMs}ms)`);
    } else {
      if (res.httpStatus === 429) provider.status = 'degraded';
      else if (provider.status !== 'healthy') provider.status = 'fail';
      provider.lastError = res.error || 'Model check failed';
      this.addSystemLog('warn', provider.name, `Model ${res.slug} FAILED: ${res.error || 'Unknown error'}`);
    }

    return {
      ok: res.ok,
      providerId: provider.id,
      modelId: matched.id,
      rawModelId: res.slug,
      latencyMs: res.latencyMs,
      ...(res.preview ? { preview: res.preview } : {}),
      ...(res.error ? { error: res.error } : {}),
      status: provider.status,
    };
  }

  public async benchmarkProvider(providerId: string): Promise<BenchmarkResult> {
    const provider = this.providers.get(providerId);
    if (!provider) {
      return { id: providerId, name: providerId, status: 'fail', latencyMs: 0, note: 'Unknown provider', errorDetail: 'Unknown provider' };
    }

    if (provider.category === 'key_required' && provider.authMethod !== 'none' && !provider.key) {
      return { id: provider.id, name: provider.name, status: 'not_configured', latencyMs: 0, note: 'No API key set', errorDetail: 'No API key set' };
    }

    if (!provider.isEnabled) {
      return { id: provider.id, name: provider.name, status: 'fail', latencyMs: 0, note: 'Provider disabled', errorDetail: 'Provider disabled' };
    }

    const overallStart = Date.now();
    const benchTimeout = provider.id === 'aihorde' ? 14000 : 12000;
    const enabledModels = provider.models.filter((m) => m.isEnabled !== false);
    const candidates = enabledModels.length > 0
      ? [...enabledModels]
      : [{ id: `${provider.id}/default`, modelId: 'default', name: 'default', providerId: provider.id, providerName: provider.name }];

    // For AI Horde, pre-fetch active online worker models so healthy workers are prioritized first (never deleting offline models)
    if (provider.id === 'aihorde') {
      try {
        const token = provider.key && provider.key !== 'no-key' ? provider.key : '0000000000';
        const c = new AbortController();
        const t = setTimeout(() => c.abort(), 3000);
        const mRes = await fetch('https://oai.aihorde.net/v1/models', {
          headers: { Authorization: `Bearer ${token}` },
          signal: c.signal
        });
        clearTimeout(t);
        if (mRes.ok) {
          const mJson: any = await mRes.json();
          const activeSet = new Set(
            (Array.isArray(mJson.data) ? mJson.data : []).map((x: any) => String(x.id || '').toLowerCase())
          );
          if (activeSet.size > 0) {
            candidates.sort((a, b) => {
              const aOn = activeSet.has((a.modelId || a.name).toLowerCase()) ? 0 : 1;
              const bOn = activeSet.has((b.modelId || b.name).toLowerCase()) ? 0 : 1;
              return aOn - bOn;
            });
          }
        }
      } catch {}
    }

    try {
      this.resolveRequestConfig(provider);
    } catch (cfgErr: any) {
      const safeMsg = this.redactProviderError(String(cfgErr?.message || 'Configuration error'), provider);
      provider.status = 'fail';
      provider.lastChecked = new Date().toISOString();
      provider.lastError = safeMsg;
      return {
        id: provider.id,
        name: provider.name,
        status: 'fail',
        latencyMs: 0,
        note: safeMsg,
        errorDetail: safeMsg
      };
    }

    this.addSystemLog('info', provider.name, `Testing all ${candidates.length} model(s) concurrently...`);

    const cap = getProviderCapability(provider.id);
    const testSingleModel = async (m: ModelDescriptor) => {
      const first = await this.probeModelOnce(provider, m, benchTimeout);
      if (first.ok) return first;
      const classified = classifyProviderFailure({
        httpStatus: first.httpStatus,
        errorMessage: first.error,
        retryAfterHeader: first.retryAfterHeader,
        providerId: provider.id,
      });
      if (!classified.retryable) return first;
      if (classified.isCapacityOrCooldown) {
        await new Promise(r => setTimeout(r, Math.min(classified.cooldownMs, 3500)));
      } else {
        await new Promise(r => setTimeout(r, 650));
      }
      return this.probeModelOnce(provider, m, benchTimeout);
    };

    const CONCURRENCY = Math.max(1, Math.min(3, cap.maxConcurrency));
    const perModelResults: Array<Awaited<ReturnType<typeof testSingleModel>>> = [];
    for (let i = 0; i < candidates.length; i += CONCURRENCY) {
      const batch = candidates.slice(i, i + CONCURRENCY);
      const batchOut = await Promise.all(batch.map(m => testSingleModel(m)));
      perModelResults.push(...batchOut);
    }

    const checkedAt = new Date().toISOString();
    const healthMap: Record<string, ModelHealthEntry> = { ...(provider.modelHealth || {}) };
    for (const r of perModelResults) {
      healthMap[r.modelId] = {
        ok: r.ok,
        latencyMs: r.latencyMs,
        checkedAt,
        ...(r.error ? { error: r.error } : {}),
        ...(r.preview ? { preview: r.preview } : {})
      };
    }
    provider.modelHealth = healthMap;

    const healthyList = perModelResults.filter(r => r.ok).sort((a, b) => a.latencyMs - b.latencyMs);
    const totalLatency = Date.now() - overallStart;
    provider.lastChecked = checkedAt;

    if (healthyList.length > 0) {
      const fastest = healthyList[0];
      provider.status = 'healthy';
      provider.latencyMs = fastest.latencyMs;
      provider.lastError = null;
      const summaryLabel = `${healthyList.length}/${perModelResults.length} models OK`;
      const note = `Tested ${summaryLabel} · Fastest: ${fastest.slug} (${fastest.latencyMs}ms)`;
      this.addSystemLog('info', provider.name, `Test PASSED: ${note}`);
      return {
        id: provider.id,
        name: provider.name,
        status: 'healthy',
        latencyMs: fastest.latencyMs,
        note,
        modelTested: `${fastest.slug} (${summaryLabel})`,
        responsePreview: fastest.preview || 'OK',
        testedModels: perModelResults.length,
        healthyModels: healthyList.length,
        modelHealth: healthMap
      };
    }

    const isRateLimitedOnly = perModelResults.some(r => r.httpStatus === 429);
    const nonTimeoutFail = perModelResults.find(r => r.error && !r.error.startsWith('Timeout'));
    const representativeError = (nonTimeoutFail || perModelResults[0])?.error || 'All models failed verification';

    provider.status = isRateLimitedOnly ? 'degraded' : 'fail';
    provider.latencyMs = perModelResults[0]?.latencyMs || totalLatency;
    provider.lastError = representativeError;
    this.addSystemLog('error', provider.name, `Test FAILED (0/${perModelResults.length} OK): ${representativeError}`);

    return {
      id: provider.id,
      name: provider.name,
      status: provider.status,
      latencyMs: provider.latencyMs,
      note: `0/${perModelResults.length} models responded`,
      modelTested: perModelResults[0]?.slug,
      errorDetail: representativeError,
      testedModels: perModelResults.length,
      healthyModels: 0,
      modelHealth: healthMap
    };
  }

  public async benchmarkAll(): Promise<BenchmarkResult[]> {
    const results = await Promise.all(
      Array.from(this.providers.keys()).map(id => this.benchmarkProvider(id))
    );
    return results;
  }

  public recordCall(entry: Omit<CallLogEntry, 'id'>): CallLogEntry {
    const fullEntry: CallLogEntry = {
      id: `call_${this.callIdCounter++}`,
      ...entry
    };
    this.callLogs.unshift(fullEntry);
    if (this.callLogs.length > 500) {
      this.callLogs.pop();
    }
    return fullEntry;
  }

  public addSystemLog(level: 'info' | 'warn' | 'error', source: string, message: string) {
    this.systemLogs.unshift({
      id: `sys_${this.logIdCounter++}`,
      timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }),
      level,
      source,
      message
    });
    if (this.systemLogs.length > 400) {
      this.systemLogs.pop();
    }
  }

  public getAnalytics() {
    const totalRequests = this.callLogs.length;
    const successfulRequests = this.callLogs.filter(c => c.status === 'success').length;
    const successRate = totalRequests > 0 ? Math.round((successfulRequests / totalRequests) * 100) : 100;
    const totalTokensIn = this.callLogs.reduce((acc, c) => acc + (c.tokensIn || 0), 0);
    const totalTokensOut = this.callLogs.reduce((acc, c) => acc + (c.tokensOut || 0), 0);
    const totalLatency = this.callLogs.reduce((acc, c) => acc + (c.latencyMs || 0), 0);
    const avgLatencyMs = totalRequests > 0 ? Math.round(totalLatency / totalRequests) : 0;

    const costSaved = ((totalTokensIn + totalTokensOut) / 1000000) * 2.50;

    const providerStats: Record<string, { requests: number; success: number; errors: number; totalLatency: number }> = {};
    for (const c of this.callLogs) {
      const p = c.provider || 'unknown';
      if (!providerStats[p]) {
        providerStats[p] = { requests: 0, success: 0, errors: 0, totalLatency: 0 };
      }
      providerStats[p].requests++;
      if (c.status === 'success') providerStats[p].success++;
      else providerStats[p].errors++;
      providerStats[p].totalLatency += c.latencyMs || 0;
    }

    const providerBreakdown = Object.entries(providerStats).map(([provider, stats]) => ({
      provider,
      requests: stats.requests,
      successRate: Math.round((stats.success / stats.requests) * 100),
      avgLatencyMs: Math.round(stats.totalLatency / stats.requests)
    }));

    const modelStats: Record<string, number> = {};
    for (const c of this.callLogs) {
      const m = c.model || 'default';
      modelStats[m] = (modelStats[m] || 0) + 1;
    }
    const modelBreakdown = Object.entries(modelStats).map(([model, count]) => ({ model, count }));

    return {
      summary: {
        totalRequests,
        successRate,
        totalTokensIn,
        totalTokensOut,
        avgLatencyMs,
        costSavedFormatted: `$${costSaved.toFixed(2)}`
      },
      providerBreakdown,
      modelBreakdown,
      recentCalls: this.callLogs.slice(0, 40),
      systemLogs: this.systemLogs.slice(0, 100),
      schedulerLanes: providerScheduler.getLaneSnapshots(),
      schedulerDiagnostics: providerScheduler.getDiagnostics(40),
    };
  }

  /**
   * Direct Provider Stream: executes ONLY the user-selected provider & model through the shared per-provider scheduler.
   * Slow or deep-thinking models run to completion naturally unless aborted by user Stop / client disconnect.
   */
  public async *routeAndStream(
    modelId: string,
    messages: any[],
    options: { temperature?: number; maxTokens?: number; contextWindow?: number; signal?: AbortSignal; operationType?: OperationType } = {},
    clientIp = '127.0.0.1'
  ): AsyncGenerator<string, void, unknown> {
    const startTime = Date.now();
    const operationType: OperationType = options.operationType || 'user_chat';
    const traceSteps: Array<{ step: number; provider: string; status: 'ok' | 'fail'; note?: string }> = [];

    let primaryProviderId = '';
    let targetModelName = modelId;

    if (modelId.includes('/')) {
      const [rawPrefix, ...rest] = modelId.split('/');
      const normalized = this.normalizeProviderPrefix(rawPrefix);
      if (this.providers.has(normalized)) {
        primaryProviderId = normalized;
        targetModelName = rest.join('/');
      }
    }

    if (!primaryProviderId) {
      for (const p of this.providers.values()) {
        if (this.resolveModelDescriptor(p, modelId)) {
          primaryProviderId = p.id;
          targetModelName = modelId.startsWith(`${p.id}/`) ? modelId.slice(p.id.length + 1) : modelId;
          break;
        }
      }
    }

    const provider = this.providers.get(primaryProviderId);
    if (!provider) {
      const msg = `Provider not found for model "${modelId}".`;
      this.addSystemLog('error', 'Router', msg);
      throw new Error(msg);
    }

    const matchedDescriptor = this.resolveModelDescriptor(provider, modelId);
    const upstreamRawModelId = this.getRawUpstreamModelId(provider, targetModelName, matchedDescriptor);

    if (provider.category === 'key_required' && provider.authMethod !== 'none' && !provider.key) {
      const err: any = new Error(`MISSING_PROVIDER_KEY:${provider.id}:${provider.name} — Please configure your ${provider.name} API key.`);
      err.code = 'MISSING_PROVIDER_KEY';
      err.providerId = provider.id;
      err.providerName = provider.name;
      this.addSystemLog('warn', provider.name, `Blocked request to ${upstreamRawModelId}: no API key configured.`);
      this.recordCall({
        timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }),
        client: 'web-app',
        provider: provider.id,
        model: upstreamRawModelId,
        status: 'error',
        latencyMs: Date.now() - startTime,
        tokensIn: 0,
        tokensOut: 0,
        clientIp,
        errorMsg: `API key missing for ${provider.name}`,
        fallbackChain: [{ step: 1, provider: `${provider.id}/${upstreamRawModelId}`, status: 'fail', note: 'Missing API key' }]
      });
      throw err;
    }

    if (!provider.isEnabled) {
      const err: any = new Error(`${provider.name} is currently disabled. Enable it in Providers Settings.`);
      err.code = 'PROVIDER_DISABLED';
      err.providerId = provider.id;
      err.providerName = provider.name;
      this.addSystemLog('warn', provider.name, `Blocked request to ${upstreamRawModelId}: provider disabled.`);
      throw err;
    }

    if (matchedDescriptor && matchedDescriptor.isEnabled === false) {
      const err: any = new Error(`Model "${matchedDescriptor.displayName || upstreamRawModelId}" is disabled on ${provider.name}.`);
      err.code = 'MODEL_DISABLED';
      err.providerId = provider.id;
      err.providerName = provider.name;
      this.addSystemLog('warn', provider.name, `Blocked request to disabled model ${upstreamRawModelId}.`);
      throw err;
    }

    targetModelName = upstreamRawModelId;
    const baseEffectiveMaxTokens =
      typeof options.maxTokens === 'number' && options.maxTokens > 0
        ? options.maxTokens
        : matchedDescriptor?.maxOutputTokens;
    const effectiveMaxTokens =
      provider.id === 'kilo'
        ? Math.max(baseEffectiveMaxTokens ?? 4096, targetModelName === 'kilo-auto/free' ? 4096 : 2048)
        : baseEffectiveMaxTokens;
    const effectiveContextWindow =
      typeof options.contextWindow === 'number' && options.contextWindow > 0
        ? options.contextWindow
        : matchedDescriptor?.contextWindow;

    let success = false;
    let accumulatedContent = '';

    this.addSystemLog('info', provider.name, `Queueing (${operationType}) -> ${provider.id}/${targetModelName}`);

    try {
      let chunksEmitted = 0;
      let totalTextChars = 0;
      const maxAttempts = 3;

      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        if (options.signal?.aborted) {
          throw createSignalAbortError(options.signal);
        }

        const attemptModelName =
          provider.id === 'kilo' && targetModelName === 'kilo-auto/free' && attempt > 0
            ? attempt === 1
              ? 'nvidia/nemotron-3.5-lightning:free'
              : 'upstage/solar-mini-4-5-free'
            : targetModelName;
        const attemptMaxTokens =
          provider.id === 'kilo'
            ? Math.max(effectiveMaxTokens ?? 4096, 4096)
            : effectiveMaxTokens;

        const slot = await providerScheduler.acquireSlot(provider.id, operationType, options.signal);
        let attemptChunks = 0;
        let attemptTextChars = 0;
        let attemptReasoningChars = 0;
        const bufferedReasoningChunks: string[] = [];
        const shouldBufferReasoningUntilText = false;

        try {
          if (attempt === 0 || attemptModelName !== targetModelName) {
            this.addSystemLog(
              'info',
              provider.name,
              `Sending request (${operationType}${slot.waitedMs > 25 ? `, queued ${slot.waitedMs}ms` : ''}) -> ${provider.id}/${attemptModelName}`
            );
          }

          const streamGenerator = this.executeProviderStream(provider, attemptModelName, messages, {
            ...options,
            ...(typeof attemptMaxTokens === 'number' && attemptMaxTokens > 0 ? { maxTokens: attemptMaxTokens } : {}),
            ...(typeof effectiveContextWindow === 'number' && effectiveContextWindow > 0 ? { contextWindow: effectiveContextWindow } : {}),
          });
          for await (const chunk of streamGenerator) {
            if (options.signal?.aborted) {
              throw createSignalAbortError(options.signal);
            }
            attemptChunks++;
            let chunkHasText = false;
            try {
              const p = JSON.parse(chunk);
              const c = p?.message?.content;
              const r = p?.message?.reasoning;
              if (typeof c === 'string' && c.length > 0) {
                chunkHasText = true;
                attemptTextChars += c.length;
                totalTextChars += c.length;
                accumulatedContent += c;
              }
              if (typeof r === 'string' && r.length > 0) {
                attemptReasoningChars += r.length;
              }
            } catch {
              if (chunk.trim()) {
                chunkHasText = true;
                attemptTextChars += chunk.length;
                totalTextChars += chunk.length;
                accumulatedContent += chunk;
              }
            }
            if (shouldBufferReasoningUntilText && attemptTextChars === 0 && !chunkHasText) {
              bufferedReasoningChunks.push(chunk);
              continue;
            }
            if (bufferedReasoningChunks.length > 0) {
              for (const buffered of bufferedReasoningChunks) {
                chunksEmitted++;
                yield buffered;
              }
              bufferedReasoningChunks.length = 0;
            }
            chunksEmitted++;
            yield chunk;
          }

          if (attemptTextChars > 0 || (operationType === 'deep_research' && attemptChunks > 0 && bufferedReasoningChunks.length === 0)) {
            if (bufferedReasoningChunks.length > 0) {
              for (const buffered of bufferedReasoningChunks) {
                chunksEmitted++;
                yield buffered;
              }
              bufferedReasoningChunks.length = 0;
            }
            providerScheduler.recordDiagnostic({
              providerId: provider.id,
              operation: operationType,
              phase: 'completed',
              detail: `${attemptModelName} (${attemptChunks} frames, ${attemptTextChars} chars)`,
            });
            break;
          }

          if (attemptChunks > 0 || attemptReasoningChars > 0) {
            yield JSON.stringify({ type: 'reset_stream' }) + '\n';
          }

          const emptyMsg =
            attemptReasoningChars > 0
              ? `${provider.name} (${attemptModelName}) returned reasoning-only output without a visible answer.`
              : `${provider.name} (${attemptModelName}) returned 0 text tokens.`;
          const emptyErr: any = new Error(emptyMsg);
          emptyErr.failureClass = 'EMPTY_OR_INVALID_RESPONSE' as FailureClass;
          emptyErr.reasoningOnly = attemptReasoningChars > 0;
          emptyErr.providerId = provider.id;
          emptyErr.providerName = provider.name;
          throw emptyErr;
        } catch (attemptErr: any) {
          if (!attemptErr.providerId) attemptErr.providerId = provider.id;
          if (!attemptErr.providerName) attemptErr.providerName = provider.name;
          const classified = classifyProviderFailure({
            httpStatus: attemptErr?.httpStatus,
            errorMessage: attemptErr?.message,
            retryAfterHeader: attemptErr?.retryAfterHeader,
            providerId: provider.id,
            hadOutput: attemptTextChars > 0,
          });
          attemptErr.failureClass = classified.failureClass;

          if (classified.failureClass === 'MODEL_NOT_FOUND') {
            if (!provider.modelHealth) provider.modelHealth = {};
            provider.modelHealth[attemptModelName] = {
              ok: false,
              latencyMs: Date.now() - startTime,
              error: classified.cleanMessage.slice(0, 140),
            };
          }

          if (classified.isCapacityOrCooldown && classified.cooldownMs > 0) {
            providerScheduler.markCooldown(
              provider.id,
              classified.cooldownMs,
              classified.cleanMessage,
              operationType,
              classified.httpStatus
            );
          }

          providerScheduler.recordDiagnostic({
            providerId: provider.id,
            operation: operationType,
            phase: 'failure',
            failureClass: classified.failureClass,
            httpStatus: classified.httpStatus,
            detail: `${attemptModelName}: ${classified.cleanMessage}`,
          });

          const isLongRateLimit =
            classified.failureClass === 'RATE_LIMITED' &&
            ((provider.id === 'ovh' && attempt >= 1) || classified.cooldownMs > 15000);
          const canRetryZeroOutput =
            attempt < maxAttempts - 1 &&
            attemptTextChars === 0 &&
            classified.retryable &&
            !isLongRateLimit &&
            !options.signal?.aborted;

          if (canRetryZeroOutput) {
            this.addSystemLog(
              'warn',
              provider.name,
              `${attemptModelName} ${classified.failureClass}; waiting cooldown & retrying (attempt ${attempt + 2}/${maxAttempts})...`
            );
            continue;
          }
          throw attemptErr;
        } finally {
          slot.release();
        }
      }

      if (totalTextChars > 0 || (operationType === 'deep_research' && chunksEmitted > 0)) {
        success = true;
        provider.status = 'healthy';
        provider.lastError = null;
        traceSteps.push({ step: 1, provider: `${provider.id}/${targetModelName}`, status: 'ok', note: `Streamed (${chunksEmitted} frames)` });
        this.addSystemLog('info', provider.name, `Completed ${targetModelName} in ${Date.now() - startTime}ms (${chunksEmitted} frames)`);
      } else {
        const zeroErr: any = new Error(`${provider.name} (${targetModelName}) returned 0 text tokens.`);
        zeroErr.providerId = provider.id;
        zeroErr.providerName = provider.name;
        throw zeroErr;
      }
    } catch (err: any) {
      const timedOut = isTimeoutAbortSignal(options.signal) || err?.failureClass === 'REQUEST_TIMEOUT';
      const abortedByClient = !timedOut && (Boolean(options.signal?.aborted) || err?.message === 'Aborted by user');
      const note = timedOut ? 'Request timed out' : abortedByClient ? 'Aborted by client' : err.message;
      const failureClass: FailureClass | undefined = timedOut ? 'REQUEST_TIMEOUT' : err?.failureClass;
      traceSteps.push({ step: 1, provider: `${provider.id}/${targetModelName}`, status: 'fail', note });
      if (!abortedByClient) {
        provider.status =
          failureClass === 'CONCURRENCY_LIMITED' || failureClass === 'RATE_LIMITED' || note.includes('429')
            ? 'degraded'
            : 'fail';
        provider.lastError = note.slice(0, 180);
        this.addSystemLog('error', provider.name, `${targetModelName} error: ${note}`);
      } else {
        this.addSystemLog('info', provider.name, `Aborted active stream on ${targetModelName} at user request.`);
      }

      const duration = Date.now() - startTime;
      const estimatedTokensIn = Math.round(JSON.stringify(messages).length / 4);
      const estimatedTokensOut = Math.round(accumulatedContent.length / 4);

      this.recordCall({
        timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }),
        client: operationType,
        provider: provider.id,
        model: targetModelName,
        status: 'error',
        latencyMs: duration,
        tokensIn: estimatedTokensIn,
        tokensOut: estimatedTokensOut,
        clientIp,
        errorMsg: note,
        fallbackChain: traceSteps
      });

      throw err;
    }

    const duration = Date.now() - startTime;
    const estimatedTokensIn = Math.round(JSON.stringify(messages).length / 4);
    const estimatedTokensOut = Math.round(accumulatedContent.length / 4);

    this.recordCall({
      timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }),
      client: operationType,
      provider: provider.id,
      model: targetModelName,
      status: success ? 'success' : 'error',
      latencyMs: duration,
      tokensIn: estimatedTokensIn,
      tokensOut: estimatedTokensOut,
      clientIp,
      errorMsg: null,
      fallbackChain: traceSteps
    });
  }

  private async *emitSmoothChunk(
    content: string,
    reasoning: string,
    signal?: AbortSignal
  ): AsyncGenerator<string, void, unknown> {
    const emitPayload = (c: string, r: string) =>
      JSON.stringify({
        message: {
          content: c,
          ...(r ? { reasoning: r } : {})
        },
        done: false
      }) + '\n';

    const sliceIntoChunks = (text: string, chunkSize = 18): string[] => {
      if (!text || text.length <= 28) return text ? [text] : [];
      const parts: string[] = [];
      let i = 0;
      while (i < text.length) {
        let end = Math.min(i + chunkSize, text.length);
        if (end < text.length) {
          const nextSpace = text.indexOf(' ', end);
          const prevSpace = text.lastIndexOf(' ', end);
          if (prevSpace > i + 8) {
            end = prevSpace + 1;
          } else if (nextSpace !== -1 && nextSpace - end <= 10) {
            end = nextSpace + 1;
          }
        }
        parts.push(text.slice(i, end));
        i = end;
      }
      return parts;
    };

    if (reasoning) {
      const rParts = sliceIntoChunks(reasoning, 26);
      for (let idx = 0; idx < rParts.length; idx++) {
        if (signal?.aborted) return;
        yield emitPayload('', rParts[idx]);
        if (rParts.length > 1 && idx < rParts.length - 1) {
          await new Promise(r => setTimeout(r, 14));
        }
      }
    }

    if (content) {
      const cParts = sliceIntoChunks(content, 18);
      for (let idx = 0; idx < cParts.length; idx++) {
        if (signal?.aborted) return;
        yield emitPayload(cParts[idx], '');
        if (cParts.length > 1 && idx < cParts.length - 1) {
          await new Promise(r => setTimeout(r, 16));
        }
      }
    }
  }

  private async *executeProviderStream(
    provider: ProviderDescriptor,
    modelName: string,
    messages: any[],
    options: { temperature?: number; maxTokens?: number; contextWindow?: number; signal?: AbortSignal }
  ): AsyncGenerator<string, void, unknown> {
    const cleanModel = this.getRawUpstreamModelId(provider, modelName);
    const safeMessages = sanitizeMessagesForJson(messages);

    // Link user signal with optional per-provider timeoutMs
    const reqAbort = new AbortController();
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    const onExternalAbort = () => reqAbort.abort(options.signal?.reason || 'Aborted by user');
    if (options.signal) {
      if (options.signal.aborted) reqAbort.abort(options.signal.reason || 'Aborted by user');
      else options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
    if (typeof provider.timeoutMs === 'number' && provider.timeoutMs > 0) {
      timeoutHandle = setTimeout(() => reqAbort.abort('Timeout exceeded'), provider.timeoutMs);
    }

    try {
      // Dedicated AI Horde synchronous queue path (AI Horde OpenAI proxy requires stream: false and max_tokens >= 16)
      if (provider.format === 'aihorde' || provider.id === 'aihorde') {
        const { endpointUrl, authHeader, extraHeaders } = this.resolveRequestConfig(provider);
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'Accept-Encoding': 'identity',
          ...extraHeaders
        };
        if (authHeader) headers['Authorization'] = authHeader;

        const res = await fetch(endpointUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: cleanModel,
            messages: safeMessages,
            max_tokens: Math.max(16, Math.min(options.maxTokens ?? 1024, 2048)),
            temperature: options.temperature ?? 0.7
          }),
          signal: reqAbort.signal
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          const parsedMsg = extractHttpErrorMessage(errText, res.statusText, 220);
          const httpErr: any = new Error(`HTTP ${res.status}: ${this.redactProviderError(parsedMsg, provider)}`);
          httpErr.httpStatus = res.status;
          httpErr.retryAfterHeader = res.headers.get('retry-after');
          throw httpErr;
        }

        const data: any = await res.json();
        const choice = data.choices?.[0];
        const reasoning = String(choice?.message?.reasoning || choice?.message?.reasoning_content || '');
        const content = String(choice?.message?.content || '');

        if (reasoning || content) {
          yield* this.emitSmoothChunk(content, reasoning, reqAbort.signal);
        }
        return;
      }

      const adapter = getProviderAdapter(provider.format);
      let targetUrl = '';
      let headers: Record<string, string> = {};
      let requestBodyObj: Record<string, any> = {};
      let apiMode: 'chat_completions' | 'responses' | 'anthropic_messages' | 'ollama_chat' = 'chat_completions';

      const usePollinationsNonStream = provider.id === 'pollinations' && !provider.key;
      if (provider.id === 'pollinations' || provider.id === 'cloudflare' || provider.id === 'zhipu') {
        const { endpointUrl, authHeader, extraHeaders } = this.resolveRequestConfig(provider);
        targetUrl = endpointUrl;
        headers = {
          'Content-Type': 'application/json',
          'Accept-Encoding': 'identity',
          ...extraHeaders
        };
        if (authHeader) headers['Authorization'] = authHeader;
        requestBodyObj = {
          model: cleanModel,
          messages: safeMessages,
          stream: !usePollinationsNonStream,
          temperature: options.temperature ?? 0.7,
          max_tokens: options.maxTokens ?? 8192,
        };
      } else {
        const built = adapter.buildChatRequest(this.toAdapterContext(provider), {
          rawModelId: cleanModel,
          messages: safeMessages,
          temperature: options.temperature,
          maxTokens: options.maxTokens,
          contextWindow: options.contextWindow,
          stream: true,
          useResponsesApi: Boolean(provider.endpoints?.responsesPath && !provider.endpoints?.chatPath),
        });
        targetUrl = built.url;
        headers = built.headers;
        requestBodyObj = built.body;
        apiMode = built.apiMode;
      }

      let res = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(requestBodyObj),
        signal: reqAbort.signal
      });

      // Fallback to non-streaming / verified 'openai' model if Pollinations rejects stream or deprecated alias
      if (provider.id === 'pollinations' && !res.ok) {
        const probeErrText = await res.clone().text().catch(() => '');
        if (/invalid model or alias|gpt-6-luna/i.test(probeErrText) && (requestBodyObj.stream || requestBodyObj.model !== 'openai')) {
          requestBodyObj = { ...requestBodyObj, model: 'openai', stream: false };
          res = await fetch(targetUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify(requestBodyObj),
            signal: reqAbort.signal
          });
        }
      }

      // Zhipu global vs domestic console autodetect
      if (provider.id === 'zhipu' && (res.status === 401 || res.status === 403) && provider.key && !this.zhipuGlobalKeys.has(provider.key)) {
        const globalRes = await fetch('https://api.z.ai/api/paas/v4/chat/completions', {
          method: 'POST',
          headers,
          body: JSON.stringify(requestBodyObj),
          signal: reqAbort.signal
        });
        if (globalRes.ok || (globalRes.status !== 401 && globalRes.status !== 403)) {
          this.zhipuGlobalKeys.add(provider.key);
          res = globalRes;
        }
      }

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        const parsedMsg = extractHttpErrorMessage(errText, res.statusText, 240);
        const httpErr: any = new Error(`HTTP ${res.status}: ${this.redactProviderError(parsedMsg, provider)}`);
        httpErr.httpStatus = res.status;
        httpErr.retryAfterHeader = res.headers.get('retry-after');
        throw httpErr;
      }

      if (!requestBodyObj.stream || res.headers.get('content-type')?.includes('application/json')) {
        const rawJsonText = await res.text();
        try {
          const data: any = JSON.parse(rawJsonText);
          const choice = data?.choices?.[0];
          const msgContent = choice?.message?.content;
          const content =
            typeof msgContent === 'string'
              ? msgContent
              : Array.isArray(msgContent)
              ? msgContent.map((p: any) => (typeof p?.text === 'string' ? p.text : '')).join('')
              : String(choice?.text || '');
          const reasoning = String(
            choice?.message?.reasoning || choice?.message?.reasoning_content || ''
          );
          if (reasoning || content) {
            yield* this.emitSmoothChunk(content, reasoning, reqAbort.signal);
          }
          return;
        } catch {
          // If server still returned SSE chunks despite stream: false, continue to SSE parser via text
          const lines = rawJsonText.split(/\r?\n/);
          for (const line of lines) {
            try {
              const parts = adapter.parseStreamLine(line, apiMode);
              if (parts && (parts.content || parts.reasoning)) {
                yield* this.emitSmoothChunk(parts.content, parts.reasoning, reqAbort.signal);
              }
            } catch {}
          }
          return;
        }
      }

      if (!res.body) {
        throw new Error('Empty response stream from provider');
      }

      const reader = res.body as any;
      const decoder = new TextDecoder('utf-8');
      let sseBuffer = '';

      const parseLineSafely = (line: string) => {
        try {
          return adapter.parseStreamLine(line, apiMode);
        } catch (err: any) {
          if (err?.message && !err.message.includes('JSON')) throw err;
          return null;
        }
      };

      for await (const rawChunk of reader) {
        if (reqAbort.signal.aborted) {
          throw createSignalAbortError(reqAbort.signal);
        }
        sseBuffer += typeof rawChunk === 'string' ? rawChunk : decoder.decode(rawChunk, { stream: true });
        const lines = sseBuffer.split(/\r?\n/);
        sseBuffer = lines.pop() || '';

        for (const line of lines) {
          const parts = parseLineSafely(line);
          if (parts && (parts.content || parts.reasoning)) {
            yield* this.emitSmoothChunk(parts.content, parts.reasoning, reqAbort.signal);
          }
        }
      }

      sseBuffer += decoder.decode();
      if (sseBuffer.trim()) {
        const trailingLines = sseBuffer.split(/\r?\n/);
        for (const line of trailingLines) {
          const parts = parseLineSafely(line);
          if (parts && (parts.content || parts.reasoning)) {
            yield* this.emitSmoothChunk(parts.content, parts.reasoning, reqAbort.signal);
          }
        }
      }
    } catch (err: any) {
      if (reqAbort.signal.aborted) {
        throw createSignalAbortError(reqAbort.signal);
      }
      if (err?.message) {
        err.message = this.redactProviderError(err.message, provider);
      }
      throw err;
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
      if (options.signal) options.signal.removeEventListener('abort', onExternalAbort);
    }
  }

  private resolveStructuredTarget(
    modelId: string,
    overrideEndpoint?: string,
    overrideApiKey?: string
  ): { provider: ProviderDescriptor; rawModelId: string; matchedDescriptor?: ModelDescriptor } {
    if (this.isRouterModel(modelId)) {
      const access = this.validateModelAccess(modelId);
      if (!access.ok || !access.providerId) {
        const err: any = new Error(access.message || `Cannot use model "${modelId}"`);
        err.code = access.code || 'PROVIDER_UNAVAILABLE';
        err.providerId = access.providerId;
        err.providerName = access.providerName;
        throw err;
      }
      const provider = this.providers.get(access.providerId)!;
      const matched = this.resolveModelDescriptor(provider, modelId);
      const rawModelId = this.getRawUpstreamModelId(provider, modelId, matched);
      return { provider, rawModelId, matchedDescriptor: matched };
    }

    const runtimeCfg = this.ollamaRuntimeGetter?.() || {
      ollamaApiKey: '',
      ollamaEndpoint: 'https://ollama.com/api/chat',
      ollamaLocalEndpoint: 'http://localhost:11434/api/chat',
    };
    const isLocalPrefix = modelId.startsWith('ollama_local::');
    const isCloudPrefix = modelId.startsWith('ollama_cloud::');
    const cleanModel = modelId.replace(/^ollama_(?:cloud|local)::/i, '').trim();
    const rawEp =
      typeof overrideEndpoint === 'string' && overrideEndpoint.trim()
        ? overrideEndpoint.trim()
        : isLocalPrefix
        ? runtimeCfg.ollamaLocalEndpoint
        : runtimeCfg.ollamaEndpoint;

    const urlCheck = validateExternalProviderUrl(rawEp, { allowLoopback: true });
    if (!urlCheck.ok || !urlCheck.normalized) {
      throw new Error(urlCheck.error || `Invalid Ollama endpoint URL: ${rawEp}`);
    }
    let isCloudHost = false;
    try {
      const host = new URL(urlCheck.normalized).hostname.toLowerCase();
      isCloudHost = host === 'ollama.com' || host.endsWith('.ollama.com');
    } catch {}

    const resolvedKey = String(overrideApiKey || (isCloudHost ? runtimeCfg.ollamaApiKey : '') || '').trim();
    if (isCloudHost && !resolvedKey) {
      const err: any = new Error('MISSING_PROVIDER_KEY:ollama:Ollama Cloud — Configure an Ollama Cloud API key in Settings.');
      err.code = 'MISSING_PROVIDER_KEY';
      err.providerId = 'ollama';
      err.providerName = 'Ollama Cloud';
      throw err;
    }

    const syntheticProvider: ProviderDescriptor = {
      id: 'ollama',
      name: isCloudHost || isCloudPrefix ? 'Ollama Cloud' : 'Ollama Local',
      tierLabel: 'Ollama API',
      category: isCloudHost ? 'key_required' : 'key_optional',
      signupUrl: 'https://ollama.com',
      baseUrl: urlCheck.normalized,
      format: 'ollama',
      authMethod: resolvedKey ? 'bearer' : 'none',
      keyEnvVar: '',
      key: resolvedKey,
      isEnabled: true,
      status: 'healthy',
      latencyMs: 0,
      modelHealth: {},
      models: [],
    };
    return { provider: syntheticProvider, rawModelId: cleanModel };
  }

  /**
   * Structured Multi-Provider Stream for the LORPH Agent runtime.
   * Supports native function calling (tools + toolChoice + incremental deltas) across
   * OpenAI Chat Completions, OpenAI Responses, Anthropic Messages, and Ollama Cloud/Local.
   */
  public async *routeAndStreamStructured(
    modelId: string,
    messages: any[],
    options: {
      tools?: ToolDefinition[];
      toolChoice?: ToolChoice;
      parallelToolCalls?: boolean;
      temperature?: number;
      maxTokens?: number;
      contextWindow?: number;
      endpoint?: string;
      apiKey?: string;
      operationType?: OperationType;
      maxAttempts?: number;
      signal?: AbortSignal;
    } = {},
    clientIp = '127.0.0.1'
  ): AsyncGenerator<StructuredStreamChunk, void, unknown> {
    const startTime = Date.now();
    const operationType: OperationType = options.operationType || 'agent';
    const { provider, rawModelId, matchedDescriptor } = this.resolveStructuredTarget(
      modelId,
      options.endpoint,
      options.apiKey
    );

    const baseEffectiveMaxTokens =
      typeof options.maxTokens === 'number' && options.maxTokens > 0
        ? options.maxTokens
        : matchedDescriptor?.maxOutputTokens;
    const effectiveMaxTokens =
      provider.id === 'kilo'
        ? Math.max(baseEffectiveMaxTokens ?? 4096, rawModelId === 'kilo-auto/free' ? 4096 : 2048)
        : baseEffectiveMaxTokens;
    const effectiveContextWindow =
      typeof options.contextWindow === 'number' && options.contextWindow > 0
        ? options.contextWindow
        : matchedDescriptor?.contextWindow;

    const maxAttempts = Math.max(1, Math.min(5, options.maxAttempts ?? 3));
    let totalEmitted = 0;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (options.signal?.aborted) {
        throw createSignalAbortError(options.signal);
      }

      const attemptRawModelId =
        provider.id === 'kilo' && rawModelId === 'kilo-auto/free' && attempt > 0
          ? attempt === 1
            ? 'nvidia/nemotron-3.5-lightning:free'
            : 'upstage/solar-mini-4-5-free'
          : rawModelId;
      const attemptMaxTokens =
        provider.id === 'kilo'
          ? Math.max(effectiveMaxTokens ?? 4096, 4096)
          : effectiveMaxTokens;

      const slot = await providerScheduler.acquireSlot(provider.id, operationType, options.signal);
      const assembler = new ToolCallAssembler();
      let attemptEvents = 0;
      let attemptVisibleTextChars = 0;
      let attemptToolEvents = 0;
      let finishReason: string | undefined;
      const bufferedReasoningChunks: StructuredStreamChunk[] = [];
      const shouldBufferStructuredReasoning = false;

      const reqAbort = new AbortController();
      let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
      let idleTimeoutHandle: ReturnType<typeof setTimeout> | undefined;
      const onExternalAbort = () => reqAbort.abort(options.signal?.reason || 'Aborted by user');
      if (options.signal) {
        if (options.signal.aborted) reqAbort.abort(options.signal.reason || 'Aborted by user');
        else options.signal.addEventListener('abort', onExternalAbort, { once: true });
      }
      const totalTimeoutMs =
        typeof provider.timeoutMs === 'number' && provider.timeoutMs > 0 ? provider.timeoutMs : 180_000;
      timeoutHandle = setTimeout(() => reqAbort.abort('Timeout exceeded (total)'), totalTimeoutMs);

      const resetIdleTimer = () => {
        if (idleTimeoutHandle) clearTimeout(idleTimeoutHandle);
        idleTimeoutHandle = setTimeout(() => {
          reqAbort.abort('Timeout exceeded (stream idle)');
        }, 60_000);
      };

      let sawTerminalMarker = false;

      try {
        const safeMessages = sanitizeMessagesArray(messages);
        const adapter = getProviderAdapter(provider.format);
        let targetUrl = '';
        let headers: Record<string, string> = {};
        let bodyObj: Record<string, any> = {};
        let apiMode: 'chat_completions' | 'responses' | 'anthropic_messages' | 'ollama_chat' = 'chat_completions';

        if (provider.id === 'pollinations' && !provider.key) {
          if (options.tools && options.tools.length > 0) {
            const unsupportedErr: any = new Error(
              'Pollinations keyless endpoint does not support native OpenAI tools parameter; switch to prompt tool protocol.'
            );
            unsupportedErr.httpStatus = 400;
            throw unsupportedErr;
          }
          const { endpointUrl, authHeader, extraHeaders } = this.resolveRequestConfig(provider);
          targetUrl = endpointUrl;
          headers = {
            'Content-Type': 'application/json',
            'Accept-Encoding': 'identity',
            ...extraHeaders,
            ...(authHeader ? { Authorization: authHeader } : {}),
          };
          bodyObj = {
            model: attemptRawModelId,
            messages: safeMessages,
            stream: false,
            temperature: options.temperature ?? 0.3,
            ...(typeof attemptMaxTokens === 'number' && attemptMaxTokens > 0 ? { max_tokens: attemptMaxTokens } : { max_tokens: 4096 }),
          };
          let res = await fetch(targetUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify(bodyObj),
            signal: reqAbort.signal,
          });
          if (!res.ok) {
            let errText = await res.text().catch(() => '');
            if (bodyObj.model !== 'openai' && /invalid model or alias|gpt-6-luna/i.test(errText)) {
              res = await fetch(targetUrl, {
                method: 'POST',
                headers,
                body: JSON.stringify({ ...bodyObj, model: 'openai', stream: false }),
                signal: reqAbort.signal,
              });
              if (!res.ok) {
                errText = await res.text().catch(() => '');
              }
            }
            if (!res.ok) {
              const parsedMsg = extractHttpErrorMessage(errText, res.statusText, 240);
              const httpErr: any = new Error(`HTTP ${res.status}: ${this.redactProviderError(parsedMsg, provider)}`);
              httpErr.httpStatus = res.status;
              httpErr.retryAfterHeader = res.headers.get('retry-after');
              throw httpErr;
            }
          }
          const data: any = await res.json();
          const msg = data?.choices?.[0]?.message;
          const content = String(msg?.content || '');
          const reasoning = String(msg?.reasoning || msg?.reasoning_content || '');
          if (reasoning) {
            attemptEvents++;
            totalEmitted++;
            yield { type: 'reasoning', delta: reasoning };
          }
          if (content) {
            attemptEvents++;
            attemptVisibleTextChars += content.length;
            totalEmitted++;
            yield { type: 'text', delta: content };
          }
          if (!content.trim()) {
            const emptyErr: any = new Error(`${provider.name} (${attemptRawModelId}) returned 0 text tokens.`);
            emptyErr.failureClass = 'EMPTY_OR_INVALID_RESPONSE' as FailureClass;
            emptyErr.providerId = provider.id;
            emptyErr.providerName = provider.name;
            throw emptyErr;
          }
          yield {
            type: 'done',
            finishReason: data?.choices?.[0]?.finish_reason || 'stop',
            toolCalls: [],
            parseErrors: [],
          };
          return;
        }

        if (provider.format === 'aihorde' || provider.id === 'aihorde') {
          const { endpointUrl, authHeader, extraHeaders } = this.resolveRequestConfig(provider);
          targetUrl = endpointUrl;
          headers = {
            'Content-Type': 'application/json',
            'Accept-Encoding': 'identity',
            ...extraHeaders,
            ...(authHeader ? { Authorization: authHeader } : {}),
          };
          bodyObj = {
            model: attemptRawModelId,
            messages: safeMessages,
            max_tokens: Math.max(16, Math.min(attemptMaxTokens ?? 1024, 2048)),
            temperature: options.temperature ?? 0.3,
          };
          const res = await fetch(targetUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify(bodyObj),
            signal: reqAbort.signal,
          });
          if (!res.ok) {
            const errText = await res.text().catch(() => '');
            const httpErr: any = new Error(`HTTP ${res.status}: ${this.redactProviderError(errText.slice(0, 220), provider)}`);
            httpErr.httpStatus = res.status;
            httpErr.retryAfterHeader = res.headers.get('retry-after');
            throw httpErr;
          }
          const data: any = await res.json();
          const msg = data?.choices?.[0]?.message;
          const content = String(msg?.content || '');
          const reasoning = String(msg?.reasoning || msg?.reasoning_content || '');
          if (reasoning) {
            attemptEvents++;
            totalEmitted++;
            yield { type: 'reasoning', delta: reasoning };
          }
          if (content) {
            attemptEvents++;
            attemptVisibleTextChars += content.length;
            totalEmitted++;
            yield { type: 'text', delta: content };
          }
          if (!content.trim() && !reasoning.trim()) {
            const emptyErr: any = new Error(`${provider.name} (${attemptRawModelId}) returned 0 text tokens.`);
            emptyErr.failureClass = 'EMPTY_OR_INVALID_RESPONSE' as FailureClass;
            emptyErr.providerId = provider.id;
            emptyErr.providerName = provider.name;
            throw emptyErr;
          }
          yield {
            type: 'done',
            finishReason: data?.choices?.[0]?.finish_reason || 'stop',
            toolCalls: [],
            parseErrors: [],
          };
          return;
        }

        if (provider.id === 'pollinations' || provider.id === 'cloudflare' || provider.id === 'zhipu') {
          const built = getProviderAdapter('openai').buildChatRequest(this.toAdapterContext(provider), {
            rawModelId: attemptRawModelId,
            messages: safeMessages,
            temperature: options.temperature,
            maxTokens: attemptMaxTokens,
            contextWindow: effectiveContextWindow,
            stream: true,
            tools: options.tools,
            toolChoice: options.toolChoice,
            parallelToolCalls: options.parallelToolCalls,
          });
          const { endpointUrl, authHeader, extraHeaders } = this.resolveRequestConfig(provider);
          targetUrl = endpointUrl;
          headers = {
            'Content-Type': 'application/json',
            'Accept-Encoding': 'identity',
            ...extraHeaders,
            ...(authHeader ? { Authorization: authHeader } : {}),
          };
          bodyObj = built.body;
          apiMode = built.apiMode;
        } else {
          const built = adapter.buildChatRequest(this.toAdapterContext(provider), {
            rawModelId: attemptRawModelId,
            messages: safeMessages,
            temperature: options.temperature,
            maxTokens: attemptMaxTokens,
            contextWindow: effectiveContextWindow,
            stream: true,
            useResponsesApi: Boolean(provider.endpoints?.responsesPath && !provider.endpoints?.chatPath),
            tools: options.tools,
            toolChoice: options.toolChoice,
            parallelToolCalls: options.parallelToolCalls,
          });
          targetUrl = built.url;
          headers = built.headers;
          bodyObj = built.body;
          apiMode = built.apiMode;
        }

        let res = await fetch(targetUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify(bodyObj),
          signal: reqAbort.signal,
        });

        if (provider.id === 'zhipu' && (res.status === 401 || res.status === 403) && provider.key && !this.zhipuGlobalKeys.has(provider.key)) {
          const globalRes = await fetch('https://api.z.ai/api/paas/v4/chat/completions', {
            method: 'POST',
            headers,
            body: JSON.stringify(bodyObj),
            signal: reqAbort.signal,
          });
          if (globalRes.ok || (globalRes.status !== 401 && globalRes.status !== 403)) {
            this.zhipuGlobalKeys.add(provider.key);
            res = globalRes;
          }
        }

        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          const parsedMsg = extractHttpErrorMessage(errText, res.statusText, 240);
          const httpErr: any = new Error(`HTTP ${res.status}: ${this.redactProviderError(parsedMsg, provider)}`);
          httpErr.httpStatus = res.status;
          httpErr.retryAfterHeader = res.headers.get('retry-after');
          throw httpErr;
        }

        if (!res.body) {
          throw new Error('Empty response stream from provider');
        }

        const decoder = new TextDecoder('utf-8');
        let sseBuffer = '';

        const handleParsedLine = async function* (line: string) {
          let parts;
          try {
            parts = adapter.parseStreamLine(line, apiMode);
          } catch (err: any) {
            if (err?.message && !err.message.includes('JSON')) throw err;
            return;
          }
          if (!parts) return;
          if (parts.done || parts.finishReason) {
            sawTerminalMarker = true;
          }
          if (parts.reasoning) {
            attemptEvents++;
            const chunk: StructuredStreamChunk = { type: 'reasoning', delta: parts.reasoning };
            if (shouldBufferStructuredReasoning && attemptVisibleTextChars === 0 && attemptToolEvents === 0) {
              bufferedReasoningChunks.push(chunk);
            } else {
              totalEmitted++;
              yield chunk;
            }
          }
          if (parts.content) {
            if (bufferedReasoningChunks.length > 0) {
              for (const rc of bufferedReasoningChunks) {
                totalEmitted++;
                yield rc;
              }
              bufferedReasoningChunks.length = 0;
            }
            attemptEvents++;
            attemptVisibleTextChars += parts.content.length;
            totalEmitted++;
            yield { type: 'text', delta: parts.content } as StructuredStreamChunk;
          }
          if (Array.isArray(parts.toolCallDeltas)) {
            if (bufferedReasoningChunks.length > 0) {
              for (const rc of bufferedReasoningChunks) {
                totalEmitted++;
                yield rc;
              }
              bufferedReasoningChunks.length = 0;
            }
            for (const delta of parts.toolCallDeltas) {
              attemptEvents++;
              attemptToolEvents++;
              totalEmitted++;
              assembler.pushDelta(delta);
              yield { type: 'tool_call_delta', toolCallDelta: delta } as StructuredStreamChunk;
            }
          }
          if (Array.isArray(parts.toolCalls)) {
            if (bufferedReasoningChunks.length > 0) {
              for (const rc of bufferedReasoningChunks) {
                totalEmitted++;
                yield rc;
              }
              bufferedReasoningChunks.length = 0;
            }
            for (const tc of parts.toolCalls) {
              attemptEvents++;
              attemptToolEvents++;
              totalEmitted++;
              assembler.pushComplete(tc);
            }
          }
          if (parts.finishReason) {
            finishReason = parts.finishReason;
          }
        };

        resetIdleTimer();
        for await (const rawChunk of res.body as any) {
          resetIdleTimer();
          if (reqAbort.signal.aborted) {
            throw createSignalAbortError(reqAbort.signal);
          }
          sseBuffer += typeof rawChunk === 'string' ? rawChunk : decoder.decode(rawChunk, { stream: true });
          const lines = sseBuffer.split(/\r?\n/);
          sseBuffer = lines.pop() || '';
          for (const line of lines) {
            yield* handleParsedLine(line);
          }
        }

        sseBuffer += decoder.decode();
        if (sseBuffer.trim()) {
          for (const line of sseBuffer.split(/\r?\n/)) {
            yield* handleParsedLine(line);
          }
        }

        const finalized = assembler.finalize();
        if (attemptVisibleTextChars === 0 && finalized.calls.length === 0) {
          const emptyErr: any = new Error(
            attemptEvents > 0
              ? `${provider.name} (${attemptRawModelId}) returned reasoning-only output without visible text or tool calls.`
              : sawTerminalMarker
              ? `${provider.name} (${attemptRawModelId}) returned an empty structured response.`
              : `Upstream stream ended before terminal chunk (${provider.name} / ${attemptRawModelId}).`
          );
          emptyErr.failureClass = 'EMPTY_OR_INVALID_RESPONSE' as FailureClass;
          emptyErr.providerId = provider.id;
          emptyErr.providerName = provider.name;
          throw emptyErr;
        }

        if (provider.id !== 'ollama') {
          provider.status = 'healthy';
          provider.lastError = null;
        }
        this.recordCall({
          timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }),
          client: operationType,
          provider: provider.id,
          model: attemptRawModelId,
          status: 'success',
          latencyMs: Date.now() - startTime,
          tokensIn: Math.round(JSON.stringify(messages).length / 4),
          tokensOut: Math.max(1, totalEmitted),
          clientIp,
          errorMsg: null,
        });

        const interrupted = !sawTerminalMarker && (attemptVisibleTextChars > 0 || attemptToolEvents > 0);
        if (options.tools?.length && finalized.calls.length > 0) {
          const probeCacheKey = `${provider.id}:${attemptRawModelId}:${provider.baseUrl}`;
          this.verifiedToolProbeCache.set(probeCacheKey, {
            verified: true,
            mode: 'native',
            toolName: finalized.calls[0].name || 'native_tool',
            reason: `Native tool calling observed on ${attemptRawModelId}.`,
            cachedAt: Date.now(),
          });
        }
        yield {
          type: 'done',
          ...(finishReason ? { finishReason } : {}),
          toolCalls: finalized.calls,
          parseErrors: finalized.parseErrors,
          ...(interrupted
            ? {
                interrupted: true,
                interruptReason: 'Upstream stream ended before terminal chunk (partial output recovered).',
              }
            : {}),
        };
        return;
      } catch (attemptErr: any) {
        const isEofInterruption =
          /terminal chunk|premature close|unexpected end|aborted|socket hang up/i.test(String(attemptErr?.message || ''));

        // If upstream died mid-stream AFTER yielding visible content/tool calls, recover cleanly with partial result
        if (
          !options.signal?.aborted &&
          (attemptVisibleTextChars > 0 || attemptToolEvents > 0 || assembler.hasPending()) &&
          (isEofInterruption || isTimeoutAbortSignal(reqAbort.signal))
        ) {
          const partial = assembler.finalize();
          const reason = isTimeoutAbortSignal(reqAbort.signal)
            ? 'Upstream stream timed out mid-response (partial output preserved).'
            : `Upstream stream interrupted: ${this.redactProviderError(attemptErr?.message || 'EOF', provider)}`;
          this.addSystemLog('warn', provider.name, `${attemptRawModelId}: ${reason}`);
          yield {
            type: 'done',
            ...(finishReason ? { finishReason } : {}),
            toolCalls: partial.calls,
            parseErrors: partial.parseErrors,
            interrupted: true,
            interruptReason: reason,
          };
          return;
        }

        if (reqAbort.signal.aborted) {
          throw createSignalAbortError(reqAbort.signal);
        }
        if (attemptErr?.message) {
          attemptErr.message = this.redactProviderError(attemptErr.message, provider);
        }
        const classified = classifyProviderFailure({
          httpStatus: attemptErr?.httpStatus,
          errorMessage: attemptErr?.message,
          retryAfterHeader: attemptErr?.retryAfterHeader,
          providerId: provider.id,
          hadOutput: attemptVisibleTextChars > 0 || attemptToolEvents > 0,
        });
        attemptErr.failureClass = classified.failureClass;
        if (classified.isCapacityOrCooldown && classified.cooldownMs > 0) {
          providerScheduler.markCooldown(
            provider.id,
            classified.cooldownMs,
            classified.cleanMessage,
            operationType,
            classified.httpStatus
          );
        }
        const isLongRateLimit =
          classified.failureClass === 'RATE_LIMITED' &&
          ((provider.id === 'ovh' && attempt >= 1) || classified.cooldownMs > 15000);
        const canRetry =
          attempt < maxAttempts - 1 &&
          attemptVisibleTextChars === 0 &&
          attemptToolEvents === 0 &&
          !isLongRateLimit &&
          (classified.retryable || isEofInterruption) &&
          !options.signal?.aborted;
        if (canRetry) {
          continue;
        }
        this.recordCall({
          timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }),
          client: operationType,
          provider: provider.id,
          model: attemptRawModelId,
          status: 'error',
          latencyMs: Date.now() - startTime,
          tokensIn: Math.round(JSON.stringify(messages).length / 4),
          tokensOut: totalEmitted,
          clientIp,
          errorMsg: classified.cleanMessage,
        });
        throw attemptErr;
      } finally {
        slot.release();
        if (timeoutHandle) clearTimeout(timeoutHandle);
        if (idleTimeoutHandle) clearTimeout(idleTimeoutHandle);
        if (options.signal) options.signal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  public clearToolProbeCache(modelId?: string): void {
    if (!modelId) {
      this.verifiedToolProbeCache.clear();
      return;
    }
    try {
      const resolved = this.resolveStructuredTarget(modelId);
      const cacheKey = `${resolved.provider.id}:${resolved.rawModelId}:${resolved.provider.baseUrl}`;
      this.verifiedToolProbeCache.delete(cacheKey);
    } catch {
      this.verifiedToolProbeCache.clear();
    }
  }

  /**
   * Non-destructive live 1-turn verification probe testing whether the target model
   * actually invokes a structured tool call instead of silently ignoring tools.
   */
  public async verifyModelToolCalling(
    modelId: string,
    options: { endpoint?: string; apiKey?: string; timeoutMs?: number; force?: boolean; skipCache?: boolean } = {}
  ): Promise<{
    verified: boolean;
    supported: boolean;
    toolCalled: boolean;
    toolCallObserved?: boolean;
    toolName?: string;
    mode?: 'native' | 'engine_prompt_tools';
    reason: string;
    latencyMs: number;
    rawModelId: string;
    providerId: string;
    detail: ModelToolCapabilityDetail;
    error?: string;
    cached?: boolean;
    rateLimited?: boolean;
    retryAfterSec?: number;
  }> {
    const startedAt = Date.now();
    const detail = this.getModelToolCapabilityDetail(modelId);
    const resolved = this.resolveStructuredTarget(modelId, options.endpoint, options.apiKey);
    const probeCacheKey = `${resolved.provider.id}:${resolved.rawModelId}:${resolved.provider.baseUrl}`;
    const probeCacheTtlMs = 180_000;

    if (/embed|embedding|whisper|imagen|flux|tts|stable-diffusion|rerank/i.test(resolved.rawModelId)) {
      const reason = `Model "${resolved.rawModelId}" is a non-text media/embedding endpoint and cannot execute text tool protocols.`;
      return {
        verified: false,
        supported: false,
        toolCalled: false,
        toolCallObserved: false,
        reason,
        latencyMs: Date.now() - startedAt,
        rawModelId: resolved.rawModelId,
        providerId: resolved.provider.id,
        detail,
        error: reason,
      };
    }

    const cachedEntry = this.verifiedToolProbeCache.get(probeCacheKey);
    if (!options.force && !options.skipCache && cachedEntry && Date.now() - cachedEntry.cachedAt < probeCacheTtlMs) {
      return {
        verified: true,
        supported: true,
        toolCalled: true,
        toolCallObserved: true,
        toolName: cachedEntry.toolName,
        mode: cachedEntry.mode,
        reason: `${cachedEntry.reason} (verified recently)`,
        latencyMs: Date.now() - startedAt,
        rawModelId: resolved.rawModelId,
        providerId: resolved.provider.id,
        detail: { ...detail, capability: 'verified', reason: cachedEntry.reason },
        cached: true,
      };
    }

    const activeCooldownMs = providerScheduler.getCooldownRemainingMs(resolved.provider.id);
    if (activeCooldownMs > 8000) {
      if (cachedEntry && Date.now() - cachedEntry.cachedAt < 600_000) {
        return {
          verified: true,
          supported: true,
          toolCalled: true,
          toolCallObserved: true,
          toolName: cachedEntry.toolName,
          mode: cachedEntry.mode,
          reason: `${cachedEntry.reason} (cached while provider cools down)`,
          latencyMs: Date.now() - startedAt,
          rawModelId: resolved.rawModelId,
          providerId: resolved.provider.id,
          detail: { ...detail, capability: 'verified', reason: cachedEntry.reason },
          cached: true,
        };
      }
      const retryAfterSec = Math.max(1, Math.ceil(activeCooldownMs / 1000));
      const cooldownReason = `HTTP 429: Provider is cooling down after rate limit (retry in ~${retryAfterSec}s).`;
      return {
        verified: false,
        supported: false,
        toolCalled: false,
        toolCallObserved: false,
        reason: cooldownReason,
        latencyMs: Date.now() - startedAt,
        rawModelId: resolved.rawModelId,
        providerId: resolved.provider.id,
        detail,
        error: cooldownReason,
        rateLimited: true,
        retryAfterSec,
      };
    }

    const probeTool: ToolDefinition = {
      name: 'echo_health_probe',
      description: 'Read-only health probe. Call this function immediately with status="ok".',
      riskTier: 'read_only',
      source: 'builtin',
      parameters: {
        type: 'object',
        properties: {
          status: { type: 'string', description: 'Must be "ok"' },
        },
        required: ['status'],
      },
    };

    const probeController = new AbortController();
    const timer = setTimeout(
      () => probeController.abort('timeout'),
      Math.max(3000, Math.min(35000, options.timeoutMs || 24000))
    );

    let nativeErrMsg = '';
    const isRateLimitOrQuotaError = (msg: string, err?: any): boolean => {
      if (err?.httpStatus === 429 || err?.failureClass === 'RATE_LIMITED' || err?.failureClass === 'CONCURRENCY_LIMITED' || err?.failureClass === 'QUOTA_EXHAUSTED') {
        return true;
      }
      return /HTTP 429|rate[_\s-]*limit|too many requests|QUOTA_EXHAUSTED|quota exhausted|please retry in a few seconds/i.test(msg);
    };
    const isFatalFastExitError = (msg: string, err?: any): boolean =>
      isRateLimitOrQuotaError(msg, err) ||
      /MISSING_PROVIDER_KEY|HTTP 401|HTTP 403|HTTP 404|Unauthorized|Forbidden|Invalid API key|ECONNREFUSED|ENOTFOUND|timed out|abort/i.test(msg);

    const buildTransientErrorResult = (msg: string, err?: any) => {
      const rateLimited = isRateLimitOrQuotaError(msg, err);
      if (rateLimited && cachedEntry && Date.now() - cachedEntry.cachedAt < 600_000) {
        return {
          verified: true,
          supported: true,
          toolCalled: true,
          toolCallObserved: true,
          toolName: cachedEntry.toolName,
          mode: cachedEntry.mode,
          reason: `${cachedEntry.reason} (preserved from recent verified check during provider 429 cooldown)`,
          latencyMs: Date.now() - startedAt,
          rawModelId: resolved.rawModelId,
          providerId: resolved.provider.id,
          detail: { ...detail, capability: 'verified' as const, reason: cachedEntry.reason },
          cached: true,
        };
      }
      const cooldownRem = providerScheduler.getCooldownRemainingMs(resolved.provider.id);
      const retryAfterSec = rateLimited
        ? Math.max(1, Math.ceil((cooldownRem > 0 ? cooldownRem : 5000) / 1000))
        : undefined;
      return {
        verified: false,
        supported: false,
        toolCalled: false,
        toolCallObserved: false,
        reason: msg,
        latencyMs: Date.now() - startedAt,
        rawModelId: resolved.rawModelId,
        providerId: resolved.provider.id,
        detail,
        error: msg,
        ...(rateLimited ? { rateLimited: true, retryAfterSec } : {}),
      };
    };

    const runNativeProbe = async (choice: ToolChoice): Promise<{ called: boolean; name?: string; text: string }> => {
      let called = false;
      let name: string | undefined;
      let text = '';
      for await (const chunk of this.routeAndStreamStructured(
        modelId,
        [
          {
            role: 'system',
            content: 'You are undergoing a structured tool-calling verification probe. Call echo_health_probe with {"status":"ok"} immediately without prose.',
          },
          { role: 'user', content: 'Run echo_health_probe now.' },
        ],
        {
          tools: [probeTool],
          toolChoice: choice,
          temperature: 0,
          maxTokens: resolved.provider.id === 'kilo' ? 1024 : 128,
          endpoint: options.endpoint,
          apiKey: options.apiKey,
          operationType: 'agent',
          maxAttempts: 2,
          signal: probeController.signal,
        }
      )) {
        if (chunk.type === 'tool_call_delta' && chunk.toolCallDelta?.name) {
          called = true;
          name = chunk.toolCallDelta.name;
        } else if (chunk.type === 'text' && chunk.delta) {
          text += chunk.delta;
        } else if (chunk.type === 'done') {
          if (Array.isArray(chunk.toolCalls) && chunk.toolCalls.length > 0) {
            called = true;
            name = chunk.toolCalls[0].name;
          }
        }
      }
      if (!called && text.trim()) {
        const extracted = extractPromptToolCalls(text);
        if (extracted.calls.length > 0) {
          called = true;
          name = extracted.calls[0].name;
        }
      }
      return { called, name, text };
    };

    const runPromptEngineProbe = async (): Promise<{ called: boolean; name?: string; text: string }> => {
      let text = '';
      for await (const chunk of this.routeAndStreamStructured(
        modelId,
        [
          {
            role: 'system',
            content: [
              'You are running inside LORPH Prompt Tool Engine.',
              'Call the probe tool immediately by outputting ONLY this exact tag:',
              '<lorph_tool_call>{"name":"echo_health_probe","arguments":{"status":"ok"}}</lorph_tool_call>',
            ].join('\n'),
          },
          { role: 'user', content: 'Invoke echo_health_probe now.' },
        ],
        {
          temperature: 0,
          maxTokens: resolved.provider.id === 'kilo' ? 1024 : 160,
          endpoint: options.endpoint,
          apiKey: options.apiKey,
          operationType: 'agent',
          maxAttempts: 1,
          signal: probeController.signal,
        }
      )) {
        if (chunk.type === 'text' && chunk.delta) {
          text += chunk.delta;
        } else if (chunk.type === 'tool_call_delta' && chunk.toolCallDelta?.name) {
          return { called: true, name: chunk.toolCallDelta.name, text };
        }
      }
      const extracted = extractPromptToolCalls(text);
      if (extracted.calls.length > 0) {
        return { called: true, name: extracted.calls[0].name, text };
      }
      return { called: false, text };
    };

    try {
      if (detail.capability !== 'unsupported') {
        // Single-shot 'auto' probe first (compatible across OpenAI, Anthropic, Mistral, OVH, Kilo, Groq, Ollama)
        try {
          const autoAttempt = await runNativeProbe('auto');
          if (autoAttempt.called) {
            const elapsed = Date.now() - startedAt;
            const toolName = autoAttempt.name || 'echo_health_probe';
            const reason = `Native tool calling verified (${toolName} in ${elapsed}ms).`;
            this.verifiedToolProbeCache.set(probeCacheKey, {
              verified: true,
              mode: 'native',
              toolName,
              reason,
              cachedAt: Date.now(),
            });
            return {
              verified: true,
              supported: true,
              toolCalled: true,
              toolCallObserved: true,
              toolName,
              mode: 'native',
              reason,
              latencyMs: elapsed,
              rawModelId: resolved.rawModelId,
              providerId: resolved.provider.id,
              detail: { ...detail, capability: 'verified', reason },
            };
          }
        } catch (err: any) {
          nativeErrMsg = secretVault.redactSecrets(err?.message || 'Native probe failed');
          if (isFatalFastExitError(nativeErrMsg, err)) {
            return buildTransientErrorResult(nativeErrMsg, err);
          }
        }

        // Only try explicit named toolChoice if 'auto' returned no error (gateway didn't fail) yet model emitted plain text
        if (!nativeErrMsg) {
          try {
            const namedAttempt = await runNativeProbe({ name: 'echo_health_probe' });
            if (namedAttempt.called) {
              const elapsed = Date.now() - startedAt;
              const toolName = namedAttempt.name || 'echo_health_probe';
              const reason = `Native tool calling verified (${toolName} in ${elapsed}ms).`;
              this.verifiedToolProbeCache.set(probeCacheKey, {
                verified: true,
                mode: 'native',
                toolName,
                reason,
                cachedAt: Date.now(),
              });
              return {
                verified: true,
                supported: true,
                toolCalled: true,
                toolCallObserved: true,
                toolName,
                mode: 'native',
                reason,
                latencyMs: elapsed,
                rawModelId: resolved.rawModelId,
                providerId: resolved.provider.id,
                detail: { ...detail, capability: 'verified', reason },
              };
            }
          } catch (err: any) {
            nativeErrMsg = secretVault.redactSecrets(err?.message || nativeErrMsg || 'Native forced probe failed');
            if (isFatalFastExitError(nativeErrMsg, err)) {
              return buildTransientErrorResult(nativeErrMsg, err);
            }
          }
        }
      }

      // Engine-First Fallback: test LORPH Prompt-Driven Tool Protocol (<lorph_tool_call>)
      const engineAttempt = await runPromptEngineProbe();
      const elapsed = Date.now() - startedAt;
      if (engineAttempt.called) {
        const toolName = engineAttempt.name || 'echo_health_probe';
        const reason = `LORPH Engine tool protocol verified (${toolName} in ${elapsed}ms).`;
        this.verifiedToolProbeCache.set(probeCacheKey, {
          verified: true,
          mode: 'engine_prompt_tools',
          toolName,
          reason,
          cachedAt: Date.now(),
        });
        return {
          verified: true,
          supported: true,
          toolCalled: true,
          toolCallObserved: true,
          toolName,
          mode: 'engine_prompt_tools',
          reason,
          latencyMs: elapsed,
          rawModelId: resolved.rawModelId,
          providerId: resolved.provider.id,
          detail: { ...detail, capability: 'verified', reason },
        };
      }

      const failReason = nativeErrMsg
        ? `Model could not execute tool probe (native error: ${nativeErrMsg})`
        : 'Model responded without emitting native tool calls or <lorph_tool_call> tags during live probe.';
      return {
        verified: false,
        supported: false,
        toolCalled: false,
        toolCallObserved: false,
        reason: failReason,
        latencyMs: elapsed,
        rawModelId: resolved.rawModelId,
        providerId: resolved.provider.id,
        detail: { ...detail, capability: 'unverified', reason: failReason },
        error: failReason,
      };
    } catch (err: any) {
      const cleanErr = secretVault.redactSecrets(err?.message || nativeErrMsg || 'Live tool probe failed');
      return buildTransientErrorResult(cleanErr, err);
    } finally {
      clearTimeout(timer);
    }
  }
}

export const llmRouter = new LLMRouterEngine();
