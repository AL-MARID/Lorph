import type { Response } from 'express';
import { agentStore } from './agentStore';
import { approvalManager } from './approvalManager';
import { AgentLoop, createRunId, type AgentLoopDependencies, type AgentStreamEvent } from './agentLoop';
import { workspaceManager } from './workspaceManager';
import { executionService } from './executionService';
import {
  cleanupPlaywrightRun,
  executePlaywrightAction,
  setBrowserAutonomousFlag,
  setHumanTakeover,
  type PlaywrightActionType,
} from './playwrightBridge';
import { cleanupRunTempImages } from './threejsWorkspaceTools';
import type { AgentApprovalMode, AgentApprovalRememberScope, AgentRunSnapshot, LiveWorkspaceBrowserState } from '../../src/types';

interface ActiveRunControl {
  abortController: AbortController;
  pauseController: AbortController;
  paused: boolean;
  resumeWaiters: Array<() => void>;
  subscribers: Set<(ev: AgentStreamEvent) => void>;
}

interface RunAuthContext {
  endpoint?: string;
  apiKey?: string;
}

export class AgentRuntime {
  private controls = new Map<string, ActiveRunControl>();
  private runAuthContexts = new Map<string, RunAuthContext>();
  private revokedBrowserApprovals = new Set<string>();
  private browserAutonomousModes = new Map<string, boolean>();
  private loop: AgentLoop;

  constructor(deps?: AgentLoopDependencies) {
    this.loop = new AgentLoop(deps);
  }

  public configureDependencies(deps: AgentLoopDependencies): void {
    this.loop = new AgentLoop(deps);
  }

  public recoverInterruptedRuns(): number {
    return agentStore.recoverInterruptedAgentRunsOnStartup();
  }

  private rememberAuthContext(runId: string, auth: RunAuthContext): RunAuthContext {
    const prev = this.runAuthContexts.get(runId) || {};
    const merged: RunAuthContext = {
      endpoint: auth.endpoint && auth.endpoint.trim() ? auth.endpoint.trim() : prev.endpoint,
      apiKey: auth.apiKey && auth.apiKey.trim() ? auth.apiKey.trim() : prev.apiKey,
    };
    this.runAuthContexts.set(runId, merged);
    if (this.runAuthContexts.size > 200) {
      const oldestKey = this.runAuthContexts.keys().next().value;
      if (oldestKey) this.runAuthContexts.delete(oldestKey);
    }
    return merged;
  }

