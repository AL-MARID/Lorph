import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { AgentLoop, type AgentStreamEvent } from '../../server/agent/agentLoop';
import { AgentRuntime } from '../../server/agent/agentRuntime';
import { agentStore } from '../../server/agent/agentStore';
import { filesystemService } from '../../server/agent/filesystemService';
import {
  resolveMcpToolRiskTier,
} from '../../server/agent/mcpManager';
import { policyEngine } from '../../server/agent/policyEngine';
import { projectIntelligence } from '../../server/agent/projectIntelligence';
import { extractPromptToolCalls } from '../../server/agent/promptToolProtocol';
import { TaskGraph } from '../../server/agent/taskGraph';
import { toolRegistry } from '../../server/agent/toolRegistry';
import { workspaceManager } from '../../server/agent/workspaceManager';
import {
  OllamaApiAdapter,
  OpenAICompatibleAdapter,
  type AdapterProviderContext,
} from '../../server/providerAdapters';
import type { McpServerItem, StructuredStreamChunk, WorkspaceInfo } from '../../src/types';

describe('LORPH Master Directive Phases 1–5 Verification Suite', () => {
  let tmpProjectDir = '';
  let workspace: WorkspaceInfo;

  beforeAll(() => {
    tmpProjectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lorph-overhaul-test-'));
    fs.mkdirSync(path.join(tmpProjectDir, 'src'), { recursive: true });
    fs.mkdirSync(path.join(tmpProjectDir, 'node_modules', 'ignored-pkg'), { recursive: true });

    fs.writeFileSync(
      path.join(tmpProjectDir, 'package.json'),
      JSON.stringify(
        {
          name: 'overhaul-fixture',
          version: '1.0.0',
          scripts: { dev: 'vite', test: 'vitest run' },
          dependencies: { react: '^19.0.0' },
        },
        null,
        2
      ),
      'utf8'
    );
    fs.writeFileSync(
      path.join(tmpProjectDir, 'tsconfig.json'),
      JSON.stringify({ compilerOptions: { target: 'ES2022', strict: true } }),
      'utf8'
    );
    fs.writeFileSync(
      path.join(tmpProjectDir, 'src', 'engine.ts'),
      [
        'export interface EngineConfig {',
        '  retries: number;',
        '}',
        'export function computeAlphaScore(input: number): number {',
        '  return input * 42;',
        '}',
        'export const ENV_DOC_HINT = "Never hardcode secrets in .env or lorph.db";',
        '',
      ].join('\n'),
      'utf8'
    );
    fs.writeFileSync(
      path.join(tmpProjectDir, 'node_modules', 'ignored-pkg', 'index.js'),
      'export function computeAlphaScore() { return -1; }\n',
      'utf8'
    );
    fs.writeFileSync(path.join(tmpProjectDir, '.env'), 'LORPH_MASTER_KEY=secret-test-value\n', 'utf8');

    // Create >4MB test file (~4.4 MB) for chunked large-file reading test
    const linePayload = 'const sampleDataRow = "lorph_large_file_chunked_streaming_line_content";\n';
    const repeatCount = Math.ceil((4.4 * 1024 * 1024) / Buffer.byteLength(linePayload, 'utf8'));
    const fd = fs.openSync(path.join(tmpProjectDir, 'huge.log'), 'w');
    const chunkBlock = linePayload.repeat(1000);
    let writtenLines = 0;
    while (writtenLines < repeatCount) {
      fs.writeSync(fd, chunkBlock);
      writtenLines += 1000;
    }
    fs.writeSync(fd, 'FINAL_TAIL_MARKER_LINE\n');
    fs.closeSync(fd);

    // Binary fixture
    fs.writeFileSync(
      path.join(tmpProjectDir, 'blob.bin'),
      Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x00, 0x01, 0x02, 0x00, 0xde, 0xad, 0xbe, 0xef])
    );

    workspace = workspaceManager.registerWorkspace({
      name: 'Overhaul Fixture',
      rootPath: tmpProjectDir,
      activate: true,
    });
  });

  afterAll(() => {
    workspaceManager.deleteWorkspace(workspace.id);
    fs.rmSync(tmpProjectDir, { recursive: true, force: true });
  });

  // A. PolicyEngine false-positive fix vs credential protection
  it('allows docs/code discussing .env or lorph.db while blocking real credential paths', () => {
    const codeWrite = policyEngine.evaluateToolCall({
      toolName: 'workspace_write_file',
      args: {
        path: 'src/docs.ts',
        content: '// Remember to keep .env and lorph.db out of git\nexport const note = ".env.example";\n',
      },
      riskTier: 'workspace_write',
      approvalMode: 'smart',
      workspace,
    });
    expect(codeWrite.allowed).toBe(true);

    const directEnvRead = policyEngine.evaluateToolCall({
      toolName: 'workspace_read_file',
      args: { path: '.env' },
      riskTier: 'read_only',
      approvalMode: 'autonomous',
      workspace,
    });
    expect(directEnvRead.allowed).toBe(false);
    expect(directEnvRead.reason).toContain('POLICY_BLOCKED');

    const directDbRead = policyEngine.evaluateToolCall({
      toolName: 'fs_read',
      args: { path: '/app/data/lorph.db' },
      riskTier: 'read_only',
      approvalMode: 'autonomous',
      workspace,
    });
    expect(directDbRead.allowed).toBe(false);
    expect(directDbRead.reason).toContain('POLICY_BLOCKED');
  });

  // B. Provider adapter NDJSON + empty schema normalization + Ollama OpenAI delta format
  it('normalizes empty tool parameters and parses OpenAI NDJSON + Ollama OpenAI-style tool_calls', () => {
    const oai = new OpenAICompatibleAdapter();
    const ctx: AdapterProviderContext = {
      id: 'test-oai',
      name: 'TestOAI',
      baseUrl: 'https://example.invalid/v1',
      format: 'openai',
      requiresKey: false,
      apiKey: 'test-key',
      endpoints: { chatPath: '/chat/completions', responsesPath: '/responses' },
    };

    const built = oai.buildChatRequest(ctx, {
      rawModelId: 'gpt-4o-mini',
      messages: [{ role: 'user', content: 'hi' }],
      stream: true,
      tools: [
        {
          name: 'project_overview',
          description: 'Inspect stack',
          parameters: { type: 'object', properties: {} },
        },
      ],
    });
    const reqJson = typeof built.body === 'string' ? JSON.parse(built.body) : built.body;
    expect(reqJson.tools[0].function.parameters.type).toBe('object');
    expect(reqJson.tools[0].function.parameters.properties).toEqual({});

    // NDJSON non-SSE delta tool_call with object arguments
    const ndjsonLine = JSON.stringify({
      choices: [
        {
          delta: {
            tool_calls: [
              {
                index: 0,
                id: 'tc_obj_1',
                function: { name: 'project_overview', arguments: { depth: 2 } },
              },
            ],
          },
          finish_reason: null,
        },
      ],
    });
    const parsedOai = oai.parseStreamLine(ndjsonLine, 'chat_completions');
    expect(parsedOai).not.toBeNull();
    expect(parsedOai?.toolCallDeltas?.[0]?.name).toBe('project_overview');
    expect(parsedOai?.toolCallDeltas?.[0]?.parsedArguments).toEqual({ depth: 2 });

    // Ollama adapter handling OpenAI-style delta.tool_calls
    const ollama = new OllamaApiAdapter();
    const parsedOllama = ollama.parseStreamLine(ndjsonLine);
    expect(parsedOllama?.toolCallDeltas?.[0]?.name).toBe('project_overview');
    expect(parsedOllama?.toolCallDeltas?.[0]?.parsedArguments).toEqual({ depth: 2 });
  });

  // C. Reasoning anti-spam & non-retryable early stop
  it('suppresses single-token reasoning spam (The/Let/Now) and trips abort on repeated validation errors', async () => {
    const events: AgentStreamEvent[] = [];
    let turn = 0;

    const loop = new AgentLoop({
      streamStructured: async function* (): AsyncGenerator<StructuredStreamChunk> {
        turn += 1;
        // Single tokens like "The", " ", "Let" must NOT emit analysis_started
        yield { type: 'reasoning', delta: 'The' };
        yield { type: 'reasoning', delta: ' ' };
        yield { type: 'reasoning', delta: 'Let' };
        yield { type: 'reasoning', delta: ' ' };
        yield { type: 'reasoning', delta: 'Now' };

        if (turn === 1) {
          // Real reasoning sentence should emit analysis_started once
          yield {
            type: 'reasoning',
            delta: ' inspecting the project configuration files carefully.',
          };
        }

        // Invalid missing required parameter on workspace_write_file repeatedly
        yield {
          type: 'done',
          toolCalls: [
            {
              id: `tc_invalid_${turn}`,
              name: 'workspace_write_file',
              arguments: { path: 'src/broken.ts' }, // missing required `content`
            },
          ],
        };
      },
    });

    const run = agentStore.createRun({
      sessionId: 'sess_spam_guard',
      workspaceId: workspace.id,
      workspaceRoot: workspace.rootPath,
      model: 'test-model',
      approvalMode: 'autonomous',
      goal: 'Test anti-spam and non-retryable failure guard',
      maxSteps: 12,
      executionAvailable: false,
      executionReason: 'test',
    });

    await loop.executeRun({
      runId: run.id,
      sessionId: run.sessionId,
      goal: run.goal,
      model: run.model,
      approvalMode: 'autonomous',
      workspace,
      maxSteps: 12,
      signal: new AbortController().signal,
      emit: (e) => events.push(e),
    });

    const snap = agentStore.getRunSnapshot(run.id)!;
    expect(snap.status).toBe('failed');
    expect(turn).toBeLessThanOrEqual(3); // aborted early, did NOT burn 12 steps

    const analysisEvents = events.filter(
      (e): e is Extract<AgentStreamEvent, { type: 'activity_event' }> =>
        e.type === 'activity_event' && e.event.type === 'analysis_started'
    );
    expect(analysisEvents.length).toBe(1);
    expect((analysisEvents[0].event as any).detail).not.toBe('The');
  });

  // C2. Checkpoint persistence & SQLite resumeRun continuation
  it('saves checkpoint on budget stop and resumes cleanly via AgentRuntime.resumeRun', async () => {
    let turn = 0;
    const runtime = new AgentRuntime({
      streamStructured: async function* (): AsyncGenerator<StructuredStreamChunk> {
        turn += 1;
        if (turn <= 2) {
          yield {
            type: 'done',
            toolCalls: [
              {
                id: `tc_read_${turn}`,
                name: 'workspace_read_file',
                arguments: { path: 'src/engine.ts', startLine: 1, endLine: 4 },
              },
            ],
          };
          return;
        }
        yield { type: 'text', delta: 'Resumed and completed cleanly.' };
        yield { type: 'done' };
      },
    });
    const created = await runtime.startRun({
      sessionId: 'sess_resume_ckpt',
      goal: 'Pause at 2 steps then resume from SQLite checkpoint',
      model: 'test-model',
      workspaceId: workspace.id,
      approvalMode: 'autonomous',
      maxSteps: 2,
    });

    // Wait for initial run to hit maxSteps=2 and save checkpoint
    await new Promise<void>((resolve) => {
      const check = () => {
        const s = agentStore.getRunSnapshot(created.id);
        if (s && s.status === 'paused') return resolve();
        setTimeout(check, 20);
      };
      check();
    });

    const pausedSnap = agentStore.getRunSnapshot(created.id)!;
    expect(pausedSnap.status).toBe('paused');
    expect(pausedSnap.checkpoint).toBeTruthy();
    expect(pausedSnap.checkpoint?.stepIndex).toBe(2);

    // Clear active control handle to simulate server/runtime reload, then resume from SQLite checkpoint
    (runtime as any).controls.delete(created.id);
    const resumed = runtime.resumeRun(created.id);
    expect(resumed).toBe(true);

    await new Promise<void>((resolve) => {
      const check = () => {
        const s = agentStore.getRunSnapshot(created.id);
        if (s && s.status === 'completed') return resolve();
        setTimeout(check, 20);
      };
      check();
    });

    const finalSnap = agentStore.getRunSnapshot(created.id)!;
    expect(finalSnap.status).toBe('completed');
    expect(finalSnap.assistantOutput).toContain('Resumed and completed cleanly.');
  });

  // D. Large file (>4MB) chunked reading + binary viewer fallback
  it('reads >4MB files in chunks cleanly and flags binary files in viewerMode', () => {
    const hugePath = path.join(tmpProjectDir, 'huge.log');
    const stat = fs.statSync(hugePath);
    expect(stat.size).toBeGreaterThan(4 * 1024 * 1024);

    const page1 = filesystemService.readChunkedTextFile(hugePath, stat.size, {
      startLine: 1,
      maxLines: 50,
      viewerMode: true,
    });
    expect(page1.startLine).toBe(1);
    expect(page1.endLine).toBe(50);
    expect(page1.hasMore).toBe(true);
    expect(page1.nextStartLine).toBe(51);
    expect(page1.totalBytes).toBe(stat.size);
    expect(page1.lines?.length).toBe(50);

    const pageTail = filesystemService.readChunkedTextFile(hugePath, stat.size, {
      startLine: page1.totalLines,
      maxLines: 5,
      viewerMode: true,
    });
    expect(pageTail.content).toContain('FINAL_TAIL_MARKER_LINE');
    expect(pageTail.hasMore).toBe(false);

    const binPath = path.join(tmpProjectDir, 'blob.bin');
    const binStat = fs.statSync(binPath);
    const binRes = filesystemService.readChunkedTextFile(binPath, binStat.size, {
      viewerMode: true,
    });
    expect(binRes.isBinary).toBe(true);
    expect(binRes.totalBytes).toBe(12);
  });

  // E. Project intelligence: overview, content search, symbol lookup
  it('inspects project overview, searches content ignoring node_modules/.env, and finds symbols', async () => {
    const overview = projectIntelligence.inspectProjectOverview(tmpProjectDir);
    expect(overview.projectType).toContain('Node/JS');
    expect(overview.name).toBe('overhaul-fixture');
    expect(overview.keyConfigFiles).toContain('tsconfig.json');
    expect(overview.scripts.test).toBe('vitest run');

    const searchRes = await projectIntelligence.searchProjectContent({
      rootPath: tmpProjectDir,
      query: 'computeAlphaScore',
    });
    expect(searchRes.matches.length).toBe(1);
    expect(searchRes.matches[0].path).toBe('src/engine.ts');
    expect(searchRes.matches[0].line).toBe(4);

    const envSearch = await projectIntelligence.searchProjectContent({
      rootPath: tmpProjectDir,
      query: 'LORPH_MASTER_KEY',
    });
    expect(envSearch.matches.length).toBe(0);

    const symRes = projectIntelligence.findProjectSymbols({
      rootPath: tmpProjectDir,
      query: 'computeAlphaScore',
    });
    expect(symRes.symbols.length).toBe(1);
    expect(symRes.symbols[0].kind).toBe('function');
    expect(symRes.symbols[0].line).toBe(4);
  });

  // F. ToolRegistry granular health statuses + OpenConnector MCP isolation
  it('reports granular tool health status counts and isolates OpenConnector execute_action', async () => {
    const mockMcp: McpServerItem[] = [
      {
        id: 'mcp_err',
        name: 'Broken MCP',
        transport: 'http',
        url: 'http://127.0.0.1:4999/mcp',
        permissionTier: 'read_only',
        isEnabled: true,
        lastStatus: 'error',
        lastError: 'Connection refused',
        tools: [],
      },
      {
        id: 'mcp_idle',
        name: 'Idle MCP',
        transport: 'http',
        url: 'http://127.0.0.1:4090/mcp',
        permissionTier: 'read_only',
        isEnabled: true,
        lastStatus: 'disconnected',
        tools: [],
      },
    ];

    const report = await toolRegistry.getHealthReport({
      mcpServers: mockMcp,
      executionCaps: {
        platform: 'linux',
        isRoot: false,
        uid: 1000,
        euid: 1000,
        bwrapAvailable: false,
        pkexecAvailable: true,
        sudoAvailable: true,
        executionAvailable: false,
        backendName: 'disabled',
        reason: 'bwrap not installed',
      },
    });

    expect(report.counts).toBeDefined();
    expect(report.counts!.registered).toBe(report.totalTools);
    expect(report.counts!.runtimeFailure).toBeGreaterThanOrEqual(1);
    expect(report.counts!.requiresConfiguration).toBeGreaterThanOrEqual(1);
    expect(report.counts!.requiresApproval).toBeGreaterThanOrEqual(1); // exec_elevated_command
    expect(report.counts!.uninstalled).toBeGreaterThanOrEqual(1); // exec_command without bwrap

    // Generic MCP servers map permissionTier cleanly to ToolRiskTier
    const readServer: McpServerItem = {
      id: 'mcp-read',
      name: 'Docs MCP',
      transport: 'http',
      url: 'http://127.0.0.1:4193/mcp',
      permissionTier: 'read_only',
      isEnabled: true,
      lastStatus: 'disconnected',
      tools: [],
    };
    const writeServer: McpServerItem = { ...readServer, id: 'mcp-write', permissionTier: 'workspace_write' };
    const elevatedServer: McpServerItem = { ...readServer, id: 'mcp-elevated', permissionTier: 'elevated' };
    expect(resolveMcpToolRiskTier(readServer, 'search_docs')).toBe('read_only');
    expect(resolveMcpToolRiskTier(writeServer, 'write_file')).toBe('workspace_write');
    expect(resolveMcpToolRiskTier(elevatedServer, 'execute_action')).toBe('external_network');
  });

  // G. Smart/Autonomous non-nagging command policy & run/path approval memory
  it('auto-approves safe workspace dev/test commands in smart mode and honors run/path approval memory', async () => {
    const { isUnsandboxedRuntimeSync } = await import('../../server/agent/executionService');
    const supervised = isUnsandboxedRuntimeSync();

    const smartGit = policyEngine.evaluateToolCall({
      toolName: 'exec_command',
      args: { command: 'git status && npm test' },
      riskTier: 'command_exec',
      approvalMode: 'smart',
      workspace,
    });
    expect(smartGit.allowed).toBe(true);
    expect(smartGit.requiresApproval).toBe(supervised ? true : false);

    const smartReadHost = policyEngine.evaluateToolCall({
      toolName: 'exec_command',
      args: { command: 'ls -la && uname -a' },
      riskTier: 'command_exec',
      approvalMode: 'smart',
      workspace: null,
    });
    expect(smartReadHost.allowed).toBe(true);
    expect(smartReadHost.requiresApproval).toBe(false);

    const smartMutation = policyEngine.evaluateToolCall({
      toolName: 'exec_command',
      args: { command: 'curl https://example.com' },
      riskTier: 'command_exec',
      approvalMode: 'smart',
      workspace,
    });
    expect(smartMutation.allowed).toBe(true);
    expect(smartMutation.requiresApproval).toBe(true);

    // Remembered folder scope auto-approves subsequent Tier 3 writes inside that folder only
    const extFolder = path.join(os.tmpdir(), 'lorph-remembered-folder');
    const rememberedExt = policyEngine.evaluateToolCall({
      toolName: 'fs_write_file',
      args: { path: path.join(extFolder, 'notes.md'), content: 'ok' },
      riskTier: 'external_write',
      approvalMode: 'strict',
      workspace,
      approvedPaths: [extFolder],
    });
    expect(rememberedExt.allowed).toBe(true);
    expect(rememberedExt.requiresApproval).toBe(false);

    // Tier 4 elevated commands NEVER bypass single-command approval even with rememberedRunAutoApprove
    const tier4StillGated = policyEngine.evaluateToolCall({
      toolName: 'exec_elevated_command',
      args: { command: 'apt-get update', reason: 'Update index' },
      riskTier: 'elevated_exec',
      approvalMode: 'autonomous',
      workspace,
      rememberedRunAutoApprove: true,
    });
    expect(tier4StillGated.allowed).toBe(true);
    expect(tier4StillGated.requiresApproval).toBe(true);
  });

  // H. Parallel execution of contiguous read-only tool calls preserving exact order
  it('executes contiguous read_only tool calls in parallel while preserving exact result & event order', async () => {
    fs.writeFileSync(path.join(tmpProjectDir, 'src', 'a.ts'), 'export const a = 1;\n', 'utf8');
    fs.writeFileSync(path.join(tmpProjectDir, 'src', 'b.ts'), 'export const b = 2;\n', 'utf8');
    fs.writeFileSync(path.join(tmpProjectDir, 'src', 'c.ts'), 'export const c = 3;\n', 'utf8');

    let turn = 0;
    const loop = new AgentLoop({
      streamStructured: async function* (): AsyncGenerator<StructuredStreamChunk> {
        turn += 1;
        if (turn === 1) {
          yield {
            type: 'done',
            toolCalls: [
              { id: 'tc_p1', name: 'workspace_read_file', arguments: { path: 'src/a.ts' } },
              { id: 'tc_p2', name: 'workspace_read_file', arguments: { path: 'src/b.ts' } },
              { id: 'tc_p3', name: 'workspace_read_file', arguments: { path: 'src/c.ts' } },
            ],
          };
          return;
        }
        yield { type: 'text', delta: 'Read all three files in parallel.' };
        yield { type: 'done', toolCalls: [] };
      },
    });

    const run = agentStore.createRun({
      sessionId: 'sess_parallel_reads',
      workspaceId: workspace.id,
      workspaceRoot: workspace.rootPath,
      model: 'test-model',
      approvalMode: 'smart',
      goal: 'Read three files in one parallel batch',
      maxSteps: 10,
      executionAvailable: false,
      executionReason: 'test',
    });

    const readOrder: string[] = [];
    const snap = await loop.executeRun({
      runId: run.id,
      sessionId: run.sessionId,
      goal: run.goal,
      model: run.model,
      approvalMode: 'smart',
      workspace,
      maxSteps: 10,
      signal: new AbortController().signal,
      emit: (ev) => {
        if (ev.type === 'activity_event' && ev.event.type === 'file_read') {
          readOrder.push(ev.event.filePath);
        }
      },
    });

    expect(snap.status).toBe('completed');
    expect(readOrder).toEqual(['src/a.ts', 'src/b.ts', 'src/c.ts']);
  });

  // I. Prompt-driven LORPH Tool Engine parsing & execution on non-native / fallback models
  it('parses <lorph_tool_call> tags cleanly and drives tools when native tools are unsupported or rejected', async () => {
    const parsed = extractPromptToolCalls(
      'Checking file now.\n<lorph_tool_call>{"name":"fs_read","arguments":{"path":"/tmp/x.txt"}}</lorph_tool_call>\nDone.'
    );
    expect(parsed.calls).toHaveLength(1);
    expect(parsed.calls[0].name).toBe('fs_read');
    expect(parsed.calls[0].arguments).toEqual({ path: '/tmp/x.txt' });
    expect(parsed.strippedText).toBe('Checking file now.\n\nDone.');

    const targetFile = path.join(tmpProjectDir, 'src', 'engine_test.txt');
    fs.writeFileSync(targetFile, 'LORPH_ENGINE_ROCKS\n', 'utf8');

    let callsSeen = 0;
    const seenToolParams: Array<boolean> = [];

    const loop = new AgentLoop({
      streamStructured: async function* (_model, messages, options): AsyncGenerator<StructuredStreamChunk> {
        callsSeen += 1;
        seenToolParams.push(Boolean(options.tools && options.tools.length > 0));

        // Attempt 1 on unknown/auto model: simulate upstream rejecting native `tools` parameter
        if (callsSeen === 1) {
          throw new Error('Upstream error: tools parameter not supported by gateway');
        }
        // Attempt 2 (auto fallback to LORPH Prompt Tool Engine): verify system prompt has harness and emit <lorph_tool_call>
        if (callsSeen === 2) {
          expect(String(messages[0]?.content || '')).toContain('LORPH ENGINE PROMPT-DRIVEN TOOL HARNESS');
          yield {
            type: 'text',
            delta: `Inspecting file...\n<lorph_tool_call>{"name":"fs_read","arguments":{"path":${JSON.stringify(targetFile)}}}</lorph_tool_call>`,
          };
          yield { type: 'done', toolCalls: [] };
          return;
        }
        // Turn 2: verify [LORPH_TOOL_RESULT] delivered in plain user message and respond cleanly
        const lastMsg = messages[messages.length - 1];
        expect(lastMsg.role).toBe('user');
        expect(String(lastMsg.content)).toContain('[LORPH_TOOL_RESULT');
        expect(String(lastMsg.content)).toContain('LORPH_ENGINE_ROCKS');
        yield { type: 'text', delta: 'Verified file content cleanly.' };
        yield { type: 'done', toolCalls: [] };
      },
    });

    const run = agentStore.createRun({
      sessionId: 'sess_prompt_engine_fallback',
      model: 'custom-gateway/plain-chat-model',
      approvalMode: 'smart',
      workspaceRoot: '',
      goal: 'Read engine_test.txt via fallback harness',
      maxSteps: 8,
      executionAvailable: false,
      executionReason: 'test',
    });

    const snap = await loop.executeRun({
      runId: run.id,
      sessionId: run.sessionId,
      goal: run.goal,
      model: run.model,
      approvalMode: 'smart',
      workspace: null,
      maxSteps: 8,
      signal: new AbortController().signal,
      emit: () => {},
    });

    expect(snap.status).toBe('completed');
    expect(seenToolParams).toEqual([true, false, false]);
    expect(snap.assistantOutput).not.toContain('<lorph_tool_call>');
    expect(snap.assistantOutput).toContain('Verified file content cleanly.');
  });

  // J. Read-only workspace_* tools work cleanly without an active workspace and reflect ready health
  it('executes workspace_list_files and workspace_read_file directly via OS fallback when workspace is null', async () => {
    const sampleFile = path.join(tmpProjectDir, 'src', 'no_ws.txt');
    fs.writeFileSync(sampleFile, 'hello without workspace\n', 'utf8');

    const dummyGraph = new TaskGraph('run_no_ws', []);
    const listTool = toolRegistry.getTool('workspace_list_files')!;
    const readTool = toolRegistry.getTool('workspace_read_file')!;

    const listRes = await listTool.execute(
      { subPath: path.join(tmpProjectDir, 'src') },
      {
        runId: 'run_no_ws',
        workspace: null,
        taskGraph: dummyGraph,
        model: 'test-model',
        signal: new AbortController().signal,
      }
    );
    expect(listRes.ok).toBe(true);
    expect(listRes.content).toContain('no_ws.txt');

    const readRes = await readTool.execute(
      { path: sampleFile },
      {
        runId: 'run_no_ws',
        workspace: null,
        taskGraph: dummyGraph,
        model: 'test-model',
        signal: new AbortController().signal,
      }
    );
    expect(readRes.ok).toBe(true);
    expect(readRes.content).toContain('hello without workspace');

    const prevWs = workspaceManager.getActiveWorkspace();
    if (prevWs) {
      workspaceManager.updateWorkspace(prevWs.id, { isActive: false });
    }
    try {
      const report = await toolRegistry.getHealthReport();
      const wsReadHealth = report.tools.find((item) => item.name === 'workspace_read_file');
      const wsListHealth = report.tools.find((item) => item.name === 'workspace_list_files');
      expect(wsReadHealth?.status).toBe('ready');
      expect(wsListHealth?.status).toBe('ready');
    } finally {
      if (prevWs) {
        workspaceManager.updateWorkspace(prevWs.id, { isActive: true });
      }
    }
  });
});

