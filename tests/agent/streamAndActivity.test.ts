import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { AgentLoop, type AgentStreamEvent } from '../../server/agent/agentLoop';
import { agentStore } from '../../server/agent/agentStore';
import { workspaceManager } from '../../server/agent/workspaceManager';
import type { AgentActivityEvent, StructuredStreamChunk, WorkspaceInfo } from '../../src/types';

describe('Stream Interrupt Recovery, Typed Activity Events & Tool Execution Ledger', () => {
  let wsDir = '';
  let workspace: WorkspaceInfo;

  beforeAll(() => {
    wsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lorph-stream-act-'));
    fs.writeFileSync(path.join(wsDir, 'readme.txt'), 'Initial content line 1\n', 'utf8');
    workspace = workspaceManager.registerWorkspace({
      name: 'Stream Activity Test WS',
      rootPath: wsDir,
      activate: true,
    });
  });

  afterAll(() => {
    workspaceManager.deleteWorkspace(workspace.id);
    fs.rmSync(wsDir, { recursive: true, force: true });
  });

  it('emits verified typed AgentActivityEvents after real tool execution and persists them in SQLite', async () => {
    let turn = 0;
    const loop = new AgentLoop({
      streamStructured: async function* (): AsyncGenerator<StructuredStreamChunk> {
        turn += 1;
        if (turn === 1) {
          yield { type: 'reasoning', delta: 'Inspecting readme.txt before modifying.' };
          yield {
            type: 'done',
            toolCalls: [
              { id: 'tc_r_1', name: 'workspace_read_file', arguments: { path: 'readme.txt' } },
              {
                id: 'tc_w_1',
                name: 'workspace_write_file',
                arguments: { path: 'created.ts', content: 'export const ok = true;\n' },
              },
            ],
          };
          return;
        }
        yield { type: 'text', delta: 'Inspection and creation done.' };
        yield { type: 'done', toolCalls: [] };
      },
    });

    const run = agentStore.createRun({
      sessionId: 'sess_activity_1',
      workspaceId: workspace.id,
      workspaceRoot: workspace.rootPath,
      model: 'openai/gpt-4o',
      approvalMode: 'autonomous',
      goal: 'Read readme and create created.ts',
      maxSteps: 6,
      executionAvailable: false,
      executionReason: 'Test',
    });

    const streamedActivities: AgentActivityEvent[] = [];
    const snap = await loop.executeRun({
      runId: run.id,
      sessionId: run.sessionId,
      goal: run.goal,
      model: run.model,
      approvalMode: 'autonomous',
      workspace,
      maxSteps: 6,
      signal: new AbortController().signal,
      emit: (ev: AgentStreamEvent) => {
        if (ev.type === 'activity_event') {
          streamedActivities.push(ev.event);
        }
      },
    });

    expect(snap.status).toBe('completed');
    const types = streamedActivities.map((a) => a.type);
    expect(types).toContain('task_started');
    expect(types).toContain('analysis_started');
    expect(types).toContain('file_read');
    expect(types).toContain('file_created');
    expect(types).toContain('task_completed');

    // Verify activity events are persisted identically on reloaded snapshot
    const reloaded = agentStore.getRunSnapshot(run.id)!;
    expect(reloaded.activityEvents?.length).toBe(streamedActivities.length);
    const readEv = reloaded.activityEvents?.find((e) => e.type === 'file_read');
    expect(readEv?.type === 'file_read' ? readEv.sha256 : '').toHaveLength(64);
  });

  it('recovers gracefully from premature EOF interruption while preserving partial text and open plan state', async () => {
    let turn = 0;
    const loop = new AgentLoop({
      streamStructured: async function* (): AsyncGenerator<StructuredStreamChunk> {
        turn += 1;
        if (turn === 1) {
          yield {
            type: 'done',
            toolCalls: [
              {
                id: 'tc_plan',
                name: 'task_plan_update',
                arguments: {
                  tasks: [{ id: 't1', title: 'Write summary', status: 'in-progress', priority: 'high' }],
                },
              },
            ],
          };
          return;
        }
        // Premature stream cut off mid-sentence
        yield { type: 'text', delta: 'Partial findings so far: module exports...' };
        yield {
          type: 'done',
          toolCalls: [],
          interrupted: true,
          interruptReason: 'Upstream SSE connection closed unexpectedly before terminal DONE chunk.',
        };
      },
    });

    const run = agentStore.createRun({
      sessionId: 'sess_interrupt_1',
      workspaceId: workspace.id,
      workspaceRoot: workspace.rootPath,
      model: 'openai/gpt-4o',
      approvalMode: 'autonomous',
      goal: 'Analyze project and handle drop',
      maxSteps: 6,
      executionAvailable: false,
      executionReason: 'Test',
    });

    const snap = await loop.executeRun({
      runId: run.id,
      sessionId: run.sessionId,
      goal: run.goal,
      model: run.model,
      approvalMode: 'autonomous',
      workspace,
      maxSteps: 6,
      signal: new AbortController().signal,
      emit: () => {},
    });

    expect(snap.status).toBe('paused_interrupted');
    expect(snap.assistantOutput).toContain('Partial findings so far');
    expect(snap.errorMessage).toContain('Upstream SSE connection closed unexpectedly');
  });

  it('uses idempotent tool_execution_ledger to skip duplicate writes for identical toolCallId', async () => {
    const targetFile = path.join(wsDir, 'counter.txt');
    fs.writeFileSync(targetFile, 'ORIGINAL\n', 'utf8');

    const run = agentStore.createRun({
      sessionId: 'sess_ledger_1',
      workspaceId: workspace.id,
      workspaceRoot: workspace.rootPath,
      model: 'openai/gpt-4o',
      approvalMode: 'autonomous',
      goal: 'Idempotency test',
      maxSteps: 6,
      executionAvailable: false,
      executionReason: 'Test',
    });

    // Seed ledger entry for tc_idemp_1
    agentStore.recordToolLedgerEntry({
      runId: run.id,
      idempotencyKey: 'tc_idemp_1',
      toolName: 'workspace_write_file',
      args: { path: 'counter.txt', content: 'OVERWRITTEN\n' },
      ok: true,
      content: JSON.stringify({ ok: true, path: 'counter.txt', action: 'modified' }),
      metadata: { path: 'counter.txt', action: 'modified', additions: 1, deletions: 1, diff: '' },
    });

    let turn = 0;
    const loop = new AgentLoop({
      streamStructured: async function* (): AsyncGenerator<StructuredStreamChunk> {
        turn += 1;
        if (turn === 1) {
          yield {
            type: 'done',
            toolCalls: [
              {
                id: 'tc_idemp_1',
                name: 'workspace_write_file',
                arguments: { path: 'counter.txt', content: 'OVERWRITTEN\n' },
              },
            ],
          };
          return;
        }
        yield { type: 'text', delta: 'Done.' };
        yield { type: 'done', toolCalls: [] };
      },
    });

    const snap = await loop.executeRun({
      runId: run.id,
      sessionId: run.sessionId,
      goal: run.goal,
      model: run.model,
      approvalMode: 'autonomous',
      workspace,
      maxSteps: 6,
      signal: new AbortController().signal,
      emit: () => {},
    });

    expect(snap.status).toBe('completed');
    // Because ledger hit cached the already-executed callId, file on disk wasn't overwritten again
    expect(fs.readFileSync(targetFile, 'utf8')).toBe('ORIGINAL\n');
  });
});