  public async startRun(input: {
    sessionId: string;
    goal: string;
    model: string;
    workspaceId?: string;
    selectedWorkspaceIds?: string[];
    approvalMode?: AgentApprovalMode;
    browserAutonomousMode?: boolean;
    maxSteps?: number;
    endpoint?: string;
    apiKey?: string;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  }): Promise<AgentRunSnapshot> {
    const workspace = input.workspaceId
      ? workspaceManager.getWorkspace(input.workspaceId)
      : workspaceManager.getActiveWorkspace();

    if (input.workspaceId && !workspace) {
      throw new Error(`Workspace "${input.workspaceId}" not found`);
    }

    const requestedIds = Array.isArray(input.selectedWorkspaceIds) ? input.selectedWorkspaceIds : [];
    const selectedWorkspaces =
      requestedIds.length > 0
        ? requestedIds
            .map((id) => workspaceManager.getWorkspace(id))
            .filter((w): w is NonNullable<typeof w> => Boolean(w))
        : workspaceManager.getSelectedWorkspaces();

    const mergedSelectedIds = Array.from(
      new Set([
        ...(workspace ? [workspace.id] : []),
        ...selectedWorkspaces.map((w) => w.id),
      ])
    );

    const execCaps = await executionService.getCapabilities();
    const maxSteps = Math.max(1, Math.min(80, Math.round(input.maxSteps || 35)));
    const approvalMode: AgentApprovalMode =
      input.approvalMode === 'smart' || input.approvalMode === 'autonomous'
        ? input.approvalMode
        : 'strict';

    const runId = createRunId();
    const browserAutonomousMode = Boolean(input.browserAutonomousMode);
    this.browserAutonomousModes.set(runId, browserAutonomousMode);
    this.rememberAuthContext(runId, { endpoint: input.endpoint, apiKey: input.apiKey });

    const snapshot = agentStore.createRun({
      id: runId,
      sessionId: input.sessionId,
      workspaceId: workspace?.id,
      workspaceRoot: workspace?.rootPath || '',
      selectedWorkspaceIds: mergedSelectedIds,
      model: input.model,
      approvalMode,
      goal: input.goal,
      maxSteps,
      executionAvailable: execCaps.executionAvailable,
      executionReason: execCaps.reason,
    });
    if (browserAutonomousMode) {
      agentStore.saveCheckpoint(runId, {
        stepIndex: 0,
        turnIndex: 0,
        maxSteps,
        conversation: [],
        approvedPaths: [],
        browserAutonomousMode: true,
        savedAt: Date.now(),
      });
    }

    const control: ActiveRunControl = {
      abortController: new AbortController(),
      pauseController: new AbortController(),
      paused: false,
      resumeWaiters: [],
      subscribers: new Set(),
    };
    this.controls.set(runId, control);

    const emit = (ev: AgentStreamEvent) => {
      for (const cb of control.subscribers) {
        try {
          cb(ev);
        } catch {}
      }
    };

    void this.loop
      .executeRun({
        runId,
        sessionId: input.sessionId,
        goal: input.goal,
        model: input.model,
        approvalMode,
        workspace,
        selectedWorkspaces,
        maxSteps,
        endpoint: input.endpoint,
        apiKey: input.apiKey,
        history: input.history,
        signal: control.abortController.signal,
        getPauseSignal: () => control.pauseController.signal,
        isPausedFn: () => control.paused,
        waitIfPausedFn: () =>
          new Promise<void>((resolve) => {
            if (!control.paused || control.abortController.signal.aborted) {
              return resolve();
            }
            control.resumeWaiters.push(resolve);
          }),
        isBrowserApprovalRevoked: () => this.revokedBrowserApprovals.has(runId),
        onBrowserApprovalGranted: () => {
          this.revokedBrowserApprovals.delete(runId);
        },
        isBrowserAutonomousEnabled: () => this.browserAutonomousModes.get(runId) ?? false,
        browserAutonomousModeInitial: browserAutonomousMode,
        onBrowserChallengePause: () => {
          this.pauseRun(runId);
        },
        emit,
      })
      .finally(() => {
        setTimeout(() => {
          this.controls.delete(runId);
        }, 60_000).unref();
        setTimeout(() => {
          void cleanupPlaywrightRun(runId);
          cleanupRunTempImages(runId);
        }, 10 * 60_000).unref();
      });

    return { ...snapshot, browserAutonomousMode };
  }

  public getRun(runId: string): AgentRunSnapshot | null {
    return agentStore.getRunSnapshot(runId);
  }

  public listRuns(sessionId?: string): AgentRunSnapshot[] {
    return agentStore.listRuns(sessionId);
  }

  public pauseRun(runId: string): boolean {
    const ctrl = this.controls.get(runId);
    if (ctrl) {
      ctrl.paused = true;
      if (!ctrl.pauseController.signal.aborted) {
        ctrl.pauseController.abort('Paused by user');
      }
      agentStore.updateRun(runId, { status: 'paused' });
      for (const cb of ctrl.subscribers) {
        try {
          cb({ type: 'run_status', status: 'paused' });
        } catch {}
      }
      return true;
    }

    const existing = agentStore.getRunSnapshot(runId);
    if (
      existing &&
      ['planning', 'running', 'waiting_model', 'waiting_tool', 'recovering'].includes(existing.status)
    ) {
      agentStore.updateRun(runId, { status: 'paused' });
      return true;
    }
    return false;
  }

