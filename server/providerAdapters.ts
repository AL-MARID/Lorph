import type { ToolCall, ToolCallDelta, ToolChoice, ToolDefinition } from '../src/types';

export type SupportedProtocol = 'openai' | 'anthropic' | 'ollama';
export type AuthMethod = 'bearer' | 'x-api-key' | 'custom_header' | 'none';

export interface ProviderEndpointOverrides {
  modelsPath?: string;
  chatPath?: string;
  responsesPath?: string;
  messagesPath?: string;
}

export interface ModelCapabilities {
  streaming?: boolean;
  tools?: boolean;
  vision?: boolean;
  reasoning?: boolean;
  jsonMode?: boolean;
}

export interface NormalizedDiscoveredModel {
  modelId: string;
  displayName?: string;
  description?: string;
  contextWindow?: number;
  maxOutputTokens?: number;
  inputCapabilities?: string[];
  outputCapabilities?: string[];
  capabilities?: ModelCapabilities;
  metadata?: Record<string, string | number | boolean>;
}

export interface AdapterProviderContext {
  id: string;
  name: string;
  baseUrl: string;
  format: SupportedProtocol | 'gemini' | 'aihorde';
  requiresKey: boolean;
  authMethod?: AuthMethod;
  authHeaderName?: string;
  apiKey: string;
  customHeaders?: Record<string, string>;
  endpoints?: ProviderEndpointOverrides;
  timeoutMs?: number;
  supportsDiscovery?: boolean;
}

export interface BuiltAdapterRequest {
  url: string;
  headers: Record<string, string>;
  body: Record<string, any>;
  apiMode: 'chat_completions' | 'responses' | 'anthropic_messages' | 'ollama_chat';
}

export interface StreamParsedDelta {
  content: string;
  reasoning: string;
  toolCallDeltas?: ToolCallDelta[];
  toolCalls?: ToolCall[];
  finishReason?: string;
  done?: boolean;
}

export interface ProtocolMetadataDescriptor {
  protocol: SupportedProtocol;
  label: string;
  description: string;
  defaultAuthMethod: AuthMethod;
  supportsModelsDiscovery: boolean;
  supportedEndpointFields: Array<'modelsPath' | 'chatPath' | 'responsesPath' | 'messagesPath'>;
  defaultEndpoints: ProviderEndpointOverrides;
}

const SENSITIVE_HEADER_NAME_RE =
  /^(?:authorization|proxy-authorization|x-api-key|api-key|apikey|x-auth-token|x-access-token|x-secret|cookie|set-cookie|.*(?:token|secret|password|key).*)$/i;

export function isSensitiveHeaderName(name: string): boolean {
  const n = String(name || '').trim();
  if (!n) return false;
  if (/^(?:anthropic-version|anthropic-beta|openai-organization|openai-project|x-title|http-referer|user-agent|accept|content-type)$/i.test(n)) {
    return false;
  }
  return SENSITIVE_HEADER_NAME_RE.test(n);
}

export function sanitizeCustomHeaders(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const key = String(k || '').replace(/[\r\n\0]/g, '').trim();
    const val = String(v ?? '').replace(/[\r\n\0]/g, '').trim();
    if (!key || !val) continue;
    if (!/^[A-Za-z0-9\-_]+$/.test(key)) continue;
    if (/^(?:host|content-length|connection|transfer-encoding)$/i.test(key)) continue;
    clean[key] = val;
  }
  return clean;
}

export function maskHeadersForClient(headers?: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers || {})) {
    if (isSensitiveHeaderName(k)) {
      out[k] = v.length > 8 ? `${v.slice(0, 4)}...${v.slice(-4)}` : '[REDACTED]';
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function splitNonSecretHeaders(headers?: Record<string, string>): Record<string, string> {
  const safe: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers || {})) {
    if (!isSensitiveHeaderName(k)) {
      safe[k] = v;
    }
  }
  return safe;
}

export function normalizeRelativeApiPath(rawPath?: string): { ok: boolean; normalized?: string; error?: string } {
  if (rawPath === undefined || rawPath === null) {
    return { ok: true, normalized: undefined };
  }
  const trimmed = String(rawPath).trim();
  if (!trimmed) {
    return { ok: true, normalized: undefined };
  }
  if (/[\r\n\0\s]/.test(trimmed)) {
    return { ok: false, error: 'Endpoint path must not contain whitespace or control characters' };
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) || trimmed.startsWith('//') || trimmed.includes('@')) {
    return {
      ok: false,
      error: 'Endpoint path override must be a relative path (starting with /), not a full URL',
    };
  }
  if (trimmed.includes('..')) {
    return { ok: false, error: 'Endpoint path override must not contain directory traversal (..)' };
  }
  const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return { ok: true, normalized: withLeadingSlash };
}

export function sanitizeEndpointOverrides(
  raw: unknown
): { ok: boolean; normalized?: ProviderEndpointOverrides; error?: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: true, normalized: {} };
  }
  const src = raw as Record<string, unknown>;
  const fields: Array<keyof ProviderEndpointOverrides> = [
    'modelsPath',
    'chatPath',
    'responsesPath',
    'messagesPath',
  ];
  const out: ProviderEndpointOverrides = {};
  for (const field of fields) {
    if (src[field] !== undefined) {
      const res = normalizeRelativeApiPath(typeof src[field] === 'string' ? (src[field] as string) : '');
      if (!res.ok) {
        return { ok: false, error: `${field}: ${res.error}` };
      }
      if (res.normalized) {
        out[field] = res.normalized;
      }
    }
  }
  return { ok: true, normalized: out };
}

