import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { policyEngine } from '../../server/agent/policyEngine';
import { workspaceManager } from '../../server/agent/workspaceManager';
import { agentStore } from '../../server/agent/agentStore';
import { agentRuntime } from '../../server/agent/agentRuntime';
import { AgentLoop, type AgentStreamEvent } from '../../server/agent/agentLoop';
import { approvalManager } from '../../server/agent/approvalManager';
import type { StructuredStreamChunk, WorkspaceInfo } from '../../src/types';

describe('4-Tier Permission Architecture, Elevated Guard, Cancellation & Rollback', () => {
  let wsDir = '';
  let extDir = '';
  let workspace: WorkspaceInfo;

  beforeAll(() => {
    wsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lorph-tier-ws-'));
    extDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lorph-tier-ext-'));
    fs.writeFileSync(path.join(wsDir, 'main.ts'), 'export const x = 1;\n', 'utf8');
    workspace = workspaceManager.registerWorkspace({
      name: 'Tier Policy WS',
      rootPath: wsDir,
      activate: true,
    });
  });

  afterAll(() => {
    workspaceManager.deleteWorkspace(workspace.id);
    fs.rmSync(wsDir, { recursive: true, force: true });
    fs.rmSync(extDir, { recursive: true, force: true });
  });

  it('evaluates Tiers 1, 2, 3, and 4 accurately across null/active workspaces and approval modes', () => {
    // Tier 1: read_only allowed even with workspace=null
    const tier1 = policyEngine.evaluateToolCall({
      toolName: 'fs_read',
      args: { path: '/etc/hosts' },
      riskTier: 'read_only',
      approvalMode: 'strict',
      workspace: null,
    });
    expect(tier1.allowed).toBe(true);
    expect(tier1.requiresApproval).toBe(false);
    expect(tier1.effectiveRiskTier).toBe('read_only');

    // Tier 2: workspace_write blocked without active workspace
    const tier2NoWs = policyEngine.evaluateToolCall({
      toolName: 'workspace_write_file',
      args: { path: 'main.ts', content: 'x' },
      riskTier: 'workspace_write',
      approvalMode: 'autonomous',
      workspace: null,
    });
    expect(tier2NoWs.allowed).toBe(false);
    expect(tier2NoWs.reason).toContain('POLICY_BLOCKED');

    // Tier 2 inside workspace auto-approved in smart/autonomous, gated in strict
    const tier2Strict = policyEngine.evaluateToolCall({
      toolName: 'workspace_write_file',
      args: { path: 'main.ts', content: 'x' },
      riskTier: 'workspace_write',
      approvalMode: 'strict',
      workspace,
    });
    expect(tier2Strict.allowed).toBe(true);
    expect(tier2Strict.requiresApproval).toBe(true);
    expect(tier2Strict.effectiveRiskTier).toBe('workspace_write');

    // Tier 3: external_write outside workspace ALWAYS requires explicit approval even under autonomous mode
    const outsidePath = path.join(extDir, 'outside.txt');
    const tier3External = policyEngine.evaluateToolCall({
      toolName: 'fs_write_file',
      args: { path: outsidePath, content: 'hi' },
      riskTier: 'external_write',
      approvalMode: 'autonomous',
      workspace,
    });
    expect(tier3External.allowed).toBe(true);
    expect(tier3External.requiresApproval).toBe(true);
    expect(tier3External.effectiveRiskTier).toBe('external_write');

    // Protected system directory direct file overwrite is blocked
    const protectedSys = policyEngine.evaluateToolCall({
      toolName: 'fs_write_file',
      args: { path: '/etc/passwd', content: 'bad' },
      riskTier: 'external_write',
      approvalMode: 'autonomous',
      workspace,
    });
    expect(protectedSys.allowed).toBe(false);

    // Tier 4: raw `sudo` inside exec_command must be rejected with Tier 4 guidance
    const rawSudo = policyEngine.evaluateToolCall({
      toolName: 'exec_command',
      args: { command: 'sudo apt update' },
      riskTier: 'command_exec',
      approvalMode: 'autonomous',
      workspace,
    });
    expect(rawSudo.allowed).toBe(false);
    expect(rawSudo.effectiveRiskTier).toBe('elevated_exec');
    expect(rawSudo.reason).toContain('exec_elevated_command');

    // Tier 4: exec_elevated_command is ALWAYS single-command gated with elevatedCommand populated
    const tier4 = policyEngine.evaluateToolCall({
      toolName: 'exec_elevated_command',
      args: { command: 'apt-get update', reason: 'Refresh Kali package index' },
      riskTier: 'elevated_exec',
      approvalMode: 'autonomous',
      workspace,
    });
    expect(tier4.allowed).toBe(true);
    expect(tier4.requiresApproval).toBe(true);
    expect(tier4.effectiveRiskTier).toBe('elevated_exec');
    expect(tier4.elevatedCommand).toBe('apt-get update');
  });

  it('supports Tier 3 external write approval + execution and workspace rollback restoration', async () => {
    const extTarget = path.join(extDir, 'created-by-agent.txt');
    let turn = 0;

    const loop = new AgentLoop({
      streamStructured: async function* (): AsyncGenerator<StructuredStreamChunk> {
        turn += 1;
        if (turn === 1) {
          yield {
            type: 'done',
            toolCalls: [
              {
                id: 'tc_ws_edit',
                name: 'workspace_write_file',
                arguments: { path: 'main.ts', content: 'export const x = 99;\n' },
              },
              {
                id: 'tc_ext_write',
                name: 'fs_write_file',
                arguments: { path: extTarget, content: 'external hello\n' },
              },
            ],
          };
          return;
        }
        yield { type: 'text', delta: 'Both workspace and external writes completed.' };
        yield { type: 'done', toolCalls: [] };
      },
    });

    const run = agentStore.createRun({
      sessionId: 'sess_tier3_test',
      workspaceId: workspace.id,
      workspaceRoot: workspace.rootPath,
      model: 'openai/gpt-4o',
      approvalMode: 'autonomous',
      goal: 'Modify main.ts and create external note',
      maxSteps: 8,
      executionAvailable: false,
      executionReason: 'Test',
    });

    const seenApprovals: string[] = [];
    const snap = await loop.executeRun({
      runId: run.id,
      sessionId: run.sessionId,
      goal: run.goal,
      model: run.model,
      approvalMode: 'autonomous',
      workspace,
      maxSteps: 8,
      signal: new AbortController().signal,
      emit: (ev: AgentStreamEvent) => {
        if (ev.type === 'approval_required') {
          seenApprovals.push(ev.approval.riskTier);
          approvalManager.resolveApproval({
            approvalId: ev.approval.id,
            decision: 'approved',
            expectedHash: ev.approval.requestHash,
          });
        }
      },
    });

    expect(snap.status).toBe('completed');
    // Only external_write needed approval in autonomous mode
    expect(seenApprovals).toEqual(['external_write']);
    expect(fs.readFileSync(extTarget, 'utf8')).toBe('external hello\n');
    expect(fs.readFileSync(path.join(wsDir, 'main.ts'), 'utf8')).toBe('export const x = 99;\n');

    // Verify rollback restores workspace file
    const rb = agentRuntime.rollbackRun(run.id);
    expect(rb.errors).toEqual([]);
    expect(rb.restored.length).toBeGreaterThanOrEqual(1);
    expect(fs.readFileSync(path.join(wsDir, 'main.ts'), 'utf8')).toBe('export const x = 1;\n');
  });

  it('handles mid-flight run cancellation cleanly and transitions to cancelled terminal status', async () => {
    const ac = new AbortController();
    const loop = new AgentLoop({
      streamStructured: async function* (): AsyncGenerator<StructuredStreamChunk> {
        yield { type: 'text', delta: 'Starting work...' };
        ac.abort();
        yield { type: 'done', toolCalls: [] };
      },
    });

    const run = agentStore.createRun({
      sessionId: 'sess_cancel_test',
      workspaceId: workspace.id,
      workspaceRoot: workspace.rootPath,
      model: 'openai/gpt-4o',
      approvalMode: 'strict',
      goal: 'Cancel midway',
      maxSteps: 5,
      executionAvailable: false,
      executionReason: 'Test',
    });

    const snap = await loop.executeRun({
      runId: run.id,
      sessionId: run.sessionId,
      goal: run.goal,
      model: run.model,
      approvalMode: 'strict',
      workspace,
      maxSteps: 5,
      signal: ac.signal,
      emit: () => {},
    });

    expect(snap.status).toBe('cancelled');
  });
});