  public resumeRun(runId: string, authOverride?: RunAuthContext): boolean {
    const auth = this.rememberAuthContext(runId, authOverride || {});
    const ctrl = this.controls.get(runId);
    if (ctrl) {
      ctrl.paused = false;
      ctrl.pauseController = new AbortController();
      agentStore.updateRun(runId, { status: 'running', errorMessage: undefined });
      for (const cb of ctrl.subscribers) {
        try {
          cb({ type: 'run_status', status: 'running' });
        } catch {}
      }
      const waiters = ctrl.resumeWaiters.splice(0);
      waiters.forEach((fn) => fn());
      return true;
    }

    // Resume from persisted SQLite checkpoint when run was paused on budget or interrupted
    const existing = agentStore.getRunSnapshot(runId);
    if (
      !existing ||
      !['paused', 'paused_interrupted'].includes(existing.status) ||
      !existing.checkpoint
    ) {
      return false;
    }

    const workspace = existing.workspaceId
      ? workspaceManager.getWorkspace(existing.workspaceId)
      : workspaceManager.getActiveWorkspace();
    const selectedWorkspaces = (existing.selectedWorkspaceIds || [])
      .map((id) => workspaceManager.getWorkspace(id))
      .filter((w): w is NonNullable<typeof w> => Boolean(w));

    const newCtrl: ActiveRunControl = {
      abortController: new AbortController(),
      pauseController: new AbortController(),
      paused: false,
      resumeWaiters: [],
      subscribers: new Set(),
    };
    this.controls.set(runId, newCtrl);

    const emit = (ev: AgentStreamEvent) => {
      for (const cb of newCtrl.subscribers) {
        try {
          cb(ev);
        } catch {}
      }
    };

    const nextBudget = Math.min(80, Math.max(existing.maxSteps + 15, existing.stepCount + 15));

    void this.loop
      .executeRun({
        runId,
        sessionId: existing.sessionId,
        goal: existing.goal,
        model: existing.model,
        approvalMode: existing.approvalMode,
        workspace,
        selectedWorkspaces,
        maxSteps: nextBudget,
        endpoint: auth.endpoint,
        apiKey: auth.apiKey,
        resumeCheckpoint: existing.checkpoint,
        signal: newCtrl.abortController.signal,
        getPauseSignal: () => newCtrl.pauseController.signal,
        isPausedFn: () => newCtrl.paused,
        waitIfPausedFn: () =>
          new Promise<void>((resolve) => {
            if (!newCtrl.paused || newCtrl.abortController.signal.aborted) {
              return resolve();
            }
            newCtrl.resumeWaiters.push(resolve);
          }),
        isBrowserApprovalRevoked: () => this.revokedBrowserApprovals.has(runId),
        onBrowserApprovalGranted: () => {
          this.revokedBrowserApprovals.delete(runId);
        },
        isBrowserAutonomousEnabled: () =>
          this.browserAutonomousModes.has(runId)
            ? Boolean(this.browserAutonomousModes.get(runId))
            : Boolean(existing.browserAutonomousMode || existing.checkpoint?.browserAutonomousMode),
        browserAutonomousModeInitial: Boolean(
          this.browserAutonomousModes.has(runId)
            ? this.browserAutonomousModes.get(runId)
            : existing.browserAutonomousMode || existing.checkpoint?.browserAutonomousMode
        ),
        onBrowserChallengePause: () => {
          this.pauseRun(runId);
        },
        emit,
      })
      .finally(() => {
        setTimeout(() => {
          this.controls.delete(runId);
        }, 60_000).unref();
      });

    return true;
  }