export function joinBaseUrlAndPath(baseUrl: string, apiPath: string): string {
  const cleanBase = String(baseUrl || '').trim().replace(/\/+$/, '');
  const cleanPath = String(apiPath || '').trim();
  if (!cleanPath) return cleanBase;
  const normalizedPath = cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`;

  // Prevent duplicated /v1/v1 or /api/api or exact suffix duplication
  if (cleanBase.toLowerCase().endsWith(normalizedPath.toLowerCase())) {
    return cleanBase;
  }
  const versionedMatch = normalizedPath.match(/^(\/(?:v\d+|api))(\/.*)$/);
  if (versionedMatch) {
    const [, prefix, tail] = versionedMatch;
    if (cleanBase.toLowerCase().endsWith(prefix.toLowerCase())) {
      return `${cleanBase}${tail}`;
    }
  }
  return `${cleanBase}${normalizedPath}`;
}

function buildAuthHeaders(ctx: AdapterProviderContext, fallbackMethod: AuthMethod): Record<string, string> {
  const headers: Record<string, string> = {};
  const extra = sanitizeCustomHeaders(ctx.customHeaders);
  Object.assign(headers, extra);

  const method = ctx.authMethod || (ctx.requiresKey ? fallbackMethod : ctx.apiKey ? fallbackMethod : 'none');
  const key = String(ctx.apiKey || '').trim();
  if (!key || method === 'none') {
    return headers;
  }

  if (method === 'x-api-key') {
    headers['x-api-key'] = key;
  } else if (method === 'custom_header') {
    const hName = String(ctx.authHeaderName || '').replace(/[\r\n\0]/g, '').trim();
    const validName = /^[A-Za-z0-9\-_]+$/.test(hName) ? hName : 'X-API-Key';
    headers[validName] = key;
  } else {
    headers['Authorization'] = `Bearer ${key}`;
  }
  return headers;
}

function sanitizeJsonText(input: string): string {
  if (!input) return '';
  const wellFormed =
    typeof (input as any).toWellFormed === 'function'
      ? (input as any).toWellFormed()
      : input.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '');
  return wellFormed.replace(/\u0000/g, '');
}

const VISION_MODEL_RE =
  /(?:gemini-(?:1\.5|2(?:\.\d+)?|3(?:\.\d+)?|flash|pro)|gemma-4|gpt-4o|gpt-4\.1|gpt-4-turbo|gpt-5|o3(?:-|$)|o4(?:-|$)|claude-(?:3|4|sonnet|opus|haiku)|llama-3\.2-\d+b-vision|llama-4|qwen[\w.-]*vl|pixtral|command-a-vision|aya-vision|llava|minicpm-v|mistral-small-3\.[12]|internvl|phi-3\.5-vision|phi-4-multimodal)/i;

export function detectModelSupportsVision(
  providerId: string,
  rawModelId: string,
  explicitCaps?: ModelCapabilities
): boolean {
  if (typeof explicitCaps?.vision === 'boolean') return explicitCaps.vision;
  const id = `${providerId || ''}/${rawModelId || ''}`.toLowerCase();
  if (/(?:text-only|embedding|whisper|tts|rerank|moderation|code-only|codex)/i.test(id)) return false;
  return VISION_MODEL_RE.test(id);
}

function parseDataImageUrl(url: string): { mimeType: string; base64: string } | null {
  const m = String(url || '').match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/s);
  if (!m) return null;
  return { mimeType: m[1].toLowerCase(), base64: m[2].replace(/\s+/g, '') };
}

function stripImageBlocksToText(content: any): string {
  if (!Array.isArray(content)) return typeof content === 'string' ? content : String(content ?? '');
  const parts: string[] = [];
  for (const p of content) {
    if (typeof p === 'string') parts.push(p);
    else if (p?.type === 'text' && typeof p.text === 'string') parts.push(p.text);
    else if (p?.type === 'image_url' || p?.type === 'image') {
      parts.push('[Image omitted: selected model does not support multimodal vision]');
    }
  }
  return parts.join('\n').trim();
}

export function sanitizeMessagesArray(messages: any[]): any[] {
  if (!Array.isArray(messages)) return [];
  const cleaned: any[] = [];
  const ERROR_PLACEHOLDER_RE =
    /^\s*>\s*\*\*(?:Connection Error|خطأ في الاتصال|Empty Model Response|استجابة فارغة من النموذج)/i;

  for (const msg of messages) {
    if (!msg || typeof msg !== 'object') continue;
    const hasToolCalls =
      (Array.isArray(msg.toolCalls) && msg.toolCalls.length > 0) ||
      (Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0);
    const hasToolUseBlock =
      Array.isArray(msg.content) &&
      msg.content.some((p: any) => p?.type === 'tool_use' || p?.type === 'tool_result');

    if (msg.role === 'tool') {
      const safeContent =
        typeof msg.content === 'string'
          ? sanitizeJsonText(msg.content)
          : msg.content !== undefined
          ? msg.content
          : '';
      cleaned.push({ ...msg, content: safeContent });
      continue;
    }

    let nextMsg = msg;
    if (typeof msg.content === 'string') {
      const safeStr = sanitizeJsonText(msg.content);
      if (
        msg.role === 'assistant' &&
        !hasToolCalls &&
        (!safeStr.trim() || ERROR_PLACEHOLDER_RE.test(safeStr))
      ) {
        continue;
      }
      nextMsg = { ...msg, content: safeStr };
    } else if (Array.isArray(msg.content)) {
      const safeParts = msg.content.map((part: any) =>
        part && typeof part.text === 'string'
          ? { ...part, text: sanitizeJsonText(part.text) }
          : part
      );
      const combinedText = safeParts
        .map((p: any) => (typeof p?.text === 'string' ? p.text : ''))
        .join('')
        .trim();
      if (msg.role === 'assistant' && !combinedText && !hasToolCalls && !hasToolUseBlock) continue;
      nextMsg = { ...msg, content: safeParts };
    } else if (msg.role === 'assistant') {
      if (!hasToolCalls) continue;
      nextMsg = { ...msg, content: '' };
    }

    if (
      nextMsg.role === 'user' &&
      !hasToolUseBlock &&
      cleaned.length > 0 &&
      cleaned[cleaned.length - 1].role === 'user' &&
      typeof nextMsg.content === 'string' &&
      typeof cleaned[cleaned.length - 1].content === 'string'
    ) {
      cleaned[cleaned.length - 1] = nextMsg;
    } else {
      cleaned.push(nextMsg);
    }
  }
  return cleaned;
}

function extractReasoningFromChoice(choiceOrObj: any): string {
  const direct =
    choiceOrObj?.delta?.reasoning ??
    choiceOrObj?.delta?.reasoning_content ??
    choiceOrObj?.delta?.thinking ??
    choiceOrObj?.message?.reasoning ??
    choiceOrObj?.message?.reasoning_content ??
    choiceOrObj?.message?.thinking ??
    choiceOrObj?.reasoning ??
    choiceOrObj?.reasoning_content ??
    choiceOrObj?.thinking;
  if (typeof direct === 'string' && direct.length > 0) return direct;
  const details = choiceOrObj?.delta?.reasoning_details ?? choiceOrObj?.message?.reasoning_details;
  if (Array.isArray(details)) {
    return details
      .map((d: any) => (typeof d?.text === 'string' ? d.text : typeof d?.summary === 'string' ? d.summary : ''))
      .filter(Boolean)
      .join('');
  }
  return '';
}

function extractContentText(rawContent: any): string {
  if (typeof rawContent === 'string') return rawContent;
  if (Array.isArray(rawContent)) {
    return rawContent
      .map((part: any) =>
        typeof part === 'string'
          ? part
          : typeof part?.text === 'string'
          ? part.text
          : typeof part?.content === 'string'
          ? part.content
          : ''
      )
      .filter(Boolean)
      .join('');
  }
  return '';
}

export interface ProviderAdapter {
  readonly metadata: ProtocolMetadataDescriptor;
  buildModelsDiscoveryRequest(ctx: AdapterProviderContext): { url: string; headers: Record<string, string> } | null;
  parseModelsDiscoveryResponse(json: unknown, ctx: AdapterProviderContext): NormalizedDiscoveredModel[];
  buildChatRequest(
    ctx: AdapterProviderContext,
    params: {
      rawModelId: string;
      messages: any[];
      temperature?: number;
      maxTokens?: number;
      contextWindow?: number;
      stream: boolean;
      useResponsesApi?: boolean;
      tools?: ToolDefinition[];
      toolChoice?: ToolChoice;
      parallelToolCalls?: boolean;
    }
  ): BuiltAdapterRequest;
  parseStreamLine(line: string, apiMode: BuiltAdapterRequest['apiMode']): StreamParsedDelta | null;
  parseNonStreamResponse(
    rawText: string,
    apiMode: BuiltAdapterRequest['apiMode']
  ): { ok: boolean; preview: string; toolCalls?: ToolCall[] };
}

export class OpenAICompatibleAdapter implements ProviderAdapter {
  public readonly metadata: ProtocolMetadataDescriptor = {
    protocol: 'openai',
    label: 'OpenAI Compatible API',
    description: 'Standard OpenAI Chat Completions (/chat/completions), optional Responses (/responses), and /models.',
    defaultAuthMethod: 'bearer',
    supportsModelsDiscovery: true,
    supportedEndpointFields: ['modelsPath', 'chatPath', 'responsesPath'],
    defaultEndpoints: {
      modelsPath: '/models',
      chatPath: '/chat/completions',
    },
  };

  public buildModelsDiscoveryRequest(ctx: AdapterProviderContext) {
    if (ctx.supportsDiscovery === false) return null;
    const modelsPath = ctx.endpoints?.modelsPath || '/models';
    const url = joinBaseUrlAndPath(ctx.baseUrl, modelsPath);
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...buildAuthHeaders(ctx, 'bearer'),
    };
    return { url, headers };
  }

  public parseModelsDiscoveryResponse(json: unknown): NormalizedDiscoveredModel[] {
    if (!json || typeof json !== 'object') {
      throw new Error('Invalid JSON structure from OpenAI /models discovery endpoint');
    }
    const obj = json as any;
    const arr = Array.isArray(json)
      ? json
      : Array.isArray(obj.data)
      ? obj.data
      : Array.isArray(obj.models)
      ? obj.models
      : null;
    if (!arr) {
      throw new Error('Models response does not contain data[] or models[] array');
    }
    const out: NormalizedDiscoveredModel[] = [];
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const modelId = String(item.id || item.name || '').trim();
      if (!modelId) continue;

      const ctxWin =
        typeof item.context_length === 'number' && item.context_length > 0
          ? item.context_length
          : typeof item.context_window === 'number' && item.context_window > 0
          ? item.context_window
          : typeof item.max_context_length === 'number' && item.max_context_length > 0
          ? item.max_context_length
          : undefined;
      const maxOut =
        typeof item.max_output_tokens === 'number' && item.max_output_tokens > 0
          ? item.max_output_tokens
          : typeof item.max_completion_tokens === 'number' && item.max_completion_tokens > 0
          ? item.max_completion_tokens
          : undefined;

      const capabilities: ModelCapabilities = {};
      if (typeof item.capabilities?.vision === 'boolean') capabilities.vision = item.capabilities.vision;
      if (typeof item.capabilities?.tools === 'boolean') {
        capabilities.tools = item.capabilities.tools;
      } else if (typeof item.capabilities?.tool_calling === 'boolean') {
        capabilities.tools = item.capabilities.tool_calling;
      }
      if (typeof item.capabilities?.reasoning === 'boolean') capabilities.reasoning = item.capabilities.reasoning;
      if (typeof item.capabilities?.streaming === 'boolean') capabilities.streaming = item.capabilities.streaming;
      if (typeof item.capabilities?.json_mode === 'boolean') {
        capabilities.jsonMode = item.capabilities.json_mode;
      } else if (typeof item.capabilities?.jsonMode === 'boolean') {
        capabilities.jsonMode = item.capabilities.jsonMode;
      }

      const entry: NormalizedDiscoveredModel = {
        modelId,
        ...(typeof item.display_name === 'string' && item.display_name.trim()
          ? { displayName: item.display_name.trim() }
          : {}),
        ...(typeof item.description === 'string' && item.description.trim()
          ? { description: item.description.trim() }
          : {}),
        ...(ctxWin !== undefined ? { contextWindow: ctxWin } : {}),
        ...(maxOut !== undefined ? { maxOutputTokens: maxOut } : {}),
        ...(Object.keys(capabilities).length > 0 ? { capabilities } : {}),
        ...(item.owned_by ? { metadata: { ownedBy: String(item.owned_by) } } : {}),
      };
      out.push(entry);
    }
    return out;
  }

  public buildChatRequest(
    ctx: AdapterProviderContext,
    params: {
      rawModelId: string;
      messages: any[];
      temperature?: number;
      maxTokens?: number;
      stream: boolean;
      useResponsesApi?: boolean;
      tools?: ToolDefinition[];
      toolChoice?: ToolChoice;
      parallelToolCalls?: boolean;
    }
  ): BuiltAdapterRequest {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept-Encoding': 'identity',
      ...buildAuthHeaders(ctx, 'bearer'),
    };
    const safeMessages = sanitizeMessagesArray(params.messages);
    const hasTools = Array.isArray(params.tools) && params.tools.length > 0;

    const useResponses = Boolean(params.useResponsesApi && ctx.endpoints?.responsesPath);
    if (useResponses && ctx.endpoints?.responsesPath) {
      const url = joinBaseUrlAndPath(ctx.baseUrl, ctx.endpoints.responsesPath);
      const inputItems: any[] = [];
      for (const msg of safeMessages) {
        if (msg.role === 'tool') {
          inputItems.push({
            type: 'function_call_output',
            call_id: msg.toolCallId || msg.tool_call_id || '',
            output: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content ?? ''),
          });
          continue;
        }
        const toolCalls: ToolCall[] = Array.isArray(msg.toolCalls) ? msg.toolCalls : [];
        if (msg.role === 'assistant' && toolCalls.length > 0) {
          const txt = extractContentText(msg.content);
          if (txt.trim()) {
            inputItems.push({ role: 'assistant', content: txt });
          }
          for (const tc of toolCalls) {
            inputItems.push({
              type: 'function_call',
              call_id: tc.id,
              name: tc.name,
              arguments: tc.rawArguments ?? JSON.stringify(tc.arguments ?? {}),
            });
          }
          continue;
        }
        inputItems.push({
          role: msg.role,
          content: msg.content,
        });
      }

      const body: Record<string, any> = {
        model: params.rawModelId,
        input: inputItems,
        stream: params.stream,
        ...(typeof params.maxTokens === 'number' ? { max_output_tokens: params.maxTokens } : {}),
        ...(typeof params.temperature === 'number' ? { temperature: params.temperature } : {}),
        ...(hasTools
          ? {
              tools: params.tools!.map((t) => ({
                type: 'function',
                name: t.name,
                description: t.description,
                parameters: {
                  ...(t.parameters || {}),
                  type: 'object',
                  properties: t.parameters?.properties || {},
                },
              })),
              ...(params.toolChoice
                ? {
                    tool_choice:
                      typeof params.toolChoice === 'object'
                        ? { type: 'function', name: params.toolChoice.name }
                        : params.toolChoice,
                  }
                : {}),
              ...(typeof params.parallelToolCalls === 'boolean'
                ? { parallel_tool_calls: params.parallelToolCalls }
                : {}),
            }
          : {}),
      };
      return { url, headers, body, apiMode: 'responses' };
    }

    const cleanBase = ctx.baseUrl.replace(/\/+$/, '');
    const customChatPath = ctx.endpoints?.chatPath;
    const url = customChatPath
      ? joinBaseUrlAndPath(cleanBase, customChatPath)
      : cleanBase.endsWith('/chat/completions')
      ? cleanBase
      : `${cleanBase}/chat/completions`;

    const formattedMessages = safeMessages.map((msg) => {
      if (msg.role === 'tool') {
        return {
          role: 'tool',
          tool_call_id: msg.toolCallId || msg.tool_call_id || '',
          ...(msg.toolName || msg.name ? { name: msg.toolName || msg.name } : {}),
          content: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content ?? ''),
        };
      }
      const toolCalls: ToolCall[] = Array.isArray(msg.toolCalls) ? msg.toolCalls : [];
      if (msg.role === 'assistant' && toolCalls.length > 0) {
        const textContent = extractContentText(msg.content);
        return {
          role: 'assistant',
          content: textContent || null,
          tool_calls: toolCalls.map((tc) => ({
            id: tc.id,
            type: 'function',
            function: {
              name: tc.name,
              arguments: tc.rawArguments ?? JSON.stringify(tc.arguments ?? {}),
            },
          })),
        };
      }
      const modelSupportsVision = detectModelSupportsVision(ctx.id, params.rawModelId);
      const safeUserContent =
        Array.isArray(msg.content) && !modelSupportsVision
          ? stripImageBlocksToText(msg.content)
          : msg.content;
      return {
        role: msg.role,
        content: safeUserContent,
      };
    });

    const isOpenAiReasoning = ctx.id === 'openai' && /^(?:o[1-9]|gpt-5)/i.test(params.rawModelId);
    const body: Record<string, any> = {
      model: params.rawModelId,
      messages: formattedMessages,
      stream: params.stream,
      ...(isOpenAiReasoning
        ? { max_completion_tokens: params.maxTokens ?? 8192 }
        : {
            ...(typeof params.temperature === 'number' ? { temperature: params.temperature } : { temperature: 0.7 }),
            ...(typeof params.maxTokens === 'number' ? { max_tokens: params.maxTokens } : { max_tokens: 8192 }),
          }),
      ...(hasTools
        ? {
            tools: params.tools!.map((t) => ({
              type: 'function',
              function: {
                name: t.name,
                description: t.description,
                parameters: {
                  ...(t.parameters || {}),
                  type: 'object',
                  properties: t.parameters?.properties || {},
                },
              },
            })),
            ...(params.toolChoice
              ? {
                  tool_choice:
                    typeof params.toolChoice === 'object'
                      ? { type: 'function', function: { name: params.toolChoice.name } }
                      : params.toolChoice,
                }
              : {}),
            ...(typeof params.parallelToolCalls === 'boolean' && !isOpenAiReasoning && ctx.id !== 'gemini'
              ? { parallel_tool_calls: params.parallelToolCalls }
              : {}),
          }
        : {}),
    };
    return { url, headers, body, apiMode: 'chat_completions' };
  }

  public parseStreamLine(line: string, apiMode: BuiltAdapterRequest['apiMode']): StreamParsedDelta | null {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith(':')) return null;

    if (trimmed.startsWith('data:')) {
      const jsonStr = trimmed.slice(5).trim();
      if (!jsonStr || jsonStr === '[DONE]') return jsonStr === '[DONE]' ? { content: '', reasoning: '', done: true } : null;
      const parsed = JSON.parse(jsonStr);
      if (parsed.error) {
        const streamErr: any = new Error(parsed.error.message || JSON.stringify(parsed.error));
        if (typeof parsed.error.code === 'number') streamErr.httpStatus = parsed.error.code;
        throw streamErr;
      }
      if (apiMode === 'responses' || String(parsed.type || '').startsWith('response.')) {
        if (parsed.type === 'response.output_text.delta' && typeof parsed.delta === 'string') {
          return { content: parsed.delta, reasoning: '' };
        }
        if (parsed.type === 'response.reasoning_summary_text.delta' && typeof parsed.delta === 'string') {
          return { content: '', reasoning: parsed.delta };
        }
        if (parsed.type === 'response.output_item.added' && parsed.item?.type === 'function_call') {
          return {
            content: '',
            reasoning: '',
            toolCallDeltas: [
              {
                index: typeof parsed.output_index === 'number' ? parsed.output_index : 0,
                id: String(parsed.item.call_id || parsed.item.id || ''),
                name: String(parsed.item.name || ''),
                argumentsDelta: typeof parsed.item.arguments === 'string' ? parsed.item.arguments : '',
              },
            ],
          };
        }
        if (parsed.type === 'response.function_call_arguments.delta' && typeof parsed.delta === 'string') {
          return {
            content: '',
            reasoning: '',
            toolCallDeltas: [
              {
                index: typeof parsed.output_index === 'number' ? parsed.output_index : 0,
                id: parsed.call_id || parsed.item_id || undefined,
                argumentsDelta: parsed.delta,
              },
            ],
          };
        }
        if (parsed.type === 'response.completed') {
          return { content: '', reasoning: '', done: true, finishReason: 'completed' };
        }
        return null;
      }
      const choice = parsed.choices?.[0];
      const textOut =
        extractContentText(choice?.delta?.content) ||
        extractContentText(choice?.message?.content) ||
        extractContentText(choice?.text);
      const reasoningOut = extractReasoningFromChoice(choice);
      const finishReason = typeof choice?.finish_reason === 'string' ? choice.finish_reason : undefined;

      const deltaToolCalls = Array.isArray(choice?.delta?.tool_calls)
        ? choice.delta.tool_calls.map((tc: any): ToolCallDelta => ({
            index: typeof tc.index === 'number' ? tc.index : 0,
            ...(tc.id ? { id: String(tc.id) } : {}),
            ...(tc.function?.name ? { name: String(tc.function.name) } : {}),
            ...(typeof tc.function?.arguments === 'string'
              ? { argumentsDelta: tc.function.arguments }
              : tc.function?.arguments && typeof tc.function.arguments === 'object' && !Array.isArray(tc.function.arguments)
              ? { parsedArguments: tc.function.arguments }
              : {}),
          }))
        : undefined;

      const msgToolCalls = Array.isArray(choice?.message?.tool_calls)
        ? choice.message.tool_calls.map((tc: any, idx: number): ToolCall => {
            const rawArgs = typeof tc.function?.arguments === 'string'
              ? tc.function.arguments
              : JSON.stringify(tc.function?.arguments ?? {});
            let parsedArgs: Record<string, any> = {};
            let parseError: string | undefined;
            try {
              const p = typeof tc.function?.arguments === 'string' ? JSON.parse(rawArgs || '{}') : tc.function?.arguments;
              if (p && typeof p === 'object' && !Array.isArray(p)) parsedArgs = p;
              else parseError = 'Tool arguments must be a JSON object';
            } catch (e: any) {
              parseError = e?.message || 'Invalid tool arguments JSON';
            }
            return {
              id: String(tc.id || `call_${idx}`),
              name: String(tc.function?.name || ''),
              arguments: parsedArgs,
              rawArguments: rawArgs,
              ...(parseError ? { parseError } : {}),
            };
          })
        : undefined;

      if (textOut || reasoningOut || deltaToolCalls?.length || msgToolCalls?.length || finishReason) {
        return {
          content: textOut,
          reasoning: reasoningOut,
          ...(deltaToolCalls?.length ? { toolCallDeltas: deltaToolCalls } : {}),
          ...(msgToolCalls?.length ? { toolCalls: msgToolCalls } : {}),
          ...(finishReason ? { finishReason } : {}),
        };
      }
      return null;
    }

    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      const parsed = JSON.parse(trimmed);
      if (parsed.error) {
        const streamErr: any = new Error(parsed.error.message || JSON.stringify(parsed.error));
        if (typeof parsed.error.code === 'number') streamErr.httpStatus = parsed.error.code;
        throw streamErr;
      }
      const choice = parsed.choices?.[0];
      const textOut =
        extractContentText(parsed.message?.content) ||
        extractContentText(choice?.message?.content) ||
        extractContentText(choice?.delta?.content) ||
        extractContentText(choice?.text);
      const reasoningOut = extractReasoningFromChoice(parsed) || extractReasoningFromChoice(choice);
      const finishReason = typeof choice?.finish_reason === 'string' ? choice.finish_reason : undefined;

      const deltaToolCalls = Array.isArray(choice?.delta?.tool_calls)
        ? choice.delta.tool_calls.map((tc: any): ToolCallDelta => ({
            index: typeof tc.index === 'number' ? tc.index : 0,
            ...(tc.id ? { id: String(tc.id) } : {}),
            ...(tc.function?.name ? { name: String(tc.function.name) } : {}),
            ...(typeof tc.function?.arguments === 'string'
              ? { argumentsDelta: tc.function.arguments }
              : tc.function?.arguments && typeof tc.function.arguments === 'object' && !Array.isArray(tc.function.arguments)
              ? { parsedArguments: tc.function.arguments }
              : {}),
          }))
        : undefined;

      const rawMsgCalls = Array.isArray(choice?.message?.tool_calls)
        ? choice.message.tool_calls
        : Array.isArray(parsed.message?.tool_calls)
        ? parsed.message.tool_calls
        : undefined;
      const msgToolCalls = Array.isArray(rawMsgCalls)
        ? rawMsgCalls.map((tc: any, idx: number): ToolCall => {
            const rawArgs = typeof tc.function?.arguments === 'string'
              ? tc.function.arguments
              : JSON.stringify(tc.function?.arguments ?? {});
            let parsedArgs: Record<string, any> = {};
            let parseError: string | undefined;
            try {
              const p = typeof tc.function?.arguments === 'string' ? JSON.parse(rawArgs || '{}') : tc.function?.arguments;
              if (p && typeof p === 'object' && !Array.isArray(p)) parsedArgs = p;
              else parseError = 'Tool arguments must be a JSON object';
            } catch (e: any) {
              parseError = e?.message || 'Invalid tool arguments JSON';
            }
            return {
              id: String(tc.id || `call_${idx}`),
              name: String(tc.function?.name || ''),
              arguments: parsedArgs,
              rawArguments: rawArgs,
              ...(parseError ? { parseError } : {}),
            };
          })
        : undefined;

      if (textOut || reasoningOut || deltaToolCalls?.length || msgToolCalls?.length || finishReason) {
        return {
          content: textOut,
          reasoning: reasoningOut,
          ...(deltaToolCalls?.length ? { toolCallDeltas: deltaToolCalls } : {}),
          ...(msgToolCalls?.length ? { toolCalls: msgToolCalls } : {}),
          ...(finishReason ? { finishReason } : {}),
        };
      }
    }
    return null;
  }

  public parseNonStreamResponse(rawText: string, apiMode: BuiltAdapterRequest['apiMode']) {
    try {
      const parsed = JSON.parse(rawText);
      if (apiMode === 'responses' && Array.isArray(parsed.output)) {
        const parts: string[] = [];
        const toolCalls: ToolCall[] = [];
        for (const item of parsed.output) {
          if (item?.type === 'function_call') {
            let argsObj: Record<string, any> = {};
            try {
              argsObj = typeof item.arguments === 'string' ? JSON.parse(item.arguments || '{}') : (item.arguments || {});
            } catch {}
            toolCalls.push({
              id: String(item.call_id || item.id || `call_${toolCalls.length}`),
              name: String(item.name || ''),
              arguments: argsObj,
              rawArguments: typeof item.arguments === 'string' ? item.arguments : JSON.stringify(argsObj),
            });
          } else if (Array.isArray(item?.content)) {
            for (const c of item.content) {
              if (typeof c?.text === 'string') parts.push(c.text);
            }
          }
        }
        const out = parts.join('').trim();
        if (out || toolCalls.length > 0) {
          return { ok: true, preview: out ? out.slice(0, 80) : `[tool_calls: ${toolCalls.length}]`, ...(toolCalls.length ? { toolCalls } : {}) };
        }
      }
      const choice = parsed.choices?.[0];
      const msg = choice?.message;
      const content = extractContentText(msg?.content) || extractContentText(choice?.delta?.content) || choice?.text || '';
      const reasoning = extractReasoningFromChoice(choice);
      const rawToolCalls = Array.isArray(msg?.tool_calls) ? msg.tool_calls : [];
      const toolCalls: ToolCall[] = rawToolCalls.map((tc: any, idx: number) => {
        const rawArgs = typeof tc.function?.arguments === 'string' ? tc.function.arguments : JSON.stringify(tc.function?.arguments ?? {});
        let parsedArgs: Record<string, any> = {};
        try {
          parsedArgs = typeof tc.function?.arguments === 'string' ? JSON.parse(rawArgs || '{}') : (tc.function?.arguments || {});
        } catch {}
        return {
          id: String(tc.id || `call_${idx}`),
          name: String(tc.function?.name || ''),
          arguments: parsedArgs,
          rawArguments: rawArgs,
        };
      });
      const out = String(content || reasoning || '').trim();
      if (out || toolCalls.length > 0) {
        return {
          ok: true,
          preview: out ? out.slice(0, 80) : `[tool_calls: ${toolCalls.length}]`,
          ...(toolCalls.length ? { toolCalls } : {}),
        };
      }
      return { ok: false, preview: '' };
    } catch {
      if (rawText.includes('data:') && (rawText.includes('"content"') || rawText.includes('"reasoning"') || rawText.includes('"tool_calls"'))) {
        return { ok: true, preview: 'OK (SSE)' };
      }
      return { ok: false, preview: '' };
    }
  }
}

export class AnthropicMessagesAdapter implements ProviderAdapter {
  public readonly metadata: ProtocolMetadataDescriptor = {
    protocol: 'anthropic',
    label: 'Anthropic Messages API',
    description: 'Native Anthropic Messages API (/v1/messages) with x-api-key, anthropic-version, and text/thinking deltas.',
    defaultAuthMethod: 'x-api-key',
    supportsModelsDiscovery: true,
    supportedEndpointFields: ['messagesPath', 'modelsPath'],
    defaultEndpoints: {
      messagesPath: '/v1/messages',
      modelsPath: '/v1/models',
    },
  };

  public buildModelsDiscoveryRequest(ctx: AdapterProviderContext) {
    if (ctx.supportsDiscovery === false) return null;
    const cleanBase = ctx.baseUrl.replace(/\/+$/, '');
    let url: string;
    if (ctx.endpoints?.modelsPath) {
      url = joinBaseUrlAndPath(cleanBase, ctx.endpoints.modelsPath);
    } else if (cleanBase.endsWith('/v1/messages')) {
      url = cleanBase.replace(/\/messages$/, '/models');
    } else {
      url = joinBaseUrlAndPath(cleanBase, '/v1/models');
    }
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'anthropic-version': '2023-06-01',
      ...buildAuthHeaders(ctx, 'x-api-key'),
    };
    return { url, headers };
  }

  public parseModelsDiscoveryResponse(json: unknown): NormalizedDiscoveredModel[] {
    if (!json || typeof json !== 'object') {
      throw new Error('Invalid JSON structure from Anthropic /v1/models endpoint');
    }
    const obj = json as any;
    const arr = Array.isArray(obj.data) ? obj.data : Array.isArray(json) ? json : null;
    if (!arr) {
      throw new Error('Anthropic models response does not contain data[] array');
    }
    const out: NormalizedDiscoveredModel[] = [];
    for (const m of arr) {
      if (!m || typeof m !== 'object') continue;
      const modelId = String(m.id || '').trim();
      if (!modelId) continue;
      out.push({
        modelId,
        ...(typeof m.display_name === 'string' && m.display_name.trim()
          ? { displayName: m.display_name.trim() }
          : {}),
        ...(typeof m.max_tokens === 'number' && m.max_tokens > 0
          ? { maxOutputTokens: m.max_tokens }
          : {}),
      });
    }
    return out;
  }

  public buildChatRequest(
    ctx: AdapterProviderContext,
    params: {
      rawModelId: string;
      messages: any[];
      temperature?: number;
      maxTokens?: number;
      stream: boolean;
      tools?: ToolDefinition[];
      toolChoice?: ToolChoice;
      parallelToolCalls?: boolean;
    }
  ): BuiltAdapterRequest {
    const cleanBase = ctx.baseUrl.replace(/\/+$/, '');
    const customMsgPath = ctx.endpoints?.messagesPath || ctx.endpoints?.chatPath;
    const url = customMsgPath
      ? joinBaseUrlAndPath(cleanBase, customMsgPath)
      : cleanBase.endsWith('/v1/messages')
      ? cleanBase
      : joinBaseUrlAndPath(cleanBase, '/v1/messages');

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept-Encoding': 'identity',
      'anthropic-version': '2023-06-01',
      ...buildAuthHeaders(ctx, 'x-api-key'),
    };

    const safeMessages = sanitizeMessagesArray(params.messages);
    const systemParts: string[] = [];
    const anthropicMessages: Array<{ role: 'user' | 'assistant'; content: Array<Record<string, any>> }> = [];

    const appendAnthropicMsg = (role: 'user' | 'assistant', blocks: Array<Record<string, any>>) => {
      if (blocks.length === 0) return;
      const last = anthropicMessages[anthropicMessages.length - 1];
      if (last && last.role === role) {
        last.content.push(...blocks);
      } else {
        anthropicMessages.push({ role, content: blocks });
      }
    };

    for (const msg of safeMessages) {
      if (msg.role === 'system') {
        const sysTxt = extractContentText(msg.content).trim();
        if (sysTxt) systemParts.push(sysTxt);
        continue;
      }

      if (msg.role === 'tool') {
        appendAnthropicMsg('user', [
          {
            type: 'tool_result',
            tool_use_id: msg.toolCallId || msg.tool_call_id || '',
            content: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content ?? ''),
            ...(msg.isError ? { is_error: true } : {}),
          },
        ]);
        continue;
      }

      const role: 'user' | 'assistant' = msg.role === 'assistant' ? 'assistant' : 'user';
      const blocks: Array<Record<string, any>> = [];

      const modelSupportsVision = detectModelSupportsVision(ctx.id, params.rawModelId);
      if (typeof msg.content === 'string') {
        if (msg.content.trim()) blocks.push({ type: 'text', text: msg.content });
      } else if (Array.isArray(msg.content)) {
        for (const p of msg.content) {
          if (!p || typeof p !== 'object') continue;
          if (p.type === 'image_url' && p.image_url?.url) {
            if (!modelSupportsVision) {
              blocks.push({
                type: 'text',
                text: '[Image omitted: selected model does not support multimodal vision]',
              });
              continue;
            }
            const parsedImg = parseDataImageUrl(p.image_url.url);
            if (parsedImg) {
              blocks.push({
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: parsedImg.mimeType,
                  data: parsedImg.base64,
                },
              });
            }
          } else {
            blocks.push(p);
          }
        }
      }

      if (role === 'assistant' && Array.isArray(msg.toolCalls)) {
        for (const tc of msg.toolCalls as ToolCall[]) {
          blocks.push({
            type: 'tool_use',
            id: tc.id,
            name: tc.name,
            input: tc.arguments && typeof tc.arguments === 'object' ? tc.arguments : {},
          });
        }
      }

      appendAnthropicMsg(role, blocks);
    }

    if (anthropicMessages.length === 0 || anthropicMessages[0].role !== 'user') {
      anthropicMessages.unshift({ role: 'user', content: [{ type: 'text', text: 'Hello' }] });
    }

    // Preserve concise string form when no structured blocks exist in simple chat turns
    const normalizedMessages = anthropicMessages.map((m) =>
      m.content.length === 1 && m.content[0].type === 'text'
        ? { role: m.role, content: String(m.content[0].text) }
        : m
    );

    const hasTools = Array.isArray(params.tools) && params.tools.length > 0;
    const body: Record<string, any> = {
      model: params.rawModelId,
      ...(systemParts.length > 0 ? { system: systemParts.join('\n\n') } : {}),
      messages: normalizedMessages,
      max_tokens: params.maxTokens ?? 4096,
      ...(typeof params.temperature === 'number' ? { temperature: params.temperature } : {}),
      ...(hasTools
        ? {
            tools: params.tools!.map((t) => ({
              name: t.name,
              description: t.description,
              input_schema: t.parameters,
            })),
            ...(params.toolChoice
              ? {
                  tool_choice:
                    typeof params.toolChoice === 'object'
                      ? { type: 'tool', name: params.toolChoice.name }
                      : params.toolChoice === 'required'
                      ? { type: 'any' }
                      : { type: params.toolChoice },
                }
              : {}),
          }
        : {}),
      stream: params.stream,
    };

    return { url, headers, body, apiMode: 'anthropic_messages' };
  }

  public parseStreamLine(line: string): StreamParsedDelta | null {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith(':') || trimmed.startsWith('event:')) return null;
    if (!trimmed.startsWith('data:')) return null;

    const jsonStr = trimmed.slice(5).trim();
    if (!jsonStr || jsonStr === '[DONE]') return jsonStr === '[DONE]' ? { content: '', reasoning: '', done: true } : null;
    const parsed = JSON.parse(jsonStr);
    if (parsed.error) {
      const streamErr: any = new Error(parsed.error.message || JSON.stringify(parsed.error));
      if (typeof parsed.error.code === 'number') streamErr.httpStatus = parsed.error.code;
      throw streamErr;
    }
    if (parsed.type === 'content_block_start' && parsed.content_block?.type === 'tool_use') {
      return {
        content: '',
        reasoning: '',
        toolCallDeltas: [
          {
            index: typeof parsed.index === 'number' ? parsed.index : 0,
            id: String(parsed.content_block.id || ''),
            name: String(parsed.content_block.name || ''),
          },
        ],
      };
    }
    if (parsed.type === 'content_block_delta' && parsed.delta) {
      if (parsed.delta.type === 'text_delta' && typeof parsed.delta.text === 'string') {
        return { content: parsed.delta.text, reasoning: '' };
      }
      if (parsed.delta.type === 'thinking_delta' && typeof parsed.delta.thinking === 'string') {
        return { content: '', reasoning: parsed.delta.thinking };
      }
      if (parsed.delta.type === 'input_json_delta' && typeof parsed.delta.partial_json === 'string') {
        return {
          content: '',
          reasoning: '',
          toolCallDeltas: [
            {
              index: typeof parsed.index === 'number' ? parsed.index : 0,
              argumentsDelta: parsed.delta.partial_json,
            },
          ],
        };
      }
    }
    if (parsed.type === 'message_delta' && parsed.delta?.stop_reason) {
      return { content: '', reasoning: '', finishReason: String(parsed.delta.stop_reason) };
    }
    if (parsed.type === 'message_stop') {
      return { content: '', reasoning: '', done: true };
    }
    return null;
  }

  public parseNonStreamResponse(rawText: string) {
    try {
      const parsed = JSON.parse(rawText);
      if (Array.isArray(parsed.content)) {
        const textPart = parsed.content.filter((b: any) => b?.type === 'text').map((b: any) => b.text).join('');
        const thinkPart = parsed.content.filter((b: any) => b?.type === 'thinking').map((b: any) => b.thinking).join('');
        const toolCalls: ToolCall[] = parsed.content
          .filter((b: any) => b?.type === 'tool_use')
          .map((b: any, idx: number) => ({
            id: String(b.id || `toolu_${idx}`),
            name: String(b.name || ''),
            arguments: b.input && typeof b.input === 'object' ? b.input : {},
            rawArguments: JSON.stringify(b.input ?? {}),
          }));
        const out = String(textPart || thinkPart).trim();
        if (out || toolCalls.length > 0) {
          return {
            ok: true,
            preview: out ? out.slice(0, 80) : `[tool_use: ${toolCalls.length}]`,
            ...(toolCalls.length ? { toolCalls } : {}),
          };
        }
      }
      return { ok: false, preview: '' };
    } catch {
      if (rawText.includes('data:') && (rawText.includes('"text_delta"') || rawText.includes('"tool_use"'))) {
        return { ok: true, preview: 'OK (SSE)' };
      }
      return { ok: false, preview: '' };
    }
  }
}

export class OllamaApiAdapter implements ProviderAdapter {
  public readonly metadata: ProtocolMetadataDescriptor = {
    protocol: 'ollama',
    label: 'Ollama API',
    description: 'Native Ollama chat (/api/chat) and local/cloud model tag discovery (/api/tags).',
    defaultAuthMethod: 'bearer',
    supportsModelsDiscovery: true,
    supportedEndpointFields: ['modelsPath', 'chatPath'],
    defaultEndpoints: {
      modelsPath: '/api/tags',
      chatPath: '/api/chat',
    },
  };

  public buildModelsDiscoveryRequest(ctx: AdapterProviderContext) {
    if (ctx.supportsDiscovery === false) return null;
    const cleanBase = ctx.baseUrl.replace(/\/+$/, '');
    let url: string;
    if (ctx.endpoints?.modelsPath) {
      url = joinBaseUrlAndPath(cleanBase, ctx.endpoints.modelsPath);
    } else if (cleanBase.endsWith('/api/chat') || cleanBase.endsWith('/api/generate')) {
      url = cleanBase.replace(/\/api\/(?:chat|generate)$/, '/api/tags');
    } else {
      url = joinBaseUrlAndPath(cleanBase, '/api/tags');
    }
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...buildAuthHeaders(ctx, 'bearer'),
    };
    return { url, headers };
  }

  public parseModelsDiscoveryResponse(json: unknown): NormalizedDiscoveredModel[] {
    if (!json || typeof json !== 'object') {
      throw new Error('Invalid JSON structure from Ollama /api/tags endpoint');
    }
    const obj = json as any;
    const arr = Array.isArray(obj.models) ? obj.models : Array.isArray(obj.data) ? obj.data : null;
    if (!arr) {
      throw new Error('Ollama discovery response does not contain models[] or data[] array');
    }
    const out: NormalizedDiscoveredModel[] = [];
    for (const m of arr) {
      if (!m || typeof m !== 'object') continue;
      const modelId = String(m.model || m.id || m.name || '').trim();
      if (!modelId) continue;

      const metadata: Record<string, string | number | boolean> = {};
      if (typeof m.size === 'number') metadata.sizeBytes = m.size;
      if (typeof m.modified_at === 'string' && m.modified_at) metadata.modifiedAt = m.modified_at;
      if (typeof m.details?.family === 'string' && m.details.family) metadata.family = m.details.family;
      if (typeof m.details?.parameter_size === 'string' && m.details.parameter_size) {
        metadata.parameterSize = m.details.parameter_size;
      }
      if (typeof m.details?.quantization_level === 'string' && m.details.quantization_level) {
        metadata.quantization = m.details.quantization_level;
      }

      const descParts = [
        typeof m.details?.family === 'string' ? m.details.family : '',
        typeof m.details?.parameter_size === 'string' ? m.details.parameter_size : '',
        typeof m.details?.quantization_level === 'string' ? m.details.quantization_level : '',
      ].filter(Boolean);

      out.push({
        modelId,
        ...(descParts.length > 0 ? { description: descParts.join(' · ') } : {}),
        ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
      });
    }
    return out;
  }

  public buildChatRequest(
    ctx: AdapterProviderContext,
    params: {
      rawModelId: string;
      messages: any[];
      temperature?: number;
      maxTokens?: number;
      contextWindow?: number;
      stream: boolean;
      tools?: ToolDefinition[];
    }
  ): BuiltAdapterRequest {
    const cleanBase = ctx.baseUrl.replace(/\/+$/, '');
    const customChatPath = ctx.endpoints?.chatPath;
    const url = customChatPath
      ? joinBaseUrlAndPath(cleanBase, customChatPath)
      : cleanBase.endsWith('/api/chat') || cleanBase.endsWith('/api/generate')
      ? cleanBase
      : joinBaseUrlAndPath(cleanBase, '/api/chat');

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept-Encoding': 'identity',
      ...buildAuthHeaders(ctx, 'bearer'),
    };
    const safeMessages = sanitizeMessagesArray(params.messages).map((msg) => {
      if (msg.role === 'tool') {
        return {
          role: 'tool',
          content: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content ?? ''),
          ...(msg.toolName || msg.name ? { tool_name: msg.toolName || msg.name } : {}),
        };
      }
      const toolCalls: ToolCall[] = Array.isArray(msg.toolCalls) ? msg.toolCalls : [];
      if (msg.role === 'assistant' && toolCalls.length > 0) {
        return {
          role: 'assistant',
          content: extractContentText(msg.content),
          tool_calls: toolCalls.map((tc) => ({
            id: tc.id,
            type: 'function',
            function: {
              name: tc.name,
              arguments: tc.arguments || {},
            },
          })),
        };
      }
      const modelSupportsVision = detectModelSupportsVision(ctx.id, params.rawModelId);
      const images: string[] = [];
      if (Array.isArray(msg.content) && modelSupportsVision) {
        for (const p of msg.content) {
          if (p?.type === 'image_url' && p.image_url?.url) {
            const parsedImg = parseDataImageUrl(p.image_url.url);
            if (parsedImg) images.push(parsedImg.base64);
          }
        }
      }
      return {
        role: msg.role,
        content:
          Array.isArray(msg.content) && !modelSupportsVision
            ? stripImageBlocksToText(msg.content)
            : extractContentText(msg.content),
        ...(images.length > 0 ? { images } : {}),
      };
    });

    const hasTools = Array.isArray(params.tools) && params.tools.length > 0;
    const body: Record<string, any> = {
      model: params.rawModelId,
      messages: safeMessages,
      stream: params.stream,
      ...(hasTools
        ? {
            tools: params.tools!.map((t) => ({
              type: 'function',
              function: {
                name: t.name,
                description: t.description,
                parameters: t.parameters,
              },
            })),
          }
        : {}),
      options: {
        temperature: typeof params.temperature === 'number' ? params.temperature : 0.7,
        ...(typeof params.maxTokens === 'number' && params.maxTokens > 0 ? { num_predict: params.maxTokens } : {}),
        ...(typeof params.contextWindow === 'number' && params.contextWindow > 0
          ? { num_ctx: Math.min(262144, Math.max(512, Math.round(params.contextWindow))) }
          : {}),
      },
    };
    return { url, headers, body, apiMode: 'ollama_chat' };
  }

  public parseStreamLine(line: string): StreamParsedDelta | null {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith(':')) return null;
    const jsonStr = trimmed.startsWith('data:') ? trimmed.slice(5).trim() : trimmed;
    if (!jsonStr || jsonStr === '[DONE]') return jsonStr === '[DONE]' ? { content: '', reasoning: '', done: true } : null;
    if (!jsonStr.startsWith('{')) return null;

    const parsed = JSON.parse(jsonStr);
    if (parsed.error) {
      const streamErr: any = new Error(parsed.error?.message || String(parsed.error));
      if (typeof parsed.error?.code === 'number') streamErr.httpStatus = parsed.error.code;
      throw streamErr;
    }
    const choice = parsed.choices?.[0];
    const content =
      extractContentText(parsed.message?.content) ||
      extractContentText(parsed.response) ||
      extractContentText(choice?.delta?.content) ||
      extractContentText(choice?.message?.content);
    const reasoning = extractReasoningFromChoice(parsed) || extractReasoningFromChoice(choice);
    const rawToolCalls = Array.isArray(parsed.message?.tool_calls)
      ? parsed.message.tool_calls
      : Array.isArray(choice?.message?.tool_calls)
      ? choice.message.tool_calls
      : [];
    const toolCalls: ToolCall[] = rawToolCalls.map((tc: any, idx: number) => {
      const rawArgs = tc.function?.arguments;
      let argsObj: Record<string, any> = {};
      let parseError: string | undefined;
      if (typeof rawArgs === 'string') {
        try {
          argsObj = JSON.parse(rawArgs || '{}');
        } catch (e: any) {
          parseError = e?.message || 'Invalid JSON arguments';
        }
      } else if (rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs)) {
        argsObj = rawArgs;
      }
      return {
        id: String(tc.id || `ollama_call_${idx}`),
        name: String(tc.function?.name || ''),
        arguments: argsObj,
        rawArguments: typeof rawArgs === 'string' ? rawArgs : JSON.stringify(argsObj),
        ...(parseError ? { parseError } : {}),
      };
    });
    const deltaToolCalls: ToolCallDelta[] | undefined = Array.isArray(choice?.delta?.tool_calls)
      ? choice.delta.tool_calls.map((tc: any): ToolCallDelta => ({
          index: typeof tc.index === 'number' ? tc.index : 0,
          ...(tc.id ? { id: String(tc.id) } : {}),
          ...(tc.function?.name ? { name: String(tc.function.name) } : {}),
          ...(typeof tc.function?.arguments === 'string'
            ? { argumentsDelta: tc.function.arguments }
            : tc.function?.arguments && typeof tc.function.arguments === 'object' && !Array.isArray(tc.function.arguments)
            ? { parsedArguments: tc.function.arguments }
            : {}),
        }))
      : undefined;

    const finishReason = parsed.done_reason || choice?.finish_reason;
    if (content || reasoning || toolCalls.length > 0 || (deltaToolCalls && deltaToolCalls.length > 0) || finishReason) {
      return {
        content,
        reasoning,
        ...(toolCalls.length > 0 ? { toolCalls } : {}),
        ...(deltaToolCalls && deltaToolCalls.length > 0 ? { toolCallDeltas: deltaToolCalls } : {}),
        done: Boolean(parsed.done),
        ...(finishReason ? { finishReason: String(finishReason) } : {}),
      };
    }
    return parsed.done ? { content: '', reasoning: '', done: true } : null;
  }

  public parseNonStreamResponse(rawText: string) {
    try {
      const parsed = JSON.parse(rawText);
      const out = String(parsed.message?.content || parsed.response || '').trim();
      const rawToolCalls = Array.isArray(parsed.message?.tool_calls) ? parsed.message.tool_calls : [];
      const toolCalls: ToolCall[] = rawToolCalls.map((tc: any, idx: number) => ({
        id: String(tc.id || `ollama_call_${idx}`),
        name: String(tc.function?.name || ''),
        arguments:
          tc.function?.arguments && typeof tc.function.arguments === 'object'
            ? tc.function.arguments
            : {},
        rawArguments:
          typeof tc.function?.arguments === 'string'
            ? tc.function.arguments
            : JSON.stringify(tc.function?.arguments ?? {}),
      }));
      if (out || toolCalls.length > 0) {
        return {
          ok: true,
          preview: out ? out.slice(0, 80) : `[tool_calls: ${toolCalls.length}]`,
          ...(toolCalls.length ? { toolCalls } : {}),
        };
      }
      return { ok: false, preview: '' };
    } catch {
      return { ok: false, preview: '' };
    }
  }
}

const ADAPTER_REGISTRY = new Map<string, ProviderAdapter>();

export function registerProviderAdapter(adapter: ProviderAdapter): void {
  ADAPTER_REGISTRY.set(adapter.metadata.protocol, adapter);
}

registerProviderAdapter(new OpenAICompatibleAdapter());
registerProviderAdapter(new AnthropicMessagesAdapter());
registerProviderAdapter(new OllamaApiAdapter());

export function getProviderAdapter(protocol: string): ProviderAdapter {
  const normalized = (protocol || 'openai').toLowerCase().trim();
  return ADAPTER_REGISTRY.get(normalized) || ADAPTER_REGISTRY.get('openai')!;
}

export function isSupportedProtocol(protocol: string): protocol is SupportedProtocol {
  return ADAPTER_REGISTRY.has(String(protocol || '').toLowerCase().trim());
}

export function listSupportedProtocols(): ProtocolMetadataDescriptor[] {
  return Array.from(ADAPTER_REGISTRY.values()).map((a) => a.metadata);
}
