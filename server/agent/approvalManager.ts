import { createHash } from 'node:crypto';
import { agentStore } from './agentStore';
import type { AgentApprovalRememberScope, AgentApprovalRequest, ToolRiskTier } from '../../src/types';

function canonicalStringify(val: unknown): string {
  if (val === null || typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) return '[' + val.map(canonicalStringify).join(',') + ']';
  const keys = Object.keys(val as Record<string, unknown>).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalStringify((val as any)[k])).join(',') + '}';
}

export function computeApprovalRequestHash(input: {
  runId: string;
  toolName: string;
  args: Record<string, any>;
  workspaceRoot: string;
}): string {
  const canonical = canonicalStringify({
    runId: input.runId,
    toolName: input.toolName,
    args: input.args || {},
    workspaceRoot: input.workspaceRoot || '',
  });
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

interface PendingWaiter {
  approvalId: string;
  expectedHash: string;
  resolve: (decision: { approved: boolean; note?: string; rememberScope?: AgentApprovalRememberScope }) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class ApprovalManager {
  private waiters = new Map<string, PendingWaiter>();

  public requestAndAwaitApproval(input: {
    runId: string;
    taskId?: string;
    toolName: string;
    riskTier: ToolRiskTier;
    args: Record<string, any>;
    workspaceRoot: string;
    argsSummary: string;
    targetPaths: string[];
    diffPreview?: string;
    reason?: string;
    elevatedCommand?: string;
    ttlMs?: number;
    signal?: AbortSignal;
    onCreated?: (req: AgentApprovalRequest) => void;
  }): Promise<{ approved: boolean; request: AgentApprovalRequest; note?: string; rememberScope?: AgentApprovalRememberScope }> {
    const ttlMs = Math.max(10_000, Math.min(15 * 60_000, input.ttlMs || 10 * 60_000));
    const requestHash = computeApprovalRequestHash({
      runId: input.runId,
      toolName: input.toolName,
      args: input.args,
      workspaceRoot: input.workspaceRoot,
    });

    const baseRecord = agentStore.createApproval({
      runId: input.runId,
      taskId: input.taskId,
      toolName: input.toolName,
      riskTier: input.riskTier,
      argsSummary: input.argsSummary,
      targetPaths: input.targetPaths,
      diffPreview: input.diffPreview,
      requestHash,
      expiresAt: Date.now() + ttlMs,
    });
    const record: AgentApprovalRequest = {
      ...baseRecord,
      ...(input.reason ? { reason: input.reason } : {}),
      ...(input.elevatedCommand ? { elevatedCommand: input.elevatedCommand } : {}),
    };

    return new Promise((resolve) => {
      if (input.signal?.aborted) {
        const updated = agentStore.decideApproval(record.id, 'denied', 'Run aborted');
        input.onCreated?.(updated || record);
        return resolve({ approved: false, request: updated || record, note: 'Run aborted' });
      }

      const cleanupAbort = () => {
        const waiter = this.waiters.get(record.id);
        if (!waiter) return;
        this.waiters.delete(record.id);
        clearTimeout(waiter.timer);
        const updated = agentStore.decideApproval(record.id, 'denied', 'Run aborted');
        resolve({ approved: false, request: updated || record, note: 'Run aborted' });
      };

      input.signal?.addEventListener('abort', cleanupAbort, { once: true });

      const timer = setTimeout(() => {
        this.waiters.delete(record.id);
        input.signal?.removeEventListener('abort', cleanupAbort);
        const updated = agentStore.decideApproval(record.id, 'expired', 'Approval timed out');
        resolve({ approved: false, request: updated || record, note: 'Approval timed out' });
      }, ttlMs);

      this.waiters.set(record.id, {
        approvalId: record.id,
        expectedHash: requestHash,
        timer,
        resolve: ({ approved, note, rememberScope }) => {
          input.signal?.removeEventListener('abort', cleanupAbort);
          const latest = agentStore.getApproval(record.id) || record;
          resolve({
            approved,
            request: { ...latest, ...(rememberScope ? { rememberScope } : {}) },
            note,
            rememberScope,
          });
        },
      });

      input.onCreated?.(record);
    });
  }

  public resolveApproval(input: {
    approvalId: string;
    decision: 'approved' | 'denied';
    expectedHash?: string;
    note?: string;
    rememberScope?: AgentApprovalRememberScope;
  }): { ok: boolean; code?: string; error?: string; approval?: AgentApprovalRequest } {
    const existing = agentStore.getApproval(input.approvalId);
    if (!existing) {
      return { ok: false, code: 'APPROVAL_NOT_FOUND', error: 'Approval request not found' };
    }
    if (existing.decision !== 'pending') {
      return { ok: false, code: 'ALREADY_DECIDED', error: `Approval already ${existing.decision}` };
    }
    if (Date.now() > existing.expiresAt) {
      agentStore.decideApproval(existing.id, 'expired', 'Expired');
      return { ok: false, code: 'APPROVAL_EXPIRED', error: 'Approval request has expired' };
    }
    if (input.expectedHash && input.expectedHash !== existing.requestHash) {
      return {
        ok: false,
        code: 'APPROVAL_HASH_MISMATCH',
        error: 'Approval payload hash mismatch; action parameters may have changed.',
      };
    }

    const updated = agentStore.decideApproval(existing.id, input.decision, input.note || '');
    const waiter = this.waiters.get(existing.id);
    if (waiter) {
      this.waiters.delete(existing.id);
      clearTimeout(waiter.timer);
      waiter.resolve({
        approved: input.decision === 'approved',
        note: input.note,
        rememberScope: input.decision === 'approved' ? input.rememberScope : undefined,
      });
    }
    return {
      ok: true,
      approval: {
        ...(updated || existing),
        ...(input.decision === 'approved' && input.rememberScope ? { rememberScope: input.rememberScope } : {}),
      },
    };
  }

  public cancelRunApprovals(runId: string): void {
    for (const [id, waiter] of this.waiters.entries()) {
      const rec = agentStore.getApproval(id);
      if (rec?.runId === runId) {
        this.waiters.delete(id);
        clearTimeout(waiter.timer);
        agentStore.decideApproval(id, 'denied', 'Run cancelled');
        waiter.resolve({ approved: false, note: 'Run cancelled' });
      }
    }
  }
}

export const approvalManager = new ApprovalManager();