  public cancelRun(runId: string): boolean {
    const ctrl = this.controls.get(runId);
    approvalManager.cancelRunApprovals(runId);
    if (ctrl) {
      ctrl.paused = false;
      ctrl.abortController.abort('Cancelled by user');
      if (!ctrl.pauseController.signal.aborted) {
        ctrl.pauseController.abort('Cancelled by user');
      }
      const waiters = ctrl.resumeWaiters.splice(0);
      waiters.forEach((fn) => fn());
      agentStore.updateRun(runId, {
        status: 'cancelled',
        errorMessage: 'Run cancelled by user.',
        completedAt: Date.now(),
      });
      for (const cb of ctrl.subscribers) {
        try {
          cb({ type: 'run_status', status: 'cancelled', errorMessage: 'Run cancelled by user.' });
        } catch {}
      }
      return true;
    }
    const existing = agentStore.getRunSnapshot(runId);
    if (
      existing &&
      [
        'planning',
        'running',
        'waiting_model',
        'waiting_tool',
        'recovering',
        'awaiting_approval',
        'paused',
        'paused_interrupted',
      ].includes(existing.status)
    ) {
      agentStore.updateRun(runId, {
        status: 'cancelled',
        errorMessage: 'Cancelled by user.',
        completedAt: Date.now(),
      });
      void cleanupPlaywrightRun(runId);
      cleanupRunTempImages(runId);
      return true;
    }
    return false;
  }

  public takeoverBrowserRun(runId: string): { ok: boolean; browser?: LiveWorkspaceBrowserState | null } {
    const existing = agentStore.getRunSnapshot(runId);
    if (!existing) return { ok: false };
    const browserState = setHumanTakeover(runId, true);
    this.pauseRun(runId);
    if (browserState) {
      const nextLive = agentStore.setLiveWorkspace(runId, {
        activeTab: 'browser',
        activity: browserState.activity,
        browser: browserState,
      });
      const ctrl = this.controls.get(runId);
      if (ctrl) {
        for (const cb of ctrl.subscribers) {
          try {
            cb({ type: 'live_workspace', state: nextLive });
          } catch {}
        }
      }
    }
    return { ok: true, browser: browserState };
  }

  public returnControlBrowserRun(
    runId: string,
    authOverride?: RunAuthContext
  ): { ok: boolean; browser?: LiveWorkspaceBrowserState | null; resumed?: boolean } {
    const existing = agentStore.getRunSnapshot(runId);
    if (!existing) return { ok: false };
    const browserState = setHumanTakeover(runId, false);
    if (browserState) {
      const nextLive = agentStore.setLiveWorkspace(runId, {
        activeTab: 'browser',
        activity: browserState.activity,
        browser: browserState,
      });
      const ctrl = this.controls.get(runId);
      if (ctrl) {
        for (const cb of ctrl.subscribers) {
          try {
            cb({ type: 'live_workspace', state: nextLive });
          } catch {}
        }
      }
    }
    const resumed = this.resumeRun(runId, authOverride);
    return { ok: true, browser: browserState, resumed };
  }

  public resolveApproval(input: {
    approvalId: string;
    decision: 'approved' | 'denied';
    expectedHash?: string;
    note?: string;
    rememberScope?: AgentApprovalRememberScope;
  }) {
    return approvalManager.resolveApproval(input);
  }

  public revokeBrowserApproval(runId: string): boolean {
    const existing = agentStore.getRunSnapshot(runId);
    if (!existing) return false;
    this.revokedBrowserApprovals.add(runId);
    this.browserAutonomousModes.set(runId, false);
    setBrowserAutonomousFlag(runId, false);
    if (existing.checkpoint) {
      agentStore.saveCheckpoint(runId, {
        ...existing.checkpoint,
        browserReadViewApproved: false,
        browserAutonomousMode: false,
        savedAt: Date.now(),
      });
    }
    return true;
  }

  public setBrowserAutonomousMode(
    runId: string,
    enabled: boolean
  ): { ok: boolean; enabled?: boolean; browser?: LiveWorkspaceBrowserState | null } {
    const existing = agentStore.getRunSnapshot(runId);
    if (!existing) return { ok: false };
    const nextEnabled = Boolean(enabled);
    this.browserAutonomousModes.set(runId, nextEnabled);
    const browserState = setBrowserAutonomousFlag(runId, nextEnabled);
    agentStore.saveCheckpoint(runId, {
      ...(existing.checkpoint || {
        stepIndex: existing.stepCount || 0,
        turnIndex: 0,
        maxSteps: existing.maxSteps || 25,
        conversation: [],
        approvedPaths: [],
        savedAt: Date.now(),
      }),
      browserAutonomousMode: nextEnabled,
      savedAt: Date.now(),
    });
    const nextLive = agentStore.setLiveWorkspace(runId, {
      activeTab: existing.liveWorkspace?.activeTab || 'browser',
      browser: {
        ...(existing.liveWorkspace?.browser || {
          active: false,
          activity: '',
          updatedAt: Date.now(),
        }),
        ...(browserState || {}),
        humanControlActive: Boolean(browserState?.humanControlActive ?? existing.liveWorkspace?.browser?.humanControlActive),
        browserAutonomousMode: nextEnabled,
      },
    });
    const ctrl = this.controls.get(runId);
    if (ctrl) {
      for (const cb of ctrl.subscribers) {
        try {
          cb({ type: 'live_workspace', state: nextLive });
        } catch {}
      }
    }
    return { ok: true, enabled: nextEnabled, browser: nextLive.browser || browserState };
  }

