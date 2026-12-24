import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AgentActivityEvent,
  AgentApprovalMode,
  AgentApprovalRememberScope,
  AgentRunSnapshot,
  AgentTerminalLog,
  ExecutionEnvironmentStatus,
  McpServerItem,
  SkillMetadataItem,
  ToolRegistryHealthReport,
  WorkspaceInfo,
  WorkspaceSettings,
} from '../types';
import {
  addMcpServer,
  approveAgentAction,
  cancelAgentRun,
  connectMcpServer,
  deleteMcpServer,
  deleteWorkspace,
  disconnectMcpServer,
  discoverSkills,
  getAgentRun,
  getAgentToolsHealth,
  getExecutionStatus,
  inspectSkillSource,
  installSkill,
  listAgentRuns,
  listMcpServers,
  listSkills,
  listWorkspaces,
  pauseAgentRun,
  reconnectAllMcpServers,
  reconnectMcpServer,
  registerWorkspace,
  resumeAgentRun,
  returnControlBrowserRun,
  rollbackAgentRun,
  sendBrowserAction,
  setBrowserAutonomousMode as setBrowserAutonomousModeApi,
  setWorkspaceSelection,
  startAgentRun,
  subscribeAgentRunStream,
  takeoverBrowserRun,
  toggleSkill,
  uninstallSkill,
  updateSkill,
  updateWorkspace,
  validateSkill,
  verifyAgentToolCalling,
  type AgentStreamEvent,
} from '../services/agentApi';

export interface ActiveToolExecutionNote {
  toolCallId: string;
  toolName: string;
  argsSummary: string;
  status: 'running' | 'ok' | 'error' | 'denied';
  durationMs?: number;
  preview?: string;
}

export interface ClientAgentRunView extends AgentRunSnapshot {
  liveReasoning?: string;
  liveTools?: ActiveToolExecutionNote[];
  thinkingStartedAt?: number;
  thinkingEndedAt?: number;
  thinkingActiveSince?: number;
}

function mergeActivityEvent(
  existing: AgentActivityEvent[] | undefined,
  incoming: AgentActivityEvent
): AgentActivityEvent[] {
  const base = Array.isArray(existing) ? existing : [];
  const withoutDup = base.filter((e) => e.id !== incoming.id);
  const next = [...withoutDup, incoming];
  next.sort((a, b) => (a.seq !== b.seq ? a.seq - b.seq : a.timestamp - b.timestamp));
  return next;
}

