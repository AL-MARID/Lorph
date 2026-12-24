import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import {
  AgentLoop,
  buildBoundedLlmConversation,
  type AgentStreamEvent,
} from '../../server/agent/agentLoop';
import { agentStore } from '../../server/agent/agentStore';
import { executionService } from '../../server/agent/executionService';
import type { ExecutionBackend, ExecutionRequest, ExecutionResult } from '../../server/agent/executionBackend';
import {
  compileSafeSearchRegex,
  isSensitivePath,
} from '../../server/agent/filesystemService';
import { LocalExecutionBackend } from '../../server/agent/localExecutionBackend';
import { policyEngine } from '../../server/agent/policyEngine';
import { projectIntelligence } from '../../server/agent/projectIntelligence';
import { skillLoader } from '../../server/agent/skillLoader';
import { TaskGraph } from '../../server/agent/taskGraph';
import { toolRegistry } from '../../server/agent/toolRegistry';
import {
  applySearchReplaceEdit,
  workspaceManager,
} from '../../server/agent/workspaceManager';
import {
  computeSafeStreamHoldbackIndex,
  extractRelatedQuestionsFromOutput,
  findRelatedQuestionMarkerIndex,
} from '../../shared/relatedQuestions';
import type { StructuredMessage, StructuredStreamChunk, WorkspaceInfo } from '../../src/types';

