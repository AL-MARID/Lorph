import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { AgentLoop, type AgentStreamEvent } from '../../server/agent/agentLoop';
import { agentStore } from '../../server/agent/agentStore';
import { approvalManager } from '../../server/agent/approvalManager';
import { policyEngine } from '../../server/agent/policyEngine';
import { workspaceManager } from '../../server/agent/workspaceManager';
import type { StructuredStreamChunk, WorkspaceInfo } from '../../src/types';

describe('Phase 3 — Native AgentRuntime, TaskGraph, PolicyEngine & ApprovalManager', () => {
  let wsDir = '';
  let workspace: WorkspaceInfo;

  beforeAll(() => {
    wsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lorph-agent-test-'));
    fs.writeFileSync(path.join(wsDir, 'app.ts'), 'export const version = 1;\n', 'utf8');
    fs.writeFileSync(path.join(wsDir, '.env'), 'SECRET=123\n', 'utf8');
    workspace = workspaceManager.registerWorkspace({
      name: 'Agent Test WS',
      rootPath: wsDir,
      activate: true,
    });
  });

  afterAll(() => {
    workspaceManager.deleteWorkspace(workspace.id);
    fs.rmSync(wsDir, { recursive: true, force: true });
  });

  it('enforces non-disableable PolicyEngine invariants even under autonomous mode', () => {
    const envAttempt = policyEngine.evaluateToolCall({
      toolName: 'workspace_read_file',
      args: { path: '.env' },
      riskTier: 'read_only',
      approvalMode: 'autonomous',
      workspace,
    });
    expect(envAttempt.allowed).toBe(false);
    expect(envAttempt.reason).toContain('POLICY_BLOCKED');

    const destructiveCmd = policyEngine.evaluateToolCall({
      toolName: 'exec_command',
      args: { command: 'rm -rf /' },
      riskTier: 'command_exec',
      approvalMode: 'autonomous',
      workspace,
    });
    expect(destructiveCmd.allowed).toBe(false);

    const netCmd = policyEngine.evaluateToolCall({
      toolName: 'exec_command',
      args: { command: 'curl https://example.com', allowNetwork: true },
      riskTier: 'command_exec',
      approvalMode: 'autonomous',
      workspace,
    });
    expect(netCmd.allowed).toBe(true);
    expect(netCmd.requiresApproval).toBe(true);
  });

  it('runs a full multi-step tool loop with plan updates, approval hash verification, plan revision, and file diffs', async () => {
    let callTurn = 0;
    const loop = new AgentLoop({
      streamStructured: async function* (_model, _messages): AsyncGenerator<StructuredStreamChunk> {
        callTurn += 1;
        if (callTurn === 1) {
          yield {
            type: 'done',
            toolCalls: [
              {
                id: 'tc_plan_1',
                name: 'task_plan_update',
                arguments: {
                  tasks: [
                    {
                      id: 't_inspect',
                      title: 'Inspect app.ts',
                      status: 'in-progress',
                      priority: 'high',
                      subtasks: [{ id: 's_read', title: 'Read app.ts', status: 'in-progress' }],
                    },
                    {
                      id: 't_edit',
                      title: 'Update version constant',
                      status: 'pending',
                      dependencies: ['t_inspect'],
                      priority: 'medium',
                    },
                  ],
                },
              },
              {
                id: 'tc_read_1',
                name: 'workspace_read_file',
                arguments: { path: 'app.ts' },
              },
            ],
          };
          return;
        }
        if (callTurn === 2) {
          yield {
            type: 'done',
            toolCalls: [
              {
                id: 'tc_write_1',
                name: 'workspace_write_file',
                arguments: {
                  path: 'app.ts',
                  content: 'export const version = 2;\n',
                },
              },
            ],
          };
          return;
        }
        if (callTurn === 3) {
          yield {
            type: 'done',
            toolCalls: [
              {
                id: 'tc_plan_2',
                name: 'task_plan_update',
                arguments: {
                  reviseReason: 'Completed inspection and version bump; adding verification step',
                  tasks: [
                    { id: 't_inspect', title: 'Inspect app.ts', status: 'completed', priority: 'high' },
                    { id: 't_edit', title: 'Update version constant', status: 'completed', priority: 'medium' },
                    { id: 't_verify', title: 'Summarize diff', status: 'completed', priority: 'low' },
                  ],
                },
              },
            ],
          };
          return;
        }
        yield { type: 'text', delta: 'Updated app.ts cleanly to version 2.' };
        yield { type: 'done', toolCalls: [] };
      },
    });

    const run = agentStore.createRun({
      sessionId: 'sess_test_1',
      workspaceId: workspace.id,
      workspaceRoot: workspace.rootPath,
      model: 'openai/gpt-4o',
      approvalMode: 'strict',
      goal: 'Bump version in app.ts',
      maxSteps: 10,
      executionAvailable: false,
      executionReason: 'Test sandbox mock',
    });

    const events: AgentStreamEvent[] = [];
    const ac = new AbortController();

    const finalSnapshot = await loop.executeRun({
      runId: run.id,
      sessionId: run.sessionId,
      goal: run.goal,
      model: run.model,
      approvalMode: 'strict',
      workspace,
      maxSteps: 10,
      signal: ac.signal,
      emit: (ev) => {
        events.push(ev);
        if (ev.type === 'approval_required') {
          // Verify tampered hash is rejected
          const bad = approvalManager.resolveApproval({
            approvalId: ev.approval.id,
            decision: 'approved',
            expectedHash: 'tampered_hash',
          });
          expect(bad.ok).toBe(false);
          expect(bad.code).toBe('APPROVAL_HASH_MISMATCH');

          // Now approve with exact hash
          const good = approvalManager.resolveApproval({
            approvalId: ev.approval.id,
            decision: 'approved',
            expectedHash: ev.approval.requestHash,
          });
          expect(good.ok).toBe(true);
        }
      },
    });

    expect(finalSnapshot.status).toBe('completed');
    expect(finalSnapshot.planVersion).toBe(2);
    expect(finalSnapshot.tasks).toHaveLength(3);
    expect(finalSnapshot.tasks.every((t) => t.status === 'completed')).toBe(true);
    expect(finalSnapshot.diffs).toHaveLength(1);
    expect(finalSnapshot.diffs[0].path).toBe('app.ts');
    expect(fs.readFileSync(path.join(wsDir, 'app.ts'), 'utf8')).toContain('version = 2');
    expect(events.some((e) => e.type === 'approval_required')).toBe(true);
    expect(events.some((e) => e.type === 'approval_resolved' && e.decision === 'approved')).toBe(true);
  });

  it('enforces maxSteps guard cleanly', async () => {
    const loop = new AgentLoop({
      streamStructured: async function* (): AsyncGenerator<StructuredStreamChunk> {
        yield {
          type: 'done',
          toolCalls: [{ id: `tc_${Math.random()}`, name: 'workspace_list_files', arguments: {} }],
        };
      },
    });

    const run = agentStore.createRun({
      sessionId: 'sess_maxsteps',
      workspaceId: workspace.id,
      workspaceRoot: workspace.rootPath,
      model: 'openai/gpt-4o',
      approvalMode: 'autonomous',
      goal: 'Loop forever',
      maxSteps: 2,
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
      maxSteps: 2,
      signal: new AbortController().signal,
      emit: () => {},
    });

    expect(snap.status).toBe('paused');
    expect(snap.stepCount).toBe(2);
    expect(snap.errorMessage).toContain('maximum step budget');
  });

  it('triggers consecutive error circuit breaker after 3 identical tool failures', async () => {
    const loop = new AgentLoop({
      streamStructured: async function* (): AsyncGenerator<StructuredStreamChunk> {
        yield {
          type: 'done',
          toolCalls: [{ id: `tc_err_${Math.random()}`, name: 'workspace_read_file', arguments: { path: 'missing.ts' } }],
        };
      },
    });

    const run = agentStore.createRun({
      sessionId: 'sess_breaker',
      workspaceId: workspace.id,
      workspaceRoot: workspace.rootPath,
      model: 'openai/gpt-4o',
      approvalMode: 'autonomous',
      goal: 'Read missing file repeatedly',
      maxSteps: 10,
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
      maxSteps: 10,
      signal: new AbortController().signal,
      emit: () => {},
    });

    expect(snap.status).toBe('failed');
    expect(snap.errorMessage).toContain('Circuit breaker triggered');
    expect(snap.stepCount).toBe(3);
  });

  it('recovers interrupted agent runs and expires pending approvals on startup', () => {
    const run = agentStore.createRun({
      sessionId: 'sess_crash',
      workspaceId: workspace.id,
      workspaceRoot: workspace.rootPath,
      model: 'openai/gpt-4o',
      approvalMode: 'strict',
      goal: 'Interrupted task',
      maxSteps: 10,
      executionAvailable: false,
      executionReason: 'Test',
    });
    agentStore.updateRun(run.id, { status: 'awaiting_approval' });
    const appr = agentStore.createApproval({
      runId: run.id,
      toolName: 'exec_command',
      riskTier: 'command_exec',
      argsSummary: '{"command":"ls"}',
      targetPaths: [],
      requestHash: 'hash123',
      expiresAt: Date.now() + 60000,
    });

    const recoveredCount = agentStore.recoverInterruptedAgentRunsOnStartup();
    expect(recoveredCount).toBeGreaterThanOrEqual(1);

    const refreshed = agentStore.getRunSnapshot(run.id)!;
    expect(refreshed.status).toBe('paused_interrupted');
    expect(agentStore.getApproval(appr.id)?.decision).toBe('expired');
  });
});