export function useAgentRun(activeSessionId: string | null) {
  const [workspaces, setWorkspaces] = useState<WorkspaceInfo[]>([]);
  const [execStatus, setExecStatus] = useState<ExecutionEnvironmentStatus | null>(null);
  const [toolHealth, setToolHealth] = useState<ToolRegistryHealthReport | null>(null);
  const [skills, setSkills] = useState<SkillMetadataItem[]>([]);
  const [mcpServers, setMcpServers] = useState<McpServerItem[]>([]);
  const [runsBySession, setRunsBySession] = useState<Record<string, ClientAgentRunView[]>>({});
  const [loadingRunSessionIds, setLoadingRunSessionIds] = useState<string[]>([]);
  const [approvalMode, setApprovalMode] = useState<AgentApprovalMode>('strict');
  const [browserAutonomousMode, setBrowserAutonomousMode] = useState<boolean>(false);
  const [isLoadingEnv, setIsLoadingEnv] = useState(false);

  const streamAbortRefs = useRef<Map<string, AbortController>>(new Map());
  const localControlIntentRef = useRef<Map<string, { status: 'paused' | 'cancelled'; ts: number }>>(new Map());

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.isActive) || null,
    [workspaces]
  );

  const selectedWorkspaces = useMemo(
    () => workspaces.filter((w) => w.selectedForTask),
    [workspaces]
  );

  const selectedWorkspaceIds = useMemo(() => {
    const ids = selectedWorkspaces.map((w) => w.id);
    if (ids.length === 0 && activeWorkspace?.id) {
      return [activeWorkspace.id];
    }
    return ids;
  }, [selectedWorkspaces, activeWorkspace?.id]);

  const lastHealthModelRef = useRef<string | undefined>(undefined);

  const refreshToolHealth = useCallback(async (model?: string) => {
    const resolvedModel = model ?? lastHealthModelRef.current;
    if (model) lastHealthModelRef.current = model;
    try {
      const report = await getAgentToolsHealth(resolvedModel);
      setToolHealth(report);
      return report;
    } catch {
      return null;
    }
  }, []);

  const verifyToolCalling = useCallback(
    async (payload: { model: string; endpoint?: string; apiKey?: string }) => {
      if (payload.model) lastHealthModelRef.current = payload.model;
      const result = await verifyAgentToolCalling(payload);
      await refreshToolHealth(payload.model);
      return result;
    },
    [refreshToolHealth]
  );

  const refreshEnvironment = useCallback(async (model?: string) => {
    if (model) lastHealthModelRef.current = model;
    setIsLoadingEnv(true);
    try {
      const [wsList, exec, skList, mcpList, healthReport] = await Promise.all([
        listWorkspaces().catch(() => []),
        getExecutionStatus().catch(() => null),
        listSkills().catch(() => []),
        listMcpServers().catch(() => []),
        getAgentToolsHealth(model ?? lastHealthModelRef.current).catch(() => null),
      ]);
      setWorkspaces(wsList);
      if (exec) setExecStatus(exec);
      setSkills(skList);
      setMcpServers(mcpList);
      if (healthReport) setToolHealth(healthReport);
    } finally {
      setIsLoadingEnv(false);
    }
  }, []);

  useEffect(() => {
    void refreshEnvironment();
  }, [refreshEnvironment]);

  const connectedMcpCount = useMemo(
    () => mcpServers.filter((s) => s.lastStatus === 'connected').length,
    [mcpServers]
  );

  useEffect(() => {
    void refreshToolHealth();
  }, [activeWorkspace?.id, connectedMcpCount, refreshToolHealth]);

  const upsertRunInSession = useCallback(
    (sessionId: string, updater: (prev: ClientAgentRunView | undefined) => ClientAgentRunView | undefined) => {
      setRunsBySession((prev) => {
        const list = prev[sessionId] || [];
        const temp = updater(undefined);
        if (!temp || !temp.id) return prev;
        const existingIdx = list.findIndex((r) => r.id === temp.id);
        let nextList: ClientAgentRunView[];
        if (existingIdx >= 0) {
          const updated = updater(list[existingIdx]);
          if (!updated) return prev;
          nextList = [...list];
          nextList[existingIdx] = updated;
        } else {
          nextList = [...list, temp];
        }
        nextList.sort((a, b) => a.createdAt - b.createdAt);
        return { ...prev, [sessionId]: nextList };
      });
    },
    []
  );

  const patchRunById = useCallback(
    (
      runId: string,
      preferredSessionId: string | null,
      updater: (prev: ClientAgentRunView) => ClientAgentRunView
    ) => {
      setRunsBySession((prev) => {
        const candidateKeys = preferredSessionId
          ? [preferredSessionId, ...Object.keys(prev).filter((k) => k !== preferredSessionId)]
          : Object.keys(prev);
        for (const sessKey of candidateKeys) {
          const list = prev[sessKey];
          if (!Array.isArray(list)) continue;
          const idx = list.findIndex((r) => r.id === runId);
          if (idx >= 0) {
            const nextList = [...list];
            nextList[idx] = updater(list[idx]);
            return { ...prev, [sessKey]: nextList };
          }
        }
        return prev;
      });
    },
    []
  );

  const applyStreamEvent = useCallback(
    (sessionId: string, runId: string, ev: AgentStreamEvent) => {
      if ((ev as any).type === 'ping') return;

      setRunsBySession((prev) => {
        const list = prev[sessionId] || [];
        const idx = list.findIndex((r) => r.id === runId);

        if (ev.type === 'snapshot' && ev.run) {
          const incoming: ClientAgentRunView = {
            ...ev.run,
            activityEvents: Array.isArray(ev.run.activityEvents)
              ? ev.run.activityEvents
              : idx >= 0
              ? list[idx].activityEvents || []
              : [],
            progressLedger: Array.isArray(ev.run.progressLedger)
              ? ev.run.progressLedger
              : idx >= 0
              ? list[idx].progressLedger || []
              : [],
            liveReasoning:
              typeof ev.run.reasoningText === 'string' && ev.run.reasoningText
                ? ev.run.reasoningText
                : idx >= 0
                ? list[idx].liveReasoning
                : undefined,
            liveTools: idx >= 0 ? list[idx].liveTools : [],
          };
          const nextList = idx >= 0 ? list.map((r, i) => (i === idx ? incoming : r)) : [...list, incoming];
          return { ...prev, [sessionId]: nextList };
        }

        if (idx < 0) return prev;
        const curr = list[idx];
        let next: ClientAgentRunView = { ...curr, updatedAt: Date.now() };

        switch (ev.type) {
          case 'run_status': {
            const intent = localControlIntentRef.current.get(runId);
            if (intent && Date.now() - intent.ts < 8000) {
              if (
                intent.status === 'cancelled' &&
                !['cancelled', 'completed', 'failed'].includes(ev.status)
              ) {
                return prev;
              }
              if (
                intent.status === 'paused' &&
                !['paused', 'paused_interrupted', 'cancelled', 'completed', 'failed'].includes(ev.status)
              ) {
                return prev;
              }
              if (ev.status === intent.status) {
                localControlIntentRef.current.delete(runId);
              }
            }
            next.status = ev.status;
            if (typeof ev.errorMessage === 'string') next.errorMessage = ev.errorMessage;
            if (typeof ev.summary === 'string') next.summary = ev.summary;
            if (Array.isArray(ev.relatedQuestions)) next.relatedQuestions = ev.relatedQuestions;
            if (['completed', 'failed', 'cancelled', 'paused_interrupted', 'paused'].includes(ev.status)) {
              const nowTs = Date.now();
              if (next.thinkingActiveSince) {
                next.thinkingDurationMs = (next.thinkingDurationMs || 0) + Math.max(0, nowTs - next.thinkingActiveSince);
                next.thinkingActiveSince = undefined;
                next.thinkingEndedAt = nowTs;
              }
              if (ev.status !== 'paused') {
                next.completedAt = nowTs;
              }
            }
            break;
          }

          case 'tasks_updated':
            next.planVersion = ev.planVersion ?? next.planVersion;
            next.tasks = Array.isArray(ev.tasks) ? ev.tasks : next.tasks;
            break;

          case 'text_delta': {
            const intent = localControlIntentRef.current.get(runId);
            if (intent && Date.now() - intent.ts < 4000 && intent.status === 'cancelled') {
              return prev;
            }
            const nowTs = Date.now();
            if (next.thinkingActiveSince) {
              next.thinkingDurationMs = (next.thinkingDurationMs || 0) + Math.max(0, nowTs - next.thinkingActiveSince);
              next.thinkingActiveSince = undefined;
              next.thinkingEndedAt = nowTs;
            }
            next.assistantOutput = (next.assistantOutput || '') + (ev.delta || '');
            break;
          }

          case 'progress_ledger': {
            if (ev.entry) {
              const prevLedger = next.progressLedger || [];
              const existingEntryIdx = prevLedger.findIndex((item) => item.id === ev.entry.id);
              const nextLedger = [...prevLedger];
              if (existingEntryIdx >= 0) {
                nextLedger[existingEntryIdx] = { ...nextLedger[existingEntryIdx], ...ev.entry };
              } else {
                nextLedger.push(ev.entry);
              }
              next.progressLedger = nextLedger.slice(-150);
            }
            break;
          }

          case 'reasoning_delta':
          case 'thinking_delta': {
            const deltaText = typeof ev.delta === 'string' ? ev.delta : '';
            if (deltaText) {
              const nowTs = Date.now();
              if (!next.thinkingStartedAt) next.thinkingStartedAt = nowTs;
              if (!next.thinkingActiveSince) next.thinkingActiveSince = nowTs;
              next.liveReasoning = ((next.liveReasoning || '') + deltaText).slice(-32000);
            }
            break;
          }

          case 'activity_event':
            if (ev.event) {
              next.activityEvents = mergeActivityEvent(next.activityEvents, ev.event as AgentActivityEvent);
            }
            break;

          case 'tool_started': {
            const nowTs = Date.now();
            if (next.thinkingActiveSince) {
              next.thinkingDurationMs = (next.thinkingDurationMs || 0) + Math.max(0, nowTs - next.thinkingActiveSince);
              next.thinkingActiveSince = undefined;
              next.thinkingEndedAt = nowTs;
            }
            next.stepCount = Math.max(next.stepCount || 0, ev.stepIndex || 0);
            const prevTools = next.liveTools || [];
            next.liveTools = [
              ...prevTools.filter((t) => t.toolCallId !== ev.toolCallId),
              {
                toolCallId: ev.toolCallId,
                toolName: ev.toolName,
                argsSummary: ev.argsSummary || '',
                status: 'running' as const,
              },
            ].slice(-12);
            break;
          }

          case 'tool_finished': {
            next.stepCount = Math.max(next.stepCount || 0, ev.stepIndex || 0);
            const prevTools = next.liveTools || [];
            next.liveTools = prevTools.map((t) =>
              t.toolCallId === ev.toolCallId
                ? {
                    ...t,
                    status: ev.status,
                    durationMs: ev.durationMs,
                    preview: ev.preview,
                  }
                : t
            );
            break;
          }

          case 'approval_required': {
            const nowTs = Date.now();
            if (next.thinkingActiveSince) {
              next.thinkingDurationMs = (next.thinkingDurationMs || 0) + Math.max(0, nowTs - next.thinkingActiveSince);
              next.thinkingActiveSince = undefined;
              next.thinkingEndedAt = nowTs;
            }
            next.status = 'awaiting_approval';
            next.pendingApproval = ev.approval || null;
            break;
          }

          case 'approval_resolved':
            if (next.pendingApproval?.id === ev.approvalId) {
              next.pendingApproval = null;
            }
            if (next.status === 'awaiting_approval') {
              next.status = 'running';
            }
            break;

          case 'terminal_started':
            if (ev.terminal) {
              const existingTerms = (next.terminals || []).filter((t) => t.id !== ev.terminal.id);
              next.terminals = [...existingTerms, ev.terminal as AgentTerminalLog];
            }
            break;

          case 'terminal_chunk':
            next.terminals = (next.terminals || []).map((t) => {
              if (t.id !== ev.id) return t;
              return {
                ...t,
                stdout: ev.stream === 'stdout' ? `${t.stdout}${ev.chunk || ''}` : t.stdout,
                stderr: ev.stream === 'stderr' ? `${t.stderr}${ev.chunk || ''}` : t.stderr,
              };
            });
            break;

          case 'terminal_finished':
            if (ev.terminal) {
              const term = ev.terminal as AgentTerminalLog;
              const exists = (next.terminals || []).some((t) => t.id === term.id);
              next.terminals = exists
                ? (next.terminals || []).map((t) => (t.id === term.id ? term : t))
                : [...(next.terminals || []), term];
            }
            break;

          case 'diff_updated':
            next.diffs = Array.isArray(ev.diffs) ? ev.diffs : next.diffs;
            break;

          case 'live_workspace':
            if (ev.state) {
              next.liveWorkspace = ev.state;
            }
            break;

          case 'error':
            next.errorMessage = ev.error || next.errorMessage;
            break;

          default:
            break;
        }

        const nextList = [...list];
        nextList[idx] = next;
        return { ...prev, [sessionId]: nextList };
      });
    },
    []
  );

  const attachStream = useCallback(
    (sessionId: string, runId: string) => {
      if (streamAbortRefs.current.has(runId)) return;
      const ctrl = new AbortController();
      streamAbortRefs.current.set(runId, ctrl);

      void subscribeAgentRunStream(
        runId,
        (ev) => applyStreamEvent(sessionId, runId, ev),
        ctrl.signal
      )
        .catch(() => {
          void getAgentRun(runId)
            .then((fresh) => {
              upsertRunInSession(sessionId, (prev) => ({
                ...fresh,
                liveReasoning: prev?.liveReasoning,
                liveTools: prev?.liveTools,
              }));
            })
            .catch(() => {});
        })
        .finally(() => {
          streamAbortRefs.current.delete(runId);
        });
    },
    [applyStreamEvent, upsertRunInSession]
  );

  const reloadSessionRuns = useCallback(
    async (sessionId: string) => {
      if (!sessionId) return;
      setLoadingRunSessionIds((prev) => (prev.includes(sessionId) ? prev : [...prev, sessionId]));
      try {
        const runs = await listAgentRuns(sessionId);
        if (!Array.isArray(runs)) return;
        setRunsBySession((prev) => {
          const existing = prev[sessionId] || [];
          const mergedMap = new Map<string, ClientAgentRunView>();
          for (const r of runs) {
            mergedMap.set(r.id, r);
          }
          for (const r of existing) {
            if (r.id.startsWith('temp_')) {
              mergedMap.set(r.id, r);
              continue;
            }
            const srv = mergedMap.get(r.id);
            if (srv) {
              mergedMap.set(r.id, {
                ...srv,
                activityEvents:
                  srv.activityEvents && srv.activityEvents.length >= (r.activityEvents?.length || 0)
                    ? srv.activityEvents
                    : r.activityEvents,
                progressLedger:
                  srv.progressLedger && srv.progressLedger.length >= (r.progressLedger?.length || 0)
                    ? srv.progressLedger
                    : r.progressLedger,
                liveWorkspace: srv.liveWorkspace || r.liveWorkspace,
                relatedQuestions: srv.relatedQuestions?.length ? srv.relatedQuestions : r.relatedQuestions,
                liveTools: r.liveTools,
              });
            }
          }
          const sorted = Array.from(mergedMap.values()).sort((a, b) => a.createdAt - b.createdAt);
          return { ...prev, [sessionId]: sorted };
        });

        for (const run of runs) {
          if (
            ['planning', 'running', 'waiting_model', 'waiting_tool', 'recovering', 'awaiting_approval', 'paused'].includes(
              run.status
            )
          ) {
            attachStream(sessionId, run.id);
          }
        }
      } catch {
        // Non-fatal network fetch failure
      } finally {
        setLoadingRunSessionIds((prev) => prev.filter((id) => id !== sessionId));
      }
    },
    [attachStream]
  );

  useEffect(() => {
    if (!activeSessionId) return;
    void reloadSessionRuns(activeSessionId);
  }, [activeSessionId, reloadSessionRuns]);

  useEffect(() => {
    return () => {
      for (const ctrl of streamAbortRefs.current.values()) {
        ctrl.abort();
      }
      streamAbortRefs.current.clear();
    };
  }, []);

  const startRun = useCallback(
    async (payload: {
      sessionId: string;
      goal: string;
      model: string;
      workspaceId?: string;
      selectedWorkspaceIds?: string[];
      approvalMode?: AgentApprovalMode;
      browserAutonomousMode?: boolean;
      endpoint?: string;
      apiKey?: string;
      history?: Array<{ role: 'user' | 'assistant'; content: string }>;
      onOptimisticInsert?: () => void;
    }) => {
      const now = Date.now();
      const tempId = `temp_${now}_${Math.random().toString(36).slice(2, 7)}`;
      const effectiveBrowserAutonomous = payload.browserAutonomousMode ?? browserAutonomousMode;
      const optimisticRun: ClientAgentRunView = {
        id: tempId,
        sessionId: payload.sessionId,
        workspaceId: payload.workspaceId ?? activeWorkspace?.id,
        workspaceRoot: activeWorkspace?.rootPath || '',
        selectedWorkspaceIds: payload.selectedWorkspaceIds ?? selectedWorkspaceIds,
        model: payload.model,
        approvalMode: payload.approvalMode || approvalMode,
        browserAutonomousMode: effectiveBrowserAutonomous,
        goal: payload.goal,
        status: 'planning',
        planVersion: 1,
        stepCount: 0,
        maxSteps: 35,
        summary: '',
        errorMessage: '',
        executionAvailable: execStatus?.executionAvailable ?? true,
        executionReason: execStatus?.reason || '',
        tasks: [],
        diffs: [],
        terminals: [],
        activityEvents: [],
        progressLedger: [
          {
            id: `opt_${tempId}`,
            stage: 'planning',
            summary: (() => {
              try {
                return localStorage.getItem('lorph_ui_lang_v1') === 'en'
                  ? 'Starting agent run…'
                  : 'جارٍ بدء تشغيل الوكيل...';
              } catch {
                return 'جارٍ بدء تشغيل الوكيل...';
              }
            })(),
            status: 'active',
            timestamp: now,
          },
        ],
        assistantOutput: '',
        createdAt: now,
        updatedAt: now,
        liveTools: [],
      };

      setRunsBySession((prev) => {
        const list = prev[payload.sessionId] || [];
        return { ...prev, [payload.sessionId]: [...list, optimisticRun] };
      });
      payload.onOptimisticInsert?.();

      try {
        const { onOptimisticInsert: _ignored, ...apiPayload } = payload;
        const created = await startAgentRun({
          ...apiPayload,
          workspaceId: payload.workspaceId ?? activeWorkspace?.id,
          selectedWorkspaceIds: payload.selectedWorkspaceIds ?? selectedWorkspaceIds,
          approvalMode: payload.approvalMode || approvalMode,
          browserAutonomousMode: effectiveBrowserAutonomous,
        });
        setRunsBySession((prev) => {
          const list = (prev[payload.sessionId] || []).filter((r) => r.id !== tempId && r.id !== created.id);
          const nextList = [...list, created].sort((a, b) => a.createdAt - b.createdAt);
          return { ...prev, [payload.sessionId]: nextList };
        });
        attachStream(payload.sessionId, created.id);
        return created;
      } catch (err) {
        setRunsBySession((prev) => ({
          ...prev,
          [payload.sessionId]: (prev[payload.sessionId] || []).filter((r) => r.id !== tempId),
        }));
        throw err;
      }
    },
    [activeWorkspace?.id, activeWorkspace?.rootPath, selectedWorkspaceIds, approvalMode, browserAutonomousMode, execStatus, attachStream]
  );

  const submitApproval = useCallback(
    async (
      sessionId: string,
      runId: string,
      approvalId: string,
      decision: 'approved' | 'denied',
      expectedHash?: string,
      note?: string,
      rememberScope?: AgentApprovalRememberScope
    ) => {
      const res = await approveAgentAction(runId, {
        approvalId,
        decision,
        expectedHash,
        note,
        rememberScope,
      });
      applyStreamEvent(sessionId, runId, {
        type: 'approval_resolved',
        approvalId,
        decision,
      });
      return res;
    },
    [applyStreamEvent]
  );

  const pauseRun = useCallback(
    async (sessionId: string, runId: string) => {
      localControlIntentRef.current.set(runId, { status: 'paused', ts: Date.now() });
      applyStreamEvent(sessionId, runId, { type: 'run_status', status: 'paused' });
      try {
        await pauseAgentRun(runId);
      } catch (err) {
        localControlIntentRef.current.delete(runId);
        throw err;
      }
    },
    [applyStreamEvent]
  );

  const resumeRun = useCallback(
    async (
      sessionId: string,
      runId: string,
      opts?: { endpoint?: string; apiKey?: string }
    ) => {
      localControlIntentRef.current.delete(runId);
      await resumeAgentRun(runId, opts);
      applyStreamEvent(sessionId, runId, { type: 'run_status', status: 'running' });
      attachStream(sessionId, runId);
    },
    [applyStreamEvent, attachStream]
  );

  const cancelRun = useCallback(
    async (sessionId: string, runId: string) => {
      localControlIntentRef.current.set(runId, { status: 'cancelled', ts: Date.now() });
      applyStreamEvent(sessionId, runId, {
        type: 'run_status',
        status: 'cancelled',
        errorMessage: 'Cancelled by user.',
      });
      try {
        await cancelAgentRun(runId);
      } finally {
        const ctrl = streamAbortRefs.current.get(runId);
        if (ctrl) {
          ctrl.abort();
          streamAbortRefs.current.delete(runId);
        }
      }
    },
    [applyStreamEvent]
  );

  const rollbackRun = useCallback(async (sessionId: string, runId: string) => {
    const res = await rollbackAgentRun(runId);
    const fresh = await getAgentRun(runId).catch(() => null);
    if (fresh) {
      setRunsBySession((prev) => ({
        ...prev,
        [sessionId]: (prev[sessionId] || []).map((r) => (r.id === runId ? { ...r, ...fresh } : r)),
      }));
    }
    return res;
  }, []);

  const addAndActivateWorkspace = useCallback(
    async (payload: {
      rootPath: string;
      name?: string;
      entryType?: 'directory' | 'file';
      readOnly?: boolean;
      activate?: boolean;
      selectedForTask?: boolean;
    }) => {
      const res = await registerWorkspace({
        ...payload,
        activate: payload.activate !== false,
        selectedForTask: payload.selectedForTask !== false,
      });
      setWorkspaces(res.workspaces);
      const sk = await listSkills().catch(() => null);
      if (sk) setSkills(sk);
      return res.workspace;
    },
    []
  );

  const selectWorkspace = useCallback(async (id: string) => {
    const res = await updateWorkspace(id, { isActive: true, selectedForTask: true });
    setWorkspaces(res.workspaces);
    const sk = await listSkills().catch(() => null);
    if (sk) setSkills(sk);
    return res.workspace;
  }, []);

  const setSelectedWorkspaces = useCallback(
    async (selectedIds: string[], primaryWorkspaceId?: string) => {
      const res = await setWorkspaceSelection(selectedIds, primaryWorkspaceId);
      setWorkspaces(res.workspaces);
      const sk = await listSkills().catch(() => null);
      if (sk) setSkills(sk);
      return res.workspaces;
    },
    []
  );

  const updateWorkspaceConfig = useCallback(
    async (
      id: string,
      patch: {
        name?: string;
        readOnly?: boolean;
        isActive?: boolean;
        selectedForTask?: boolean;
        settings?: WorkspaceSettings;
      }
    ) => {
      const res = await updateWorkspace(id, patch);
      setWorkspaces(res.workspaces);
      const sk = await listSkills().catch(() => null);
      if (sk) setSkills(sk);
      return res.workspace;
    },
    []
  );

  const removeWorkspace = useCallback(async (id: string) => {
    const res = await deleteWorkspace(id);
    setWorkspaces(res.workspaces);
    const sk = await listSkills().catch(() => null);
    if (sk) setSkills(sk);
  }, []);

  // =========================================================================
  // SKILLS LIFECYCLE HANDLERS (IMMEDIATELY SYNC "/" MENU & MANAGER)
  // =========================================================================

  const rescanSkills = useCallback(async () => {
    const list = await discoverSkills();
    setSkills(list);
    return list;
  }, []);

  const inspectSkill = useCallback(
    async (payload: { source: string; sourceType?: 'local' | 'archive' | 'git' | 'url' }) => {
      return inspectSkillSource(payload);
    },
    []
  );

  const installSkillFromToken = useCallback(
    async (payload: {
      stagingToken: string;
      scope?: 'user' | 'workspace';
      targetWorkspaceId?: string;
      allowScripts?: boolean;
    }) => {
      const res = await installSkill(payload);
      setSkills(res.skills);
      return res.skill;
    },
    []
  );

  const updateSkillConfig = useCallback(
    async (skillId: string, patch: { isEnabled?: boolean; allowScripts?: boolean }) => {
      const res = await toggleSkill(skillId, patch);
      setSkills(res.skills);
      return res.skill;
    },
    []
  );

  const updateInstalledSkill = useCallback(async (skillId: string) => {
    const res = await updateSkill(skillId);
    setSkills(res.skills);
    return res.skill;
  }, []);

  const validateInstalledSkill = useCallback(async (skillId: string) => {
    const res = await validateSkill(skillId);
    const list = await listSkills().catch(() => null);
    if (list) setSkills(list);
    return res;
  }, []);

  const removeInstalledSkill = useCallback(async (skillId: string) => {
    const res = await uninstallSkill(skillId);
    setSkills(res.skills);
    return res;
  }, []);

  // =========================================================================
  // MCP HANDLERS
  // =========================================================================

  const createMcp = useCallback(
    async (payload: Parameters<typeof addMcpServer>[0]) => {
      const res = await addMcpServer(payload);
      setMcpServers(res.servers);
      return res.server;
    },
    []
  );

  const connectMcp = useCallback(async (id: string) => {
    const res = await connectMcpServer(id);
    setMcpServers(res.servers);
    return res.server;
  }, []);

  const reconnectMcp = useCallback(async (id: string) => {
    const res = await reconnectMcpServer(id);
    setMcpServers(res.servers);
    return res.server;
  }, []);

  const reconnectAllMcp = useCallback(async () => {
    const res = await reconnectAllMcpServers();
    setMcpServers(res.servers);
    return res.results;
  }, []);

  const disconnectMcp = useCallback(async (id: string) => {
    const res = await disconnectMcpServer(id);
    setMcpServers(res.servers);
  }, []);

  const removeMcp = useCallback(async (id: string) => {
    const res = await deleteMcpServer(id);
    setMcpServers(res.servers);
  }, []);

  const activeSessionRuns = activeSessionId ? runsBySession[activeSessionId] || [] : [];
  const isLoadingActiveSessionRuns = Boolean(
    activeSessionId && loadingRunSessionIds.includes(activeSessionId)
  );
  const isActiveSessionRunning = activeSessionRuns.some((r) =>
    ['planning', 'running', 'waiting_model', 'waiting_tool', 'recovering', 'awaiting_approval'].includes(
      r.status
    )
  );

  const sessionHasAgentRuns = useCallback(
    (sessionId: string) => Boolean(runsBySession[sessionId]?.length),
    [runsBySession]
  );

  const takeoverBrowser = useCallback(async (runId: string) => {
    localControlIntentRef.current.set(runId, { status: 'paused', ts: Date.now() });
    const out = await takeoverBrowserRun(runId);
    if (out.browser) {
      patchRunById(runId, activeSessionId, (prev) => ({
        ...prev,
        status: 'paused',
        liveWorkspace: {
          ...(prev.liveWorkspace || {
            runId,
            activeTab: 'browser',
            activity: out.browser!.activity,
            updatedAt: Date.now(),
          }),
          activeTab: 'browser',
          activity: out.browser!.activity,
          browser: out.browser!,
          updatedAt: Date.now(),
        },
      }));
    }
    return out;
  }, [activeSessionId, patchRunById]);

  const returnBrowserControl = useCallback(
    async (runId: string, auth?: { endpoint?: string; apiKey?: string }) => {
      localControlIntentRef.current.delete(runId);
      const out = await returnControlBrowserRun(runId, auth);
      if (out.browser) {
        patchRunById(runId, activeSessionId, (prev) => ({
          ...prev,
          status: out.resumed ? 'running' : prev.status,
          liveWorkspace: {
            ...(prev.liveWorkspace || {
              runId,
              activeTab: 'browser',
              activity: out.browser!.activity,
              updatedAt: Date.now(),
            }),
            activeTab: 'browser',
            activity: out.browser!.activity,
            browser: out.browser!,
            updatedAt: Date.now(),
          },
        }));
      }
      if (activeSessionId) {
        attachStream(activeSessionId, runId);
      }
      return out;
    },
    [activeSessionId, attachStream, patchRunById]
  );

  const toggleRunBrowserAutonomous = useCallback(
    async (runId: string, enabled: boolean) => {
      const out = await setBrowserAutonomousModeApi(runId, enabled);
      if (out.ok) {
        patchRunById(runId, activeSessionId, (prev) => ({
          ...prev,
          browserAutonomousMode: Boolean(out.enabled),
          liveWorkspace: prev.liveWorkspace
            ? {
                ...prev.liveWorkspace,
                browser: prev.liveWorkspace.browser
                  ? { ...prev.liveWorkspace.browser, ...(out.browser || {}), browserAutonomousMode: Boolean(out.enabled) }
                  : out.browser || undefined,
                updatedAt: Date.now(),
              }
            : prev.liveWorkspace,
        }));
      }
      return out;
    },
    [activeSessionId, patchRunById]
  );

  const performBrowserAction = useCallback(
    async (
      runId: string,
      payload: {
        action: 'go_back' | 'go_forward' | 'reload' | 'tab_list' | 'tab_new' | 'tab_select' | 'tab_close' | 'screenshot' | 'goto';
        url?: string;
        tabIndex?: number;
      }
    ) => {
      const out = await sendBrowserAction(runId, payload);
      if (out.browser) {
        patchRunById(runId, activeSessionId, (prev) => ({
          ...prev,
          liveWorkspace: {
            ...(prev.liveWorkspace || {
              runId,
              activeTab: 'browser',
              activity: out.browser!.activity,
              updatedAt: Date.now(),
            }),
            activeTab: 'browser',
            activity: out.browser!.activity,
            browser: out.browser!,
            updatedAt: Date.now(),
          },
        }));
      }
      return out;
    },
    [activeSessionId, patchRunById]
  );

  return {
    workspaces,
    activeWorkspace,
    selectedWorkspaces,
    selectedWorkspaceIds,
    execStatus,
    toolHealth,
    skills,
    mcpServers,
    runsBySession,
    activeSessionRuns,
    isLoadingActiveSessionRuns,
    isActiveSessionRunning,
    sessionHasAgentRuns,
    approvalMode,
    setApprovalMode,
    browserAutonomousMode,
    setBrowserAutonomousMode,
    isLoadingEnv,
    refreshEnvironment,
    reloadSessionRuns,
    refreshToolHealth,
    verifyToolCalling,
    startRun,
    submitApproval,
    pauseRun,
    resumeRun,
    takeoverBrowser,
    returnBrowserControl,
    toggleRunBrowserAutonomous,
    performBrowserAction,
    cancelRun,
    rollbackRun,
    addAndActivateWorkspace,
    selectWorkspace,
    setSelectedWorkspaces,
    updateWorkspaceConfig,
    removeWorkspace,
    rescanSkills,
    inspectSkill,
    installSkillFromToken,
    updateSkillConfig,
    updateInstalledSkill,
    validateInstalledSkill,
    removeInstalledSkill,
    createMcp,
    connectMcp,
    reconnectMcp,
    reconnectAllMcp,
    disconnectMcp,
    removeMcp,
  };
}