describe('LORPH Upgrade & Security Verification Suite', () => {
  let tmpRoot = '';
  let workspace: WorkspaceInfo;

  beforeAll(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lorph-upgrade-sec-'));
    fs.mkdirSync(path.join(tmpRoot, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpRoot, 'src', 'widget.ts'),
      [
        'export function greet(name: string): string {',
        '  return `Hello, ${name}!`;',
        '}',
        '',
        'export function farewell(name: string): string {',
        '  return `Bye, ${name}!`;',
        '}',
        '',
      ].join('\n'),
      'utf8'
    );

    workspace = workspaceManager.registerWorkspace({
      name: 'upgrade-sec-fixture',
      rootPath: tmpRoot,
      activate: true,
    });
  });

  afterAll(() => {
    try {
      workspaceManager.deleteWorkspace(workspace.id);
    } catch {}
    try {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    } catch {}
  });

  it('performs surgical search-and-replace via applySearchReplaceEdit and workspace_edit_file with rollback and file_edited lineNumber', async () => {
    const crlfSample = 'line1\r\n  const x = 1;\r\nline3\r\n';
    const crlfEdited = applySearchReplaceEdit(crlfSample, 'const x = 1;', 'const x = 2;');
    expect(crlfEdited.updatedContent).toBe('line1\r\n  const x = 2;\r\nline3\r\n');
    expect(crlfEdited.lineNumber).toBe(2);
    expect(crlfEdited.replacements).toBe(1);

    expect(() => applySearchReplaceEdit('dup\ndup\n', 'dup', 'uniq')).toThrow(/EDIT_AMBIGUOUS/);
    expect(() => applySearchReplaceEdit('hello\n', 'missing', 'x')).toThrow(/EDIT_NOT_FOUND/);

    const readTool = toolRegistry.getTool('workspace_read_file')!;
    const editTool = toolRegistry.getTool('workspace_edit_file')!;
    const rollbackTool = toolRegistry.getTool('workspace_rollback')!;
    const dummyGraph = new TaskGraph('run_edit_tool', []);
    const emittedDiffs: number[] = [];

    const readRes = await readTool.execute(
      { path: 'src/widget.ts' },
      { runId: 'run_edit_tool', workspace, taskGraph: dummyGraph, model: 'test', signal: new AbortController().signal }
    );
    const readMeta = JSON.parse(readRes.content);

    const editRes = await editTool.execute(
      {
        path: 'src/widget.ts',
        oldText: '  return `Hello, ${name}!`;',
        newText: '  return `Welcome, ${name}!`;',
        expectedSha256: readMeta.sha256,
      },
      {
        runId: 'run_edit_tool',
        workspace,
        taskGraph: dummyGraph,
        model: 'test',
        signal: new AbortController().signal,
        onDiffUpdated: (diffs) => emittedDiffs.push(diffs.length),
      }
    );
    expect(editRes.ok).toBe(true);
    const editPayload = JSON.parse(editRes.content);
    expect(editPayload.lineNumber).toBe(2);
    expect(editPayload.replacements).toBe(1);
    expect(emittedDiffs).toEqual([1]);
    expect(fs.readFileSync(path.join(tmpRoot, 'src', 'widget.ts'), 'utf8')).toContain('Welcome, ${name}!');

    // Roll back and confirm original content restored
    const rbRes = await rollbackTool.execute(
      { snapshotId: editPayload.snapshotId },
      { runId: 'run_edit_tool', workspace, taskGraph: dummyGraph, model: 'test', signal: new AbortController().signal }
    );
    expect(rbRes.ok).toBe(true);
    expect(fs.readFileSync(path.join(tmpRoot, 'src', 'widget.ts'), 'utf8')).toContain('Hello, ${name}!');

    // Verify AgentLoop emits file_edited with lineNumber for workspace_edit_file
    let turn = 0;
    const loop = new AgentLoop({
      streamStructured: async function* (): AsyncGenerator<StructuredStreamChunk> {
        turn += 1;
        if (turn === 1) {
          yield {
            type: 'tool_call',
            toolCall: {
              id: 'tc_edit_1',
              name: 'workspace_edit_file',
              arguments: {
                path: 'src/widget.ts',
                oldText: '  return `Bye, ${name}!`;',
                newText: '  return `See you, ${name}!`;',
              },
            },
          };
          yield {
            type: 'done',
            toolCalls: [
              {
                id: 'tc_edit_1',
                name: 'workspace_edit_file',
                arguments: {
                  path: 'src/widget.ts',
                  oldText: '  return `Bye, ${name}!`;',
                  newText: '  return `See you, ${name}!`;',
                },
              },
            ],
          };
          return;
        }
        yield {
          type: 'text',
          delta:
            'Updated farewell cleanly.\n\n---RELATED_QUESTIONS---\n<<Add unit tests for the updated farewell helper>>\n<<Export a default greeting helper from widget.ts>>\n<<Update all caller imports across src>>',
        };
        yield { type: 'done', toolCalls: [] };
      },
    });

    const run = agentStore.createRun({
      sessionId: 'sess_edit_and_related',
      model: 'test-model',
      approvalMode: 'autonomous',
      workspaceId: workspace.id,
      workspaceRoot: workspace.rootPath,
      goal: 'Update farewell message cleanly',
      maxSteps: 6,
      executionAvailable: false,
      executionReason: 'test',
    });

    const events: AgentStreamEvent[] = [];
    const snap = await loop.executeRun({
      runId: run.id,
      sessionId: run.sessionId,
      goal: run.goal,
      model: run.model,
      approvalMode: 'autonomous',
      workspace,
      maxSteps: 6,
      signal: new AbortController().signal,
      emit: (ev) => events.push(ev),
    });

    expect(snap.status).toBe('completed');
    const editedEvt = events.find(
      (ev) => ev.type === 'activity_event' && ev.event.type === 'file_edited'
    );
    expect(editedEvt && editedEvt.type === 'activity_event' && editedEvt.event.type === 'file_edited' ? editedEvt.event.lineNumber : undefined).toBe(6);

    // Verify RELATED_QUESTIONS never leaked into streamed deltas, summary, or assistantOutput, and persisted in SQLite
    const streamedText = events
      .filter((e): e is Extract<AgentStreamEvent, { type: 'text_delta' }> => e.type === 'text_delta')
      .map((e) => e.delta)
      .join('');
    expect(streamedText).not.toContain('RELATED_QUESTIONS');
    expect(streamedText).not.toContain('<<');
    expect(snap.summary).not.toContain('RELATED_QUESTIONS');
    expect(snap.relatedQuestions).toEqual([
      'Add unit tests for the updated farewell helper',
      'Export a default greeting helper from widget.ts',
      'Update all caller imports across src',
    ]);
    const reloaded = agentStore.getRunSnapshot(run.id)!;
    expect(reloaded.relatedQuestions).toEqual(snap.relatedQuestions);
  });

  it('compacts long agent conversations via buildBoundedLlmConversation while preserving system prompt, goal, recent turns, and toolCall pairing', () => {
    const msgs: StructuredMessage[] = [
      { role: 'system', content: 'SYSTEM_INSTRUCTIONS' },
      { role: 'user', content: 'ORIGINAL_GOAL' },
    ];
    for (let i = 0; i < 16; i++) {
      const tcId = `call_${i}`;
      msgs.push({
        role: 'assistant',
        content: `Step ${i} reasoning `.repeat(40),
        toolCalls: [{ id: tcId, name: 'workspace_read_file', arguments: { path: `file_${i}.ts` } }],
      });
      msgs.push({
        role: 'tool',
        toolCallId: tcId,
        toolName: 'workspace_read_file',
        content: `FILE_CONTENT_${i}_` + 'x'.repeat(2500),
      });
    }

    const bounded = buildBoundedLlmConversation(msgs, 12_000);
    expect(bounded[0]).toEqual({ role: 'system', content: 'SYSTEM_INSTRUCTIONS' });
    expect(bounded[1]).toEqual({ role: 'user', content: 'ORIGINAL_GOAL' });

    const totalLen = bounded.reduce(
      (sum, m) => sum + (typeof m.content === 'string' ? m.content.length : 0) + (m.toolCalls ? JSON.stringify(m.toolCalls).length : 0),
      0
    );
    expect(totalLen).toBeLessThanOrEqual(12_000);

    // Every remaining tool message must still have its matching assistant toolCall in bounded history
    const callIds = new Set<string>();
    for (const m of bounded) {
      for (const tc of m.toolCalls || []) {
        callIds.add(tc.id);
      }
      if (m.role === 'tool' && m.toolCallId) {
        expect(callIds.has(m.toolCallId)).toBe(true);
      }
    }
  });

  it('extracts and masks follow-up question delimiters cleanly across chunked streams', () => {
    const partial = 'Here is the answer.\n\n---REL';
    expect(computeSafeStreamHoldbackIndex(partial)).toBe('Here is the answer.\n'.length);

    const anglePartial = 'Done checking.\n<<Should we';
    expect(computeSafeStreamHoldbackIndex(anglePartial)).toBe('Done checking.\n'.length);

    expect(findRelatedQuestionMarkerIndex('Done.\n---RELATED_QUESTIONS---\n<<Next?>>')).toBe(
      'Done.'.length
    );

    const extracted = extractRelatedQuestionsFromOutput(
      [
        'Final summary here.',
        '',
        '---RELATED_QUESTIONS---',
        '<<كيف أضيف اختبارات لهذا المسار؟>>',
        '<<هل يمكنني مساعدتك في أي شيء آخر؟>>',
        '<<Follow-up question 1>>',
        '<<كيف أضيف اختبارات لهذا المسار؟>>',
        '<<ما هي الخطوة التالية لتحسين الأداء؟>>',
      ].join('\n')
    );
    expect(extracted.cleanContent).toBe('Final summary here.');
    expect(extracted.relatedQuestions).toEqual([
      'كيف أضيف اختبارات لهذا المسار؟',
      'ما هي الخطوة التالية لتحسين الأداء؟',
    ]);
  });

  it('blocks unsafe regex patterns, rg flag injection, expanded sensitive credential paths, unsafe skill sources, and enforces read-only binds for non-approved host cwds', async () => {
    // 1. ReDoS guard & projectIntelligence integration
    expect(() => compileSafeSearchRegex('(a+)+$')).toThrow(/UNSAFE_REGEX/);
    expect(() => compileSafeSearchRegex('a**')).toThrow(/UNSAFE_REGEX/);
    expect(() => compileSafeSearchRegex('a'.repeat(205))).toThrow(/REGEX_TOO_LONG/);

    await expect(
      projectIntelligence.searchProjectContent({
        rootPath: tmpRoot,
        query: '([a-z]+)+$',
        regex: true,
      })
    ).rejects.toThrow(/UNSAFE_REGEX/);

    // Ensure `--help` literal query is not treated as an `rg` flag
    const flagLiteralSearch = await projectIntelligence.searchProjectContent({
      rootPath: tmpRoot,
      query: '--help',
      regex: false,
    });
    expect(flagLiteralSearch.matches).toEqual([]);

    // 2. Expanded credential path blocking
    expect(isSensitivePath('/home/user/.git-credentials')).toBe(true);
    expect(isSensitivePath('/home/user/.docker/config.json')).toBe(true);
    expect(isSensitivePath('/home/user/.kube/config')).toBe(true);
    expect(isSensitivePath('/home/user/id_dsa')).toBe(true);
    expect(isSensitivePath('/tmp/lorph.db-journal')).toBe(true);

    const policyReadCreds = policyEngine.evaluateToolCall({
      toolName: 'fs_read',
      riskTier: 'read_only',
      args: { path: '/home/user/.git-credentials' },
      approvalMode: 'autonomous',
      workspace: null,
    });
    expect(policyReadCreds.allowed).toBe(false);

    // 3. Skill source hardening: non-HTTPS git, private/loopback IP git, symlink inside skill tree, sensitive local path
    await expect(
      skillLoader.inspectSkillSource({ source: 'http://github.com/org/repo.git', sourceType: 'git' })
    ).rejects.toThrow(/HTTPS/i);

    await expect(
      skillLoader.inspectSkillSource({ source: 'https://127.0.0.1/org/repo.git', sourceType: 'git' })
    ).rejects.toThrow(/Blocked|private|loopback/i);

    await expect(
      skillLoader.inspectSkillSource({ source: path.join(os.homedir(), '.ssh'), sourceType: 'local' })
    ).rejects.toThrow(/SENSITIVE_FILE_BLOCKED/);

    // 4. exec_command host cwd bind tiering when workspace is null
    const capturedRequests: ExecutionRequest[] = [];
    const stubBackend: ExecutionBackend = {
      probeCapabilities: async () => ({
        backendName: 'stub',
        platform: 'linux',
        uid: 1000,
        euid: 1000,
        executionAvailable: true,
        bwrapAvailable: true,
        pkexecAvailable: false,
        sudoAvailable: false,
        isRoot: false,
        reason: '',
      }),
      executeCommand: async (req: ExecutionRequest): Promise<ExecutionResult> => {
        capturedRequests.push(req);
        return {
          ok: true,
          command: req.command,
          cwd: req.cwd || '',
          exitCode: 0,
          stdout: 'ok',
          stderr: '',
          truncated: false,
          durationMs: 1,
          timedOut: false,
          cancelled: false,
        };
      },
    };

    const execTool = toolRegistry.getTool('exec_command')!;
    const dummyGraph = new TaskGraph('run_exec_ro', []);
    executionService.setBackend(stubBackend);
    try {
      // Unapproved cwd + read-only command => extraRoBindPaths only
      await execTool.execute(
        { command: 'ls -la', cwd: tmpRoot },
        { runId: 'run_exec_ro', workspace: null, taskGraph: dummyGraph, model: 'test', signal: new AbortController().signal }
      );
      expect(capturedRequests[0].extraBindPaths).toEqual([]);
      expect(capturedRequests[0].extraRoBindPaths).toEqual([fs.realpathSync(tmpRoot)]);

      // Approved cwd + mutating command => writable extraBindPaths
      await execTool.execute(
        { command: 'touch out.txt', cwd: tmpRoot },
        {
          runId: 'run_exec_rw',
          workspace: null,
          approvedPaths: [tmpRoot],
          taskGraph: dummyGraph,
          model: 'test',
          signal: new AbortController().signal,
        }
      );
      expect(capturedRequests[1].extraBindPaths).toContain(fs.realpathSync(tmpRoot));
      expect(capturedRequests[1].extraRoBindPaths).toEqual([]);
    } finally {
      executionService.setBackend(new LocalExecutionBackend());
    }
  });
});
