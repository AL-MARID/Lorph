import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  AnthropicMessagesAdapter,
  OllamaApiAdapter,
  OpenAICompatibleAdapter,
  sanitizeMessagesArray,
  type AdapterProviderContext,
} from '../../server/providerAdapters';
import { ToolCallAssembler } from '../../server/agent/toolCallAssembler';
import { llmRouter, sanitizeMessagesForJson } from '../../server/llmRouter';
import type { ToolDefinition } from '../../src/types';

const SAMPLE_TOOLS: ToolDefinition[] = [
  {
    name: 'workspace_read_file',
    description: 'Read a file from the active workspace',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string' },
        startLine: { type: 'number' },
      },
      required: ['path'],
    },
  },
];

describe('Phase 1 — Universal Tool Calling Adapters & Assembler', () => {
  it('preserves assistant toolCalls (even with empty text) and tool result turns in sanitizeMessagesArray & sanitizeMessagesForJson', () => {
    const raw = [
      { role: 'system', content: 'You are LORPH.' },
      { role: 'user', content: 'Read package.json' },
      {
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 'call_1', name: 'workspace_read_file', arguments: { path: 'package.json' } }],
      },
      { role: 'tool', toolCallId: 'call_1', toolName: 'workspace_read_file', content: '{"name":"lorph"}' },
      { role: 'assistant', content: '> **Connection Error** failed once' },
    ];

    const sanitizedA = sanitizeMessagesArray(raw);
    const sanitizedB = sanitizeMessagesForJson(raw);

    expect(sanitizedA).toHaveLength(4);
    expect(sanitizedA[2].role).toBe('assistant');
    expect(sanitizedA[2].toolCalls).toHaveLength(1);
    expect(sanitizedA[3].role).toBe('tool');
    expect(sanitizedA[3].content).toBe('{"name":"lorph"}');
    expect(sanitizedB).toEqual(sanitizedA);
  });

  it('serializes OpenAI Chat Completions & Responses requests with tools and assembles chunked deltas', () => {
    const adapter = new OpenAICompatibleAdapter();
    const ctx: AdapterProviderContext = {
      id: 'openai',
      name: 'OpenAI',
      baseUrl: 'https://api.openai.com/v1',
      format: 'openai',
      requiresKey: true,
      apiKey: 'sk-test',
      endpoints: { chatPath: '/chat/completions', responsesPath: '/responses' },
    };

    const reqChat = adapter.buildChatRequest(ctx, {
      rawModelId: 'gpt-4o',
      messages: [
        { role: 'user', content: 'Check tsconfig.json' },
        {
          role: 'assistant',
          content: '',
          toolCalls: [{ id: 'call_abc', name: 'workspace_read_file', arguments: { path: 'tsconfig.json' } }],
        },
        { role: 'tool', toolCallId: 'call_abc', toolName: 'workspace_read_file', content: '{"compilerOptions":{}}' },
      ],
      stream: true,
      tools: SAMPLE_TOOLS,
      toolChoice: 'auto',
      parallelToolCalls: false,
    });

    expect(reqChat.apiMode).toBe('chat_completions');
    expect(reqChat.body.tools).toHaveLength(1);
    expect(reqChat.body.tools[0].function.name).toBe('workspace_read_file');
    expect(reqChat.body.parallel_tool_calls).toBe(false);
    expect(reqChat.body.messages[1].content).toBeNull();
    expect(reqChat.body.messages[1].tool_calls[0].id).toBe('call_abc');
    expect(reqChat.body.messages[2].role).toBe('tool');
    expect(reqChat.body.messages[2].tool_call_id).toBe('call_abc');

    // Streaming delta assembly
    const assembler = new ToolCallAssembler();
    const sseLines = [
      'data: {"choices":[{"index":0,"delta":{"role":"assistant","tool_calls":[{"index":0,"id":"call_99","type":"function","function":{"name":"workspace_read_file","arguments":""}}]}}]}',
      'data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":"{\\"path\\":\\""}}]}}]}',
      'data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":"package.json\\"}"}}]}}]}',
      'data: {"choices":[{"index":0,"delta":{},"finish_reason":"tool_calls"}]}',
    ];
    for (const line of sseLines) {
      const parsed = adapter.parseStreamLine(line, 'chat_completions');
      parsed?.toolCallDeltas?.forEach((d) => assembler.pushDelta(d));
    }
    const assembled = assembler.finalize();
    expect(assembled.parseErrors).toHaveLength(0);
    expect(assembled.calls).toEqual([
      {
        id: 'call_99',
        name: 'workspace_read_file',
        arguments: { path: 'package.json' },
        rawArguments: '{"path":"package.json"}',
      },
    ]);

    // OpenAI Responses API serialization & delta parsing
    const reqResp = adapter.buildChatRequest(ctx, {
      rawModelId: 'gpt-4.1',
      messages: [
        { role: 'user', content: 'Hi' },
        {
          role: 'assistant',
          content: '',
          toolCalls: [{ id: 'fc_1', name: 'workspace_read_file', arguments: { path: 'README.md' } }],
        },
        { role: 'tool', toolCallId: 'fc_1', content: '# README' },
      ],
      stream: true,
      useResponsesApi: true,
      tools: SAMPLE_TOOLS,
    });
    expect(reqResp.apiMode).toBe('responses');
    expect(reqResp.body.input.some((i: any) => i.type === 'function_call' && i.call_id === 'fc_1')).toBe(true);
    expect(reqResp.body.input.some((i: any) => i.type === 'function_call_output' && i.output === '# README')).toBe(true);

    const respAssembler = new ToolCallAssembler();
    const d1 = adapter.parseStreamLine(
      'data: {"type":"response.output_item.added","output_index":0,"item":{"type":"function_call","call_id":"fc_2","name":"workspace_read_file","arguments":""}}',
      'responses'
    );
    const d2 = adapter.parseStreamLine(
      'data: {"type":"response.function_call_arguments.delta","output_index":0,"delta":"{\\"path\\":\\"vite.config.ts\\"}"}',
      'responses'
    );
    d1?.toolCallDeltas?.forEach((d) => respAssembler.pushDelta(d));
    d2?.toolCallDeltas?.forEach((d) => respAssembler.pushDelta(d));
    const respCalls = respAssembler.finalize();
    expect(respCalls.calls[0].id).toBe('fc_2');
    expect(respCalls.calls[0].arguments).toEqual({ path: 'vite.config.ts' });
  });

  it('captures malformed JSON arguments cleanly in ToolCallAssembler without throwing', () => {
    const assembler = new ToolCallAssembler();
    assembler.pushDelta({ index: 0, id: 'bad_1', name: 'workspace_read_file', argumentsDelta: '{"path":' });
    const result = assembler.finalize();
    expect(result.parseErrors).toHaveLength(1);
    expect(result.calls[0].parseError).toContain('Malformed JSON arguments');
  });

  it('serializes native Anthropic tool_use & tool_result blocks (never flattened) and parses streaming tool deltas', () => {
    const adapter = new AnthropicMessagesAdapter();
    const ctx: AdapterProviderContext = {
      id: 'anthropic',
      name: 'Anthropic',
      baseUrl: 'https://api.anthropic.com',
      format: 'anthropic',
      requiresKey: true,
      apiKey: 'sk-ant-test',
    };

    const req = adapter.buildChatRequest(ctx, {
      rawModelId: 'claude-sonnet-4-20250514',
      messages: [
        { role: 'system', content: 'Agent policy' },
        { role: 'user', content: 'Inspect files' },
        {
          role: 'assistant',
          content: 'Let me check',
          toolCalls: [
            { id: 'toolu_1', name: 'workspace_read_file', arguments: { path: 'a.ts' } },
            { id: 'toolu_2', name: 'workspace_read_file', arguments: { path: 'b.ts' } },
          ],
        },
        { role: 'tool', toolCallId: 'toolu_1', content: 'code a' },
        { role: 'tool', toolCallId: 'toolu_2', content: 'code b', isError: true },
      ],
      stream: true,
      tools: SAMPLE_TOOLS,
      toolChoice: 'required',
    });

    expect(req.apiMode).toBe('anthropic_messages');
    expect(req.body.system).toBe('Agent policy');
    expect(req.body.tool_choice).toEqual({ type: 'any' });
    expect(req.body.tools[0].input_schema.required).toEqual(['path']);
    expect(Array.isArray(req.body.messages[1].content)).toBe(true);
    expect(req.body.messages[1].content.filter((b: any) => b.type === 'tool_use')).toHaveLength(2);
    // Two consecutive tool results must merge into a single user message with two tool_result blocks
    expect(req.body.messages[2].role).toBe('user');
    expect(req.body.messages[2].content).toHaveLength(2);
    expect(req.body.messages[2].content[1]).toEqual({
      type: 'tool_result',
      tool_use_id: 'toolu_2',
      content: 'code b',
      is_error: true,
    });

    const assembler = new ToolCallAssembler();
    const s1 = adapter.parseStreamLine(
      'data: {"type":"content_block_start","index":1,"content_block":{"type":"tool_use","id":"toolu_stream","name":"workspace_read_file","input":{}}}'
    );
    const s2 = adapter.parseStreamLine(
      'data: {"type":"content_block_delta","index":1,"delta":{"type":"input_json_delta","partial_json":"{\\"path\\":\\"src/App.tsx\\"}"}}'
    );
    s1?.toolCallDeltas?.forEach((d) => assembler.pushDelta(d));
    s2?.toolCallDeltas?.forEach((d) => assembler.pushDelta(d));
    const finalized = assembler.finalize();
    expect(finalized.parseErrors).toHaveLength(0);
    expect(finalized.calls[0]).toMatchObject({
      id: 'toolu_stream',
      name: 'workspace_read_file',
      arguments: { path: 'src/App.tsx' },
    });
  });

  it('serializes Ollama native tools & parses tool_calls without breaking text-only chat streaming', () => {
    const adapter = new OllamaApiAdapter();
    const ctx: AdapterProviderContext = {
      id: 'ollama',
      name: 'Ollama Local',
      baseUrl: 'http://127.0.0.1:11434/api/chat',
      format: 'ollama',
      requiresKey: false,
      apiKey: '',
    };

    const req = adapter.buildChatRequest(ctx, {
      rawModelId: 'qwen3:8b',
      messages: [
        { role: 'user', content: 'List files' },
        {
          role: 'assistant',
          content: '',
          toolCalls: [{ id: 'oc_1', name: 'workspace_read_file', arguments: { path: 'server.ts' } }],
        },
        { role: 'tool', toolName: 'workspace_read_file', content: 'import express...' },
      ],
      stream: true,
      tools: SAMPLE_TOOLS,
    });

    expect(req.apiMode).toBe('ollama_chat');
    expect(req.body.tools[0].function.name).toBe('workspace_read_file');
    expect(req.body.messages[1].tool_calls[0].function.arguments).toEqual({ path: 'server.ts' });
    expect(req.body.messages[2]).toEqual({
      role: 'tool',
      content: 'import express...',
      tool_name: 'workspace_read_file',
    });

    const toolLine = adapter.parseStreamLine(
      JSON.stringify({
        message: {
          role: 'assistant',
          content: '',
          tool_calls: [{ function: { name: 'workspace_read_file', arguments: { path: 'package.json' } } }],
        },
        done: false,
      })
    );
    expect(toolLine?.toolCalls?.[0].name).toBe('workspace_read_file');
    expect(toolLine?.toolCalls?.[0].arguments).toEqual({ path: 'package.json' });

    // Normal text-only chat regression check
    const oai = new OpenAICompatibleAdapter();
    const textDelta = oai.parseStreamLine(
      'data: {"choices":[{"delta":{"content":"Hello LORPH","reasoning":"Thinking..."}}]}',
      'chat_completions'
    );
    expect(textDelta?.content).toBe('Hello LORPH');
    expect(textDelta?.reasoning).toBe('Thinking...');
  });

  it('classifies model tool capability accurately without overclaiming support', () => {
    expect(llmRouter.getModelToolCapability('openai/gpt-4o')).toBe('verified');
    expect(llmRouter.getModelToolCapability('anthropic/claude-sonnet-4-20250514')).toBe('verified');
    expect(llmRouter.getModelToolCapability('deepseek/deepseek-reasoner')).toBe('unsupported');
    expect(llmRouter.getModelToolCapability('aihorde/koboldcpp/LLaMA2-13B-Tiefighter')).toBe('unsupported');
    expect(llmRouter.getModelToolCapability('unknown-custom-model-v1')).toBe('unverified');
  });
});