  public async executeManualBrowserAction(
    runId: string,
    payload: {
      action: Extract<
        PlaywrightActionType,
        'go_back' | 'go_forward' | 'reload' | 'tab_list' | 'tab_new' | 'tab_select' | 'tab_close' | 'screenshot' | 'goto'
      >;
      url?: string;
      tabIndex?: number;
    }
  ): Promise<{ ok: boolean; content?: string; browser?: LiveWorkspaceBrowserState | null }> {
    const existing = agentStore.getRunSnapshot(runId);
    if (!existing) return { ok: false, content: 'Agent run not found' };
    const result = await executePlaywrightAction({
      runId,
      action: payload.action,
      url: payload.url,
      tabIndex: payload.tabIndex,
    });
    if (result.browserState) {
      const nextLive = agentStore.setLiveWorkspace(runId, {
        activeTab: 'browser',
        activity: result.browserState.activity,
        browser: result.browserState,
      });
      const ctrl = this.controls.get(runId);
      if (ctrl) {
        for (const cb of ctrl.subscribers) {
          try {
            cb({ type: 'live_workspace', state: nextLive });
          } catch {}
        }
      }
    }
    return { ok: result.ok, content: result.content, browser: result.browserState || null };
  }

  public rollbackRun(runId: string) {
    const res = workspaceManager.rollbackRun(runId);
    agentStore.setRunDiffs(runId, workspaceManager.getRunDiffs(runId));
    const ctrl = this.controls.get(runId);
    if (ctrl) {
      for (const cb of ctrl.subscribers) {
        try {
          cb({ type: 'diff_updated', diffs: workspaceManager.getRunDiffs(runId) });
        } catch {}
      }
    }
    return res;
  }

  public attachNdjsonStream(runId: string, res: Response): () => void {
    const snapshot = this.getRun(runId);
    if (!snapshot) {
      res.status(404).json({ error: 'Agent run not found' });
      return () => {};
    }

    res.setHeader('Content-Type', 'application/x-ndjson');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const writeLine = (obj: unknown) => {
      if (res.writableEnded) return;
      try {
        res.write(JSON.stringify(obj) + '\n');
        if (typeof (res as any).flush === 'function') (res as any).flush();
      } catch {}
    };

    writeLine({ type: 'snapshot', run: snapshot });

    if (['completed', 'failed', 'cancelled', 'paused_interrupted'].includes(snapshot.status)) {
      res.end();
      return () => {};
    }

    const ctrl = this.controls.get(runId);
    if (!ctrl) {
      res.end();
      return () => {};
    }

    const listener = (ev: AgentStreamEvent) => {
      writeLine(ev);
      if (
        ev.type === 'run_status' &&
        ['completed', 'failed', 'cancelled', 'paused_interrupted'].includes(ev.status)
      ) {
        clearInterval(keepAlive);
        ctrl.subscribers.delete(listener);
        if (!res.writableEnded) res.end();
      }
    };

    ctrl.subscribers.add(listener);
    const keepAlive = setInterval(() => {
      writeLine({ type: 'ping' });
    }, 5000);

    return () => {
      clearInterval(keepAlive);
      ctrl.subscribers.delete(listener);
    };
  }
}

export const agentRuntime = new AgentRuntime();