describe('Tool Probe 429 Protection & Caching', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    llmRouter.clearToolProbeCache();
  });

  it('fast-exits on HTTP 429 without cascading into fallback probe attempts', async () => {
    llmRouter.clearToolProbeCache();
    const streamSpy = vi
      .spyOn(llmRouter, 'routeAndStreamStructured')
      .mockImplementation(async function* () {
        const err: any = new Error('HTTP 429: API rate limit exceeded');
        err.httpStatus = 429;
        err.failureClass = 'RATE_LIMITED';
        throw err;
      });

    const res = await llmRouter.verifyModelToolCalling('ovh/Mistral-Small-3.2-24B-Instruct-2506', {
      skipCache: true,
    });

    expect(streamSpy).toHaveBeenCalledTimes(1);
    expect(res.verified).toBe(false);
    expect(res.supported).toBe(false);
    expect(res.rateLimited).toBe(true);
    expect(res.retryAfterSec).toBeGreaterThanOrEqual(1);
    expect(res.reason).toContain('HTTP 429');
  });

  it('caches verified tool calling checks to prevent redundant rate-limit bursts', async () => {
    llmRouter.clearToolProbeCache();
    const streamSpy = vi
      .spyOn(llmRouter, 'routeAndStreamStructured')
      .mockImplementation(async function* () {
        yield {
          type: 'done',
          finishReason: 'tool_calls',
          toolCalls: [{ id: 'tc_probe_1', name: 'echo_health_probe', arguments: { status: 'ok' } }],
          parseErrors: [],
        };
      });

    const first = await llmRouter.verifyModelToolCalling('ovh/Mistral-Small-3.2-24B-Instruct-2506');
    expect(first.verified).toBe(true);
    expect(first.supported).toBe(true);
    expect(first.cached).toBeUndefined();
    expect(streamSpy).toHaveBeenCalledTimes(1);

    const second = await llmRouter.verifyModelToolCalling('ovh/Mistral-Small-3.2-24B-Instruct-2506');
    expect(second.verified).toBe(true);
    expect(second.supported).toBe(true);
    expect(second.cached).toBe(true);
    expect(streamSpy).toHaveBeenCalledTimes(1);
  });
});
