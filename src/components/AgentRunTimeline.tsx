import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  User,
  Pause,
  Play,
  Square,
  FileDiff,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
  Wrench,
  FileText,
  FilePlus2,
  FileEdit,
  FileCode,
  Trash2,
  Terminal,
  Globe,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  RotateCw,
  RotateCcw,
  ShieldAlert,
  Brain,
  BrainCircuit,
  Compass,
  Search,
  ChevronsUpDown,
  Copy,
  Check,
  Pencil,
  Download,
  Info,
  Repeat2,
  Plus,
} from 'lucide-react';
import type { AgentActivityEvent, AgentApprovalRememberScope } from '../types';
import type { ClientAgentRunView } from '../hooks/useAgentRun';
import { AgentLogoIcon } from './AgentLogoIcon';
import { AgentTaskTree } from './AgentTaskTree';
import { AgentApprovalCard } from './AgentApprovalCard';
import { AgentTerminalPanel } from './AgentTerminalPanel';
import { MarkdownRenderer } from './MarkdownRenderer';
import { ProgressLedgerBlock } from './ProgressLedgerBlock';
import { ThinkingBlock } from './ThinkingBlock';
import { LiveWorkspaceWidget } from './LiveWorkspaceWidget';
import { useLanguage } from '../i18n/LanguageContext';
import { formatDurationLocalized } from '../i18n/translations';

interface AgentRunTimelineProps {
  run: ClientAgentRunView;
  onApproveDecision: (
    approvalId: string,
    decision: 'approved' | 'denied',
    expectedHash: string,
    note?: string,
    rememberScope?: AgentApprovalRememberScope
  ) => Promise<unknown>;
  onPause: () => Promise<void>;
  onResume: () => Promise<void>;
  onCancel: () => Promise<void>;
  onOpenDiffModal: () => void;
  onInspectFile: (filePath: string, lineNumber?: number) => void;
  onRetryRun?: () => void;
  onRetryWithModel?: (modelId: string) => void;
  fallbackModels?: Array<{ id: string; name: string }>;
  onEditGoal?: () => void;
  onDownloadResponse?: (content: string, format: 'md' | 'txt' | 'html' | 'pdf') => Promise<void> | void;
  onSelectFollowUp?: (question: string) => void;
  onTakeControl?: () => Promise<unknown>;
  onReturnControl?: () => Promise<unknown>;
  onToggleBrowserAutonomous?: (enabled: boolean) => Promise<unknown>;
  onBrowserAction?: (payload: {
    action: 'go_back' | 'go_forward' | 'reload' | 'tab_list' | 'tab_new' | 'tab_select' | 'tab_close' | 'screenshot' | 'goto';
    url?: string;
    tabIndex?: number;
  }) => Promise<unknown>;
  isLatestRun?: boolean;
  modelDisplayName?: string;
}

type FileReadEvent = Extract<AgentActivityEvent, { type: 'file_read' }>;
type FileCreateEvent = Extract<AgentActivityEvent, { type: 'file_created' }>;
type FileEditEvent = Extract<AgentActivityEvent, { type: 'file_edited' }>;
type ExploreToolEvent = Extract<AgentActivityEvent, { type: 'tool_call_started' | 'tool_call_completed' }>;

const PROJECT_EXPLORE_TOOLS = new Set([
  'project_overview',
  'fs_list',
  'workspace_list_files',
]);

type FeedRenderBlock =
  | { kind: 'read_group'; id: string; events: FileReadEvent[] }
  | { kind: 'create_group'; id: string; events: FileCreateEvent[] }
  | { kind: 'edit_group'; id: string; events: FileEditEvent[] }
  | { kind: 'explore_group'; id: string; events: ExploreToolEvent[] }
  | { kind: 'single'; id: string; event: AgentActivityEvent };

const HIDDEN_SCAFFOLD_EVENTS = new Set<AgentActivityEvent['type']>([
  'task_started',
  'plan_created',
  'step_started',
  'step_completed',
  'task_completed',
]);

function getToolCategoryIcon(toolName: string): React.ReactNode {
  const lower = (toolName || '').toLowerCase();
  if (lower.includes('delete') || lower.includes('remove') || lower.includes('unlink')) {
    return <Trash2 size={12} className="text-rose-400 shrink-0" />;
  }
  if (
    lower.includes('exec') ||
    lower.includes('terminal') ||
    lower.includes('shell') ||
    lower.includes('command')
  ) {
    return <Terminal size={12} className="text-emerald-400 shrink-0" />;
  }
  if (lower.includes('web') || lower.includes('research') || lower.includes('fetch_url')) {
    return <Globe size={12} className="text-sky-400 shrink-0" />;
  }
  if (lower.includes('search') || lower.includes('symbol') || lower.includes('grep') || lower.includes('find')) {
    return <Search size={12} className="text-sky-400 shrink-0" />;
  }
  if (lower.includes('read') || lower.includes('list') || lower.includes('overview')) {
    return <FileText size={12} className="text-sky-400 shrink-0" />;
  }
  if (
    lower.includes('write') ||
    lower.includes('edit') ||
    lower.includes('patch') ||
    lower.includes('mkdir') ||
    lower.includes('rollback')
  ) {
    return <FileEdit size={12} className="text-amber-400 shrink-0" />;
  }
  return <Wrench size={12} className="text-muted-foreground shrink-0" />;
}

export const AgentRunTimeline: React.FC<AgentRunTimelineProps> = ({
  run,
  onApproveDecision,
  onPause,
  onResume,
  onCancel,
  onOpenDiffModal,
  onInspectFile,
  onRetryRun,
  onRetryWithModel,
  fallbackModels = [],
  onEditGoal,
  onDownloadResponse,
  onSelectFollowUp,
  onTakeControl,
  onReturnControl,
  onToggleBrowserAutonomous,
  onBrowserAction,
  isLatestRun = false,
  modelDisplayName,
}) => {
  const { t, lang, dir, isRtl } = useLanguage();
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [workingStepsOpen, setWorkingStepsOpen] = useState<boolean>(run.status !== 'completed');
  const [nowTs, setNowTs] = useState<number>(() => Date.now());
  const [copiedGoal, setCopiedGoal] = useState(false);
  const [copiedOutput, setCopiedOutput] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportSuccess, setExportSuccess] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [exportOpen]);

  const toggleExpand = (id: string, defaultOpen = false) => {
    setExpandedIds((prev) => {
      const curr = prev[id] ?? defaultOpen;
      return { ...prev, [id]: !curr };
    });
  };

  const statusLabel = (() => {
    switch (run.status) {
      case 'planning':
        return t.agent.statusPlanning;
      case 'running':
        return t.agent.statusRunning;
      case 'waiting_model':
        return t.agent.statusWaitingModel;
      case 'waiting_tool':
        return t.agent.statusWaitingTool;
      case 'recovering':
        return t.agent.statusRecovering;
      case 'awaiting_approval':
        return t.agent.statusAwaitingApproval;
      case 'paused':
        return t.agent.statusPaused;
      case 'paused_interrupted':
        return t.agent.statusInterrupted;
      case 'completed':
        return t.agent.statusCompleted;
      case 'failed':
        return t.agent.statusFailed;
      case 'cancelled':
        return t.agent.statusCancelled;
      default:
        return run.status;
    }
  })();

  const isRunning =
    run.status === 'planning' ||
    run.status === 'running' ||
    run.status === 'waiting_model' ||
    run.status === 'waiting_tool' ||
    run.status === 'recovering';
  const isPaused = run.status === 'paused';
  const isInterrupted = run.status === 'paused_interrupted';
  const isAwaitingApproval = run.status === 'awaiting_approval';
  const isActive = isRunning || isPaused || isAwaitingApproval;
  const isLiveActiveRun = isRunning || isAwaitingApproval;

  useEffect(() => {
    if (!isRunning) return;
    setNowTs(Date.now());
    const timer = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isRunning]);

  const runElapsedSec = Math.max(
    0,
    Math.round(((isRunning ? nowTs : run.completedAt || run.updatedAt || nowTs) - run.createdAt) / 1000)
  );
  const runElapsedText = formatDurationLocalized(runElapsedSec, lang);

  const statusColor =
    run.status === 'completed'
      ? 'text-emerald-400'
      : run.status === 'failed' || run.status === 'cancelled'
      ? 'text-rose-400'
      : run.status === 'awaiting_approval' || run.status === 'paused' || run.status === 'paused_interrupted'
      ? 'text-amber-400'
      : 'text-sky-400';

  const activityEvents = useMemo(() => run.activityEvents || [], [run.activityEvents]);
  const hasTypedActivity = activityEvents.length > 0;
  const hasProgressLedger = (run.progressLedger?.length || 0) > 0;
  const agentReasoningText = run.liveReasoning || run.reasoningText || '';
  const hasAgentThinking = Boolean(agentReasoningText.trim());
  const proseContent = (run.assistantOutput || '').trim() || (run.summary || '').trim();
  const isAgentThinkingNow = Boolean(isRunning && run.thinkingActiveSince && !proseContent);

  const feedBlocks = useMemo<FeedRenderBlock[]>(() => {
    const completedTerminalIds = new Set(
      activityEvents
        .filter((e): e is Extract<AgentActivityEvent, { type: 'terminal_output' }> => e.type === 'terminal_output')
        .map((e) => e.terminalId)
    );
    const completedSearchQueries = new Set(
      activityEvents
        .filter((e): e is Extract<AgentActivityEvent, { type: 'search_result' }> => e.type === 'search_result')
        .map((e) => e.query)
    );
    // Collect toolCallIds from ALL non-started activity events AND resolved liveTools
    const completedToolCallIds = new Set<string>();
    for (const ev of activityEvents) {
      if (
        ev.type !== 'tool_call_started' &&
        ev.type !== 'terminal_started' &&
        ev.type !== 'search_started' &&
        ev.type !== 'analysis_started' &&
        ev.toolCallId
      ) {
        completedToolCallIds.add(ev.toolCallId);
      }
    }
    if (run.liveTools) {
      for (const tool of run.liveTools) {
        if (tool.status !== 'running' && tool.toolCallId) {
          completedToolCallIds.add(tool.toolCallId);
        }
      }
    }

    const visible = activityEvents.filter((ev) => {
      if (HIDDEN_SCAFFOLD_EVENTS.has(ev.type)) return false;
      if (ev.type === 'terminal_started' && completedTerminalIds.has(ev.terminalId)) return false;
      if (ev.type === 'search_started' && completedSearchQueries.has(ev.query)) return false;
      if (ev.type === 'tool_call_started' && completedToolCallIds.has(ev.toolCallId)) return false;
      if (ev.type === 'analysis_started') {
        // Legacy raw reasoning summaries are superseded by the structured ProgressLedgerBlock
        return false;
      }
      return true;
    });

    const blocks: FeedRenderBlock[] = [];
    let readBuf: FileReadEvent[] = [];
    let createBuf: FileCreateEvent[] = [];
    let editBuf: FileEditEvent[] = [];
    let exploreBuf: ExploreToolEvent[] = [];

    const flushReads = () => {
      if (readBuf.length === 0) return;
      if (readBuf.length === 1) {
        blocks.push({ kind: 'single', id: readBuf[0].id, event: readBuf[0] });
      } else {
        blocks.push({
          kind: 'read_group',
          id: `rg:${readBuf[0].id}`,
          events: [...readBuf],
        });
      }
      readBuf = [];
    };

    const flushCreates = () => {
      if (createBuf.length === 0) return;
      if (createBuf.length === 1) {
        blocks.push({ kind: 'single', id: createBuf[0].id, event: createBuf[0] });
      } else {
        blocks.push({
          kind: 'create_group',
          id: `cg:${createBuf[0].id}`,
          events: [...createBuf],
        });
      }
      createBuf = [];
    };

    const flushEdits = () => {
      if (editBuf.length === 0) return;
      if (editBuf.length === 1) {
        blocks.push({ kind: 'single', id: editBuf[0].id, event: editBuf[0] });
      } else {
        blocks.push({
          kind: 'edit_group',
          id: `eg:${editBuf[0].id}`,
          events: [...editBuf],
        });
      }
      editBuf = [];
    };

    const flushExplores = () => {
      if (exploreBuf.length === 0) return;
      blocks.push({
        kind: 'explore_group',
        id: `xg:${exploreBuf[0].id}`,
        events: [...exploreBuf],
      });
      exploreBuf = [];
    };

    for (const ev of visible) {
      if (ev.type === 'file_read') {
        flushCreates();
        flushEdits();
        flushExplores();
        readBuf.push(ev);
      } else if (ev.type === 'file_created') {
        flushReads();
        flushEdits();
        flushExplores();
        createBuf.push(ev);
      } else if (ev.type === 'file_edited') {
        flushReads();
        flushCreates();
        flushExplores();
        editBuf.push(ev);
      } else if (
        (ev.type === 'tool_call_started' || ev.type === 'tool_call_completed') &&
        PROJECT_EXPLORE_TOOLS.has(ev.toolName)
      ) {
        flushReads();
        flushCreates();
        flushEdits();
        exploreBuf.push(ev);
      } else {
        flushReads();
        flushCreates();
        flushEdits();
        flushExplores();
        blocks.push({ kind: 'single', id: ev.id, event: ev });
      }
    }
    flushReads();
    flushCreates();
    flushEdits();
    flushExplores();
    return blocks;
  }, [activityEvents, run.liveTools]);

  const collapsibleIds = useMemo(() => {
    const ids: Array<{ id: string; defaultOpen: boolean }> = [];
    for (const b of feedBlocks) {
      if (b.kind === 'read_group' || b.kind === 'create_group' || b.kind === 'edit_group' || b.kind === 'explore_group') {
        ids.push({ id: b.id, defaultOpen: false });
      } else {
        const ev = b.event;
        if (ev.type === 'file_created' || ev.type === 'file_edited') {
          if (ev.diff) ids.push({ id: ev.id, defaultOpen: false });
        } else if (ev.type === 'terminal_started' || ev.type === 'terminal_output') {
          const liveTerm = run.terminals?.find((item) => item.id === ev.terminalId);
          const termStatus =
            liveTerm?.status ||
            (ev.type === 'terminal_started'
              ? isLiveActiveRun
                ? 'running'
                : 'failed'
              : ev.status === 'failed'
              ? 'failed'
              : 'completed');
          ids.push({ id: ev.id, defaultOpen: termStatus === 'running' || termStatus === 'failed' });
        } else if (ev.type === 'search_result' || ev.type === 'project_search') {
          ids.push({ id: ev.id, defaultOpen: false });
        }
      }
    }
    return ids;
  }, [feedBlocks, run.terminals, isLiveActiveRun]);

  const anyCollapsed = collapsibleIds.some((item) => !(expandedIds[item.id] ?? item.defaultOpen));

  const handleToggleAll = () => {
    const nextOpen = anyCollapsed;
    setExpandedIds((prev) => {
      const updated = { ...prev };
      for (const item of collapsibleIds) {
        updated[item.id] = nextOpen;
      }
      return updated;
    });
  };

  const terminalHasActivityEvent = useMemo(
    () =>
      activityEvents.some(
        (e) => e.type === 'terminal_started' || e.type === 'terminal_output'
      ),
    [activityEvents]
  );

  const handleCopyText = (text: string, target: 'goal' | 'output') => {
    navigator.clipboard.writeText(text);
    if (target === 'goal') {
      setCopiedGoal(true);
      setTimeout(() => setCopiedGoal(false), 2000);
    } else {
      setCopiedOutput(true);
      setTimeout(() => setCopiedOutput(false), 2000);
    }
  };

  const handleExportFormat = async (format: 'md' | 'txt' | 'html' | 'pdf') => {
    setExportOpen(false);
    if (!proseContent) return;
    if (onDownloadResponse) {
      await onDownloadResponse(proseContent, format);
      setExportSuccess(true);
      setTimeout(() => setExportSuccess(false), 2500);
    }
  };

  const renderDiffLines = (diffText: string, maxLines = 80) =>
    diffText
      .split('\n')
      .slice(0, maxLines)
      .map((line, idx) => {
        const isAdd = line.startsWith('+') && !line.startsWith('+++');
        const isDel = line.startsWith('-') && !line.startsWith('---');
        const isHunk = line.startsWith('@@');
        const cls = isAdd
          ? 'bg-emerald-500/[0.08] text-emerald-300 px-1.5 -mx-1.5 rounded-sm'
          : isDel
          ? 'bg-rose-500/[0.09] text-rose-300 px-1.5 -mx-1.5 rounded-sm'
          : isHunk
          ? 'text-sky-400/90'
          : 'text-muted-foreground';
        return (
          <div key={idx} className={cls}>
            {line || ' '}
          </div>
        );
      });

  const renderActivityBlock = (block: FeedRenderBlock) => {
    if (block.kind === 'explore_group') {
      const isOpen = expandedIds[block.id] ?? false;
      const isPending =
        isLiveActiveRun && block.events.some((e) => e.type === 'tool_call_started');
      return (
        <div
          key={block.id}
          className="border border-border/60 rounded-lg bg-transparent overflow-hidden"
        >
          <button
            type="button"
            onClick={() => toggleExpand(block.id, false)}
            className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-white/[0.03] text-xs cursor-pointer text-start"
          >
            <div className="flex items-center gap-2 min-w-0">
              {isPending ? (
                <Loader2 size={13} className="animate-spin text-sky-400 shrink-0" />
              ) : (
                <Compass size={13} className="text-emerald-400 shrink-0" />
              )}
              <span className="font-medium text-foreground">{t.agent.actLookedThroughProject}</span>
            </div>
            <div className="text-muted-foreground shrink-0">
              {isOpen ? (
                <ChevronDown size={13} />
              ) : isRtl ? (
                <ChevronLeft size={13} />
              ) : (
                <ChevronRight size={13} />
              )}
            </div>
          </button>

          {isOpen && (
            <div className="border-t border-border/50 divide-y divide-border/40">
              {block.events.map((ev) => (
                <div
                  key={ev.id}
                  className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {getToolCategoryIcon(ev.toolName)}
                    <span dir="ltr" className="font-mono text-foreground/80 shrink-0">
                      {ev.toolName}
                    </span>
                    {ev.argsSummary && (
                      <span dir="ltr" className="font-mono truncate">
                        {ev.argsSummary}
                      </span>
                    )}
                  </div>
                  {ev.type === 'tool_call_completed' && (
                    <span className="font-mono tabular-nums shrink-0">
                      {Math.round(ev.durationMs)}ms
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (block.kind === 'read_group') {
      const isOpen = expandedIds[block.id] ?? false;
      return (
        <div
          key={block.id}
          className="border border-border/60 rounded-lg bg-transparent overflow-hidden"
        >
          <button
            type="button"
            onClick={() => toggleExpand(block.id, false)}
            className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-white/[0.03] text-xs cursor-pointer text-start"
          >
            <div className="flex items-center gap-2 min-w-0">
              <FileText size={13} className="text-sky-400 shrink-0" />
              <span className="font-medium text-foreground">
                {t.agent.actReadGroup(block.events.length)}
              </span>
            </div>
            <div className="text-muted-foreground shrink-0">
              {isOpen ? (
                <ChevronDown size={13} />
              ) : isRtl ? (
                <ChevronLeft size={13} />
              ) : (
                <ChevronRight size={13} />
              )}
            </div>
          </button>

          {isOpen && (
            <div className="border-t border-border/50 divide-y divide-border/40 max-h-56 overflow-y-auto custom-scrollbar">
              {block.events.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onInspectFile(ev.filePath, ev.lineNumber)}
                  className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-white/[0.04] text-xs text-start cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText size={12} className="text-sky-400/80 shrink-0" />
                    <span dir="ltr" className="font-mono text-sky-300 hover:underline truncate">
                      {ev.filePath}
                    </span>
                  </div>
                  {typeof ev.totalLines === 'number' && (
                    <span className="text-[11px] font-mono tabular-nums text-muted-foreground shrink-0">
                      {ev.lineNumber || 1}-{ev.endLine || ev.totalLines} / {ev.totalLines}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (block.kind === 'create_group') {
      const isOpen = expandedIds[block.id] ?? false;
      const totalAdds = block.events.reduce((sum, item) => sum + (item.additions || 0), 0);

      return (
        <div
          key={block.id}
          className="border border-border/60 rounded-lg bg-transparent overflow-hidden"
        >
          <button
            type="button"
            onClick={() => toggleExpand(block.id, false)}
            className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-white/[0.03] text-xs cursor-pointer text-start"
          >
            <div className="flex items-center gap-2 min-w-0">
              <FilePlus2 size={13} className="text-emerald-400 shrink-0" />
              <span className="font-medium text-foreground">
                {t.agent.actCreatedGroup(block.events.length)}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono tabular-nums">
              {totalAdds > 0 && <span className="text-emerald-400">+{totalAdds}</span>}
              <span className="text-muted-foreground">
                {isOpen ? (
                  <ChevronDown size={13} />
                ) : isRtl ? (
                  <ChevronLeft size={13} />
                ) : (
                  <ChevronRight size={13} />
                )}
              </span>
            </div>
          </button>

          {isOpen && (
            <div className="border-t border-border/50 divide-y divide-border/40 max-h-64 overflow-y-auto custom-scrollbar">
              {block.events.map((ev) => {
                const subOpen = expandedIds[ev.id] ?? false;
                const diffText = ev.diff || '';
                const baseName = ev.filePath.split('/').pop() || ev.filePath;
                return (
                  <div key={ev.id}>
                    <div className="px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-white/[0.03]">
                      <button
                        type="button"
                        onClick={() => onInspectFile(ev.filePath)}
                        title={ev.filePath}
                        className="flex items-center gap-2 min-w-0 flex-1 text-start cursor-pointer group"
                      >
                        <FilePlus2 size={12} className="text-emerald-400 shrink-0" />
                        <span
                          dir="ltr"
                          className="text-xs font-mono text-foreground group-hover:text-sky-300 group-hover:underline truncate"
                        >
                          {baseName}
                        </span>
                        {baseName !== ev.filePath && (
                          <span dir="ltr" className="text-[11px] font-mono text-muted-foreground/70 truncate">
                            {ev.filePath}
                          </span>
                        )}
                      </button>

                      <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono tabular-nums">
                        {ev.additions > 0 && <span className="text-emerald-400">+{ev.additions}</span>}
                        {diffText && (
                          <button
                            type="button"
                            onClick={() => toggleExpand(ev.id, false)}
                            className="p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                            aria-label="Toggle diff"
                          >
                            {subOpen ? (
                              <ChevronDown size={12} />
                            ) : isRtl ? (
                              <ChevronLeft size={12} />
                            ) : (
                              <ChevronRight size={12} />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {subOpen && diffText && (
                      <pre
                        dir="ltr"
                        className="border-t border-border/50 p-2.5 bg-transparent text-[11px] font-mono whitespace-pre-wrap [overflow-wrap:anywhere] break-words overflow-y-auto overflow-x-hidden max-h-48 custom-scrollbar"
                      >
                        {renderDiffLines(diffText, 60)}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    if (block.kind === 'edit_group') {
      const isOpen = expandedIds[block.id] ?? false;
      const totalAdds = block.events.reduce((sum, item) => sum + (item.additions || 0), 0);
      const totalDels = block.events.reduce(
        (sum, item) => sum + (item.deletions || 0),
        0
      );

      return (
        <div
          key={block.id}
          className="border border-border/60 rounded-lg bg-transparent overflow-hidden"
        >
          <button
            type="button"
            onClick={() => toggleExpand(block.id, false)}
            className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-white/[0.03] text-xs cursor-pointer text-start"
          >
            <div className="flex items-center gap-2 min-w-0">
              <FileEdit size={13} className="text-amber-400 shrink-0" />
              <span className="font-medium text-foreground">
                {t.agent.actEditedGroup(block.events.length)}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono tabular-nums">
              {totalAdds > 0 && <span className="text-emerald-400">+{totalAdds}</span>}
              {totalDels > 0 && <span className="text-rose-400">-{totalDels}</span>}
              <span className="text-muted-foreground">
                {isOpen ? (
                  <ChevronDown size={13} />
                ) : isRtl ? (
                  <ChevronLeft size={13} />
                ) : (
                  <ChevronRight size={13} />
                )}
              </span>
            </div>
          </button>

          {isOpen && (
            <div className="border-t border-border/50 divide-y divide-border/40 max-h-64 overflow-y-auto custom-scrollbar">
              {block.events.map((ev) => {
                const subOpen = expandedIds[ev.id] ?? false;
                const diffText = ev.diff || '';
                const baseName = ev.filePath.split('/').pop() || ev.filePath;
                return (
                  <div key={ev.id}>
                    <div className="px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-white/[0.03]">
                      <button
                        type="button"
                        onClick={() => onInspectFile(ev.filePath, ev.lineNumber)}
                        title={ev.filePath}
                        className="flex items-center gap-2 min-w-0 flex-1 text-start cursor-pointer group"
                      >
                        <FileEdit size={12} className="text-amber-400 shrink-0" />
                        <span
                          dir="ltr"
                          className="text-xs font-mono text-foreground group-hover:text-sky-300 group-hover:underline truncate"
                        >
                          {baseName}
                        </span>
                        {baseName !== ev.filePath && (
                          <span dir="ltr" className="text-[11px] font-mono text-muted-foreground/70 truncate">
                            {ev.filePath}
                          </span>
                        )}
                      </button>

                      <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono tabular-nums">
                        {ev.additions > 0 && <span className="text-emerald-400">+{ev.additions}</span>}
                        {ev.deletions > 0 && (
                          <span className="text-rose-400">-{ev.deletions}</span>
                        )}
                        {diffText && (
                          <button
                            type="button"
                            onClick={() => toggleExpand(ev.id, false)}
                            className="p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                            aria-label="Toggle diff"
                          >
                            {subOpen ? (
                              <ChevronDown size={12} />
                            ) : isRtl ? (
                              <ChevronLeft size={12} />
                            ) : (
                              <ChevronRight size={12} />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {subOpen && diffText && (
                      <pre
                        dir="ltr"
                        className="border-t border-border/50 p-2.5 bg-transparent text-[11px] font-mono whitespace-pre-wrap [overflow-wrap:anywhere] break-words overflow-y-auto overflow-x-hidden max-h-48 custom-scrollbar"
                      >
                        {renderDiffLines(diffText, 60)}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    const ev = block.event;

    switch (ev.type) {
      case 'file_read':
        return (
          <button
            key={ev.id}
            type="button"
            onClick={() => onInspectFile(ev.filePath, ev.lineNumber)}
            className="w-full px-3 py-1.5 rounded-xl border border-border/70 bg-transparent hover:bg-white/[0.04] flex items-center justify-between gap-2 text-xs text-start cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-2 min-w-0">
              <FileText size={13} className="text-sky-400 shrink-0" />
              <span className="text-muted-foreground shrink-0">{t.agent.actRead}</span>
              <span dir="ltr" className="font-mono text-sky-300 hover:underline truncate">
                {ev.filePath}
              </span>
            </div>
            {typeof ev.totalLines === 'number' && (
              <span className="text-[11px] font-mono tabular-nums text-muted-foreground shrink-0">
                {ev.lineNumber || 1}-{ev.endLine || ev.totalLines} / {ev.totalLines}
              </span>
            )}
          </button>
        );

      case 'file_created':
      case 'file_edited': {
        const isOpen = expandedIds[ev.id] ?? false;
        const diffText = ev.diff || '';
        return (
          <div
            key={ev.id}
            className="border border-border/80 rounded-xl bg-transparent overflow-hidden"
          >
            <div className="px-3 py-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onInspectFile(ev.filePath, ev.type === 'file_edited' ? ev.lineNumber : undefined)}
                className="flex items-center gap-2 min-w-0 flex-1 text-start cursor-pointer group"
              >
                {ev.type === 'file_created' ? (
                  <FilePlus2 size={13} className="text-emerald-400 shrink-0" />
                ) : (
                  <FileEdit size={13} className="text-amber-400 shrink-0" />
                )}
                <span className="text-xs font-medium text-foreground shrink-0">
                  {ev.type === 'file_created' ? t.agent.actCreated : t.agent.actEdited}
                </span>
                <span dir="ltr" className="text-xs font-mono text-sky-300 group-hover:underline truncate">
                  {ev.filePath}
                </span>
              </button>

              <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono tabular-nums">
                {ev.additions > 0 && <span className="text-emerald-400">+{ev.additions}</span>}
                {ev.type === 'file_edited' && ev.deletions > 0 && (
                  <span className="text-rose-400">-{ev.deletions}</span>
                )}
                {diffText && (
                  <button
                    type="button"
                    onClick={() => toggleExpand(ev.id, false)}
                    className="p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                    aria-label="Toggle diff"
                  >
                    {isOpen ? (
                      <ChevronDown size={13} />
                    ) : isRtl ? (
                      <ChevronLeft size={13} />
                    ) : (
                      <ChevronRight size={13} />
                    )}
                  </button>
                )}
              </div>
            </div>

            {isOpen && diffText && (
              <pre
                dir="ltr"
                className="border-t border-border/60 p-2.5 bg-transparent text-[11px] font-mono whitespace-pre-wrap [overflow-wrap:anywhere] break-words overflow-y-auto overflow-x-hidden max-h-56 custom-scrollbar"
              >
                {renderDiffLines(diffText, 80)}
              </pre>
            )}
          </div>
        );
      }

      case 'terminal_started':
      case 'terminal_output': {
        const liveTerm = run.terminals?.find((item) => item.id === ev.terminalId);
        const rawTermStatus =
          liveTerm?.status ||
          (ev.type === 'terminal_started'
            ? 'running'
            : ev.status === 'failed'
            ? 'failed'
            : 'completed');
        const effectiveStatus =
          rawTermStatus === 'running' && !isLiveActiveRun
            ? isPaused || isInterrupted
              ? 'paused'
              : 'failed'
            : rawTermStatus;
        const defaultOpen = effectiveStatus === 'running' || effectiveStatus === 'failed';
        const isOpen = expandedIds[ev.id] ?? defaultOpen;
        const stdoutText = liveTerm?.stdout ?? (ev.type === 'terminal_output' ? ev.stdout : '');
        const stderrText = liveTerm?.stderr ?? (ev.type === 'terminal_output' ? ev.stderr : '');
        const exitCode = liveTerm?.exitCode ?? (ev.type === 'terminal_output' ? ev.exitCode : null);
        const durationMs = liveTerm?.durationMs ?? (ev.type === 'terminal_output' ? ev.durationMs : 0);

        return (
          <div
            key={ev.id}
            className="border border-border rounded-xl bg-transparent overflow-hidden"
          >
            <button
              type="button"
              onClick={() => toggleExpand(ev.id, defaultOpen)}
              className="w-full px-3.5 py-2 flex items-center justify-between gap-2 hover:bg-white/[0.03] transition-colors cursor-pointer text-start"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {effectiveStatus === 'running' ? (
                  <Loader2 size={13} className="animate-spin text-sky-400 shrink-0" />
                ) : effectiveStatus === 'paused' ? (
                  <Pause size={13} className="text-amber-400 shrink-0" />
                ) : effectiveStatus === 'completed' ? (
                  <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
                ) : (
                  <XCircle size={13} className="text-rose-400 shrink-0" />
                )}
                <Terminal size={13} className="text-emerald-400/80 shrink-0" />
                <code dir="ltr" className="text-xs font-mono text-foreground truncate">
                  {ev.command}
                </code>
                {ev.elevated && (
                  <span className="text-[10px] font-medium text-rose-300 shrink-0">
                    · {t.agent.actElevatedBadge}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums shrink-0 text-muted-foreground">
                {exitCode !== null && (
                  <span>
                    {t.agent.exitCodeLabel} {exitCode}
                  </span>
                )}
                {durationMs > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{Math.round(durationMs)}ms</span>
                  </>
                )}
                {isOpen ? (
                  <ChevronDown size={13} />
                ) : isRtl ? (
                  <ChevronLeft size={13} />
                ) : (
                  <ChevronRight size={13} />
                )}
              </div>
            </button>

            {isOpen && (
              <div className="border-t border-border/70 p-3 space-y-2 bg-transparent">
                <div dir="ltr" className="text-[11px] font-mono text-muted-foreground truncate">
                  cwd: {ev.cwd}
                </div>
                {stdoutText && (
                  <pre
                    dir="ltr"
                    className="text-[11px] font-mono text-foreground/90 whitespace-pre-wrap [overflow-wrap:anywhere] break-words max-h-56 overflow-y-auto overflow-x-hidden custom-scrollbar"
                  >
                    {stdoutText}
                  </pre>
                )}
                {stderrText && (
                  <pre
                    dir="ltr"
                    className="text-[11px] font-mono text-rose-300/90 whitespace-pre-wrap [overflow-wrap:anywhere] break-words max-h-40 overflow-y-auto overflow-x-hidden custom-scrollbar"
                  >
                    {stderrText}
                  </pre>
                )}
              </div>
            )}
          </div>
        );
      }

      case 'search_started':
        return (
          <div
            key={ev.id}
            className="px-3 py-2 rounded-xl border border-border/70 bg-transparent flex items-center gap-2 text-xs text-muted-foreground"
          >
            {isLiveActiveRun ? (
              <Loader2 size={13} className="animate-spin text-sky-400 shrink-0" />
            ) : (
              <Globe size={13} className="text-sky-400/80 shrink-0" />
            )}
            <span>{t.agent.actSearch}:</span>
            <span dir="auto" className="text-foreground truncate">
              {ev.query}
            </span>
          </div>
        );

      case 'search_result': {
        const isOpen = expandedIds[ev.id] ?? false;
        const queryTags = (
          ev.refinedQueries && ev.refinedQueries.length > 0 ? ev.refinedQueries : [ev.query]
        ).slice(0, 4);

        const uniqueDomains: Array<{ domain: string; url: string }> = [];
        const seenDom = new Set<string>();
        for (const src of ev.sources) {
          const dom = (src.domain || '').replace(/^www\./, '');
          if (!dom || seenDom.has(dom)) continue;
          seenDom.add(dom);
          uniqueDomains.push({ domain: dom, url: src.url });
        }
        const totalCount = ev.sources.length > 0 ? ev.sources.length : ev.pagesRead;
        const previewDomains = uniqueDomains.slice(0, 3);
        const remainingCount = Math.max(0, uniqueDomains.length - previewDomains.length);

        return (
          <div
            key={ev.id}
            className="border border-border/60 rounded-lg bg-transparent overflow-hidden"
          >
            <button
              type="button"
              onClick={() => toggleExpand(ev.id, false)}
              className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-white/[0.03] text-xs cursor-pointer text-start"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <Globe size={13} className="text-sky-400 shrink-0" />
                <span className="font-medium text-foreground shrink-0">{t.agent.actSearch}</span>
              </div>
              {ev.sources.length > 0 && (
                <span className="text-muted-foreground shrink-0">
                  {isOpen ? (
                    <ChevronDown size={13} />
                  ) : isRtl ? (
                    <ChevronLeft size={13} />
                  ) : (
                    <ChevronRight size={13} />
                  )}
                </span>
              )}
            </button>

            <div className="px-3 pb-2.5 pt-0.5 space-y-1.5">
              <div className="flex flex-wrap gap-1.5">
                {queryTags.map((q, idx) => (
                  <code
                    key={`${ev.id}-q-${idx}`}
                    dir="ltr"
                    className="inline-block px-2 py-0.5 rounded bg-transparent border border-border/50 text-[11px] font-mono text-foreground/95 max-w-full truncate"
                  >
                    {q}
                  </code>
                ))}
              </div>

              {(totalCount > 0 || previewDomains.length > 0) && (
                <div className="text-xs text-muted-foreground leading-relaxed flex flex-wrap items-baseline gap-x-1">
                  <span>{t.agent.actSearchedWebSummary(totalCount)}</span>
                  {previewDomains.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{t.agent.actSourcesInclude}</span>
                      {previewDomains.map((domItem, idx) => (
                        <React.Fragment key={`${ev.id}-dom-${domItem.domain}`}>
                          {idx > 0 && <span>,</span>}
                          <a
                            href={domItem.url}
                            target="_blank"
                            rel="noreferrer"
                            dir="ltr"
                            className="text-sky-400 hover:underline font-mono text-[11px]"
                          >
                            {domItem.domain}
                          </a>
                        </React.Fragment>
                      ))}
                      {remainingCount > 0 && <span>{t.agent.actAndMore(remainingCount)}</span>}
                    </>
                  )}
                </div>
              )}
            </div>

            {isOpen && ev.sources.length > 0 && (
              <div className="border-t border-border/50 p-2.5 space-y-1.5 max-h-64 overflow-y-auto custom-scrollbar">
                {ev.sources.map((src, idx) => (
                  <a
                    key={`${ev.id}-src-${idx}`}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block p-2 rounded-lg hover:bg-white/[0.04] border border-border/50 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span dir="auto" className="text-xs font-medium text-sky-300 truncate">
                        {src.title}
                      </span>
                      <div className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground shrink-0">
                        <span>{src.domain}</span>
                        <ExternalLink size={10} />
                      </div>
                    </div>
                    {src.excerpt && (
                      <p dir="auto" className="text-[11px] text-muted-foreground mt-1 line-clamp-2">
                        {src.excerpt}
                      </p>
                    )}
                  </a>
                ))}
              </div>
            )}
          </div>
        );
      }

      case 'project_search': {
        const matchCount = ev.matchCount ?? ev.matches.length;
        const fileCount =
          ev.fileCount ??
          new Set(ev.matches.map((m) => m.filePath || (m as any).path || '')).size;
        const defaultSearchOpen = matchCount > 0 && matchCount <= 12;
        const isOpen = expandedIds[ev.id] ?? defaultSearchOpen;
        const resolveMatchPath = (filePath: string) => {
          if (filePath.startsWith('/')) return filePath;
          const rootBase = (ev.rootPath || run.workspaceRoot || '').replace(/\/+$/, '');
          return rootBase ? `${rootBase}/${filePath}` : filePath;
        };
        return (
          <div
            key={ev.id}
            className="border border-border/70 rounded-xl bg-transparent overflow-hidden"
          >
            <button
              type="button"
              onClick={() => toggleExpand(ev.id, defaultSearchOpen)}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 hover:bg-white/[0.03] text-xs cursor-pointer text-start"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <Search size={13} className="text-sky-400 shrink-0" />
                <span className="font-medium text-foreground shrink-0">{t.agent.actProjectSearch}</span>
                <code dir="ltr" className="font-mono text-muted-foreground truncate">
                  {ev.query}
                </code>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-muted-foreground shrink-0">
                <span>{t.agent.actMatchesCount(matchCount, fileCount)}</span>
                {isOpen ? (
                  <ChevronDown size={13} />
                ) : isRtl ? (
                  <ChevronLeft size={13} />
                ) : (
                  <ChevronRight size={13} />
                )}
              </div>
            </button>

            {isOpen && ev.matches.length > 0 && (
              <div className="border-t border-border/60 divide-y divide-border/50 max-h-56 overflow-y-auto custom-scrollbar">
                {ev.matches.map((m, idx) => {
                  const hitPath = m.filePath || (m as any).path || '';
                  const hitLine = m.lineNumber ?? (m as any).line ?? 1;
                  return (
                    <button
                      key={`${ev.id}-pm-${idx}`}
                      type="button"
                      onClick={() => onInspectFile(resolveMatchPath(hitPath), hitLine)}
                      className="w-full px-3 py-1.5 flex items-start justify-between gap-2 hover:bg-white/[0.04] text-xs text-start cursor-pointer"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div dir="ltr" className="font-mono text-[11px] text-sky-300 truncate">
                          {hitPath}:{hitLine}
                        </div>
                        {m.preview && (
                          <div dir="ltr" className="font-mono text-[11px] text-muted-foreground truncate">
                            {m.preview}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      }

      case 'tool_call_started':
      case 'tool_call_completed': {
        const isDone = ev.type === 'tool_call_completed';
        const isErr = ev.status === 'failed';
        const isDeleteTool = ev.toolName === 'fs_delete';
        return (
          <div
            key={ev.id}
            className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border text-xs bg-transparent ${
              isDeleteTool
                ? 'border-rose-500/40'
                : 'border-border/60'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {!isDone ? (
                isLiveActiveRun ? (
                  <Loader2 size={12} className="animate-spin text-sky-400 shrink-0" />
                ) : isPaused || isInterrupted ? (
                  <Pause size={12} className="text-amber-400 shrink-0" />
                ) : (
                  <XCircle size={12} className="text-rose-400 shrink-0" />
                )
              ) : isErr ? (
                <XCircle size={12} className="text-rose-400 shrink-0" />
              ) : (
                <CheckCircle2 size={12} className="text-emerald-400 shrink-0" />
              )}
              {getToolCategoryIcon(ev.toolName)}
              <span dir="ltr" className="font-mono text-foreground shrink-0">
                {ev.toolSource === 'mcp' && ev.serverName
                  ? `MCP(${ev.serverName}): ${ev.toolName}`
                  : isDeleteTool
                  ? `${t.agent.actDeleted}: ${ev.toolName}`
                  : ev.toolName}
              </span>
              {ev.type === 'tool_call_started' && ev.argsSummary && (
                <span dir="ltr" className="font-mono text-[11px] text-muted-foreground truncate">
                  {ev.argsSummary}
                </span>
              )}
              {isDone && ev.error && (
                <span dir="auto" className="text-[11px] text-rose-300 truncate">
                  {ev.error}
                </span>
              )}
            </div>
            {isDone && (
              <span className="text-[11px] font-mono tabular-nums text-muted-foreground shrink-0">
                {Math.round(ev.durationMs)}ms
              </span>
            )}
          </div>
        );
      }

      case 'analysis_started':
        return (
          <div
            key={ev.id}
            className="px-3 py-1.5 rounded-xl border border-border/60 bg-transparent flex items-center gap-2 text-xs text-muted-foreground"
          >
            <BrainCircuit size={13} className="text-sky-400 shrink-0" />
            <span dir="auto">{ev.detail || ev.title}</span>
          </div>
        );

      case 'warning':
        return (
          <div
            key={ev.id}
            className="px-3 py-2 rounded-xl border border-amber-500/35 bg-transparent flex items-start gap-2 text-xs text-amber-300"
          >
            <AlertTriangle size={13} className="shrink-0 mt-0.5" />
            <span dir="auto">{ev.detail}</span>
          </div>
        );

      case 'retry':
        return (
          <div
            key={ev.id}
            className="px-3 py-1.5 rounded-xl border border-amber-500/30 bg-transparent flex items-center justify-between gap-2 text-xs text-amber-300"
          >
            <div className="flex items-center gap-2 min-w-0">
              <RotateCw size={12} className="shrink-0" />
              <span dir="auto" className="truncate">
                {t.agent.actRetry}: {ev.detail}
              </span>
            </div>
            <span className="font-mono tabular-nums text-[11px] shrink-0">
              {ev.attempt}/{ev.maxAttempts}
            </span>
          </div>
        );

      case 'approval_required':
      case 'approval_resolved':
        return (
          <div
            key={ev.id}
            className="px-3 py-1.5 rounded-xl border border-border/60 bg-transparent flex items-center gap-2 text-xs text-muted-foreground"
          >
            <ShieldAlert size={13} className="text-amber-400 shrink-0" />
            <span dir="auto">{ev.title}</span>
          </div>
        );

      case 'task_failed':
      case 'step_failed':
        if (ev.type === 'task_failed' && run.errorMessage && ev.error === run.errorMessage) {
          return null;
        }
        return (
          <div
            key={ev.id}
            className="px-3 py-2 rounded-xl border border-rose-500/35 bg-transparent flex items-start gap-2 text-xs text-rose-300"
          >
            <XCircle size={13} className="shrink-0 mt-0.5" />
            <span dir="auto">{ev.error}</span>
          </div>
        );

      case 'task_cancelled':
        return (
          <div
            key={ev.id}
            className="px-3 py-1.5 rounded-xl border border-border/70 bg-transparent text-xs text-muted-foreground"
          >
            {t.agent.statusCancelled}
          </div>
        );

      default:
        return null;
    }
  };

  const hasWorkingSteps =
    hasAgentThinking ||
    hasProgressLedger ||
    feedBlocks.length > 0 ||
    (!hasTypedActivity && Boolean(run.liveTools && run.liveTools.length > 0));

  const showOutputActions =
    !isRunning &&
    !isAwaitingApproval &&
    Boolean(proseContent);

  return (
    <div dir={dir} className="group mb-7 sm:mb-8 animate-fade-in flex flex-col gap-5 min-w-0">
      {/* User Goal Row (Open Chat Parity) */}
      <div className="flex gap-2.5 sm:gap-4 min-w-0">
        <div className="flex-shrink-0 mt-1">
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-secondary flex items-center justify-center text-secondary-foreground">
            <User size={15} />
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-medium text-sm text-muted-foreground mb-1 flex items-center gap-2">
            <span>{t.chat.you}</span>
          </div>
          <div
            dir="auto"
            className="text-base leading-relaxed text-foreground whitespace-pre-wrap break-words text-start"
          >
            {run.goal}
          </div>
          <div className="flex items-center gap-1.5 mt-2">
            <button
              type="button"
              onClick={() => handleCopyText(run.goal, 'goal')}
              className="p-1.5 rounded-lg transition-all duration-150 text-muted-foreground hover:text-foreground hover:bg-white/10 active:bg-white/15 active:text-white active:scale-95 cursor-pointer"
              title={t.chat.copyMessage}
            >
              {copiedGoal ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
            </button>
            {onEditGoal && !isActive && (
              <button
                type="button"
                onClick={onEditGoal}
                className="p-1.5 rounded-lg transition-all duration-150 text-muted-foreground hover:text-foreground hover:bg-white/10 active:bg-white/15 active:text-white active:scale-95 cursor-pointer"
                title={t.agent.editGoalTooltip}
              >
                <Pencil size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Agent Execution Widgets Row (Tools, Tasks, Approvals, Browser — strictly separate from chat prose) */}
      <div
        data-testid="agent-execution-widgets"
        className="flex gap-2.5 sm:gap-4 min-w-0"
      >
        <div className="hidden sm:flex flex-shrink-0 mt-0.5 w-8 h-8 items-center justify-center">
          <div
            className={`w-8 h-8 rounded-xl border bg-transparent flex items-center justify-center transition-colors ${
              isLiveActiveRun
                ? 'border-emerald-500/40 text-emerald-400'
                : 'border-border/70 text-foreground/80'
            }`}
          >
            <AgentLogoIcon size={17} />
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-3">
          {/* Top Model & Provider Header Badge (consistent with Chat & Deep Research ordering) */}
          <div className="font-medium text-sm text-muted-foreground mb-1 flex items-center gap-2 flex-wrap">
            <span
              dir="ltr"
              data-testid="agent-model-header-badge"
              className="text-xs bg-muted px-1.5 py-0.5 rounded text-muted-foreground truncate max-w-full [unicode-bidi:isolate]"
            >
              {modelDisplayName || run.model}
            </span>
          </div>

          {/* Compact Inline Status & Controls Strip */}
          <div className="flex items-center justify-between gap-2.5 flex-wrap min-w-0">
            <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap min-w-0">
              <span className="sm:hidden inline-flex items-center justify-center text-emerald-400">
                <AgentLogoIcon size={15} />
              </span>
              <span className={`font-semibold ${statusColor} inline-flex items-center gap-1.5`}>
                {isRunning && <Loader2 size={12} className="animate-spin" />}
                {isPaused && <Pause size={12} />}
                {isAwaitingApproval && <ShieldAlert size={12} />}
                {run.status === 'completed' && <CheckCircle2 size={12} />}
                {(run.status === 'failed' || run.status === 'cancelled') && <XCircle size={12} />}
                {statusLabel}
              </span>
              <span className="text-muted-foreground/40" aria-hidden="true">·</span>
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground shrink-0">
                {isRunning ? t.agent.runningForLabel : t.agent.ranForLabel} {runElapsedText}
              </span>
              {run.workspaceRoot && (
                <>
                  <span className="text-muted-foreground/40" aria-hidden="true">·</span>
                  <span dir="ltr" className="font-mono text-[11px] truncate max-w-full sm:max-w-[240px]">
                    {run.workspaceRoot}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
              {run.diffs && run.diffs.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenDiffModal}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border hover:bg-white/10 text-xs font-medium text-foreground transition-colors cursor-pointer"
                >
                  <FileDiff size={13} />
                  <span className="tabular-nums">{t.agent.changesBtn(run.diffs.length)}</span>
                </button>
              )}
              {isRunning && (
                <button
                  type="button"
                  onClick={() => void onPause()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border hover:bg-white/10 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <Pause size={12} />
                  <span>{t.agent.pauseBtn}</span>
                </button>
              )}
              {(isPaused || isInterrupted) && (
                <button
                  type="button"
                  onClick={() => void onResume()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border hover:bg-white/10 text-xs text-foreground transition-colors cursor-pointer"
                >
                  <Play size={12} />
                  <span>{t.agent.resumeBtn}</span>
                </button>
              )}
              {isActive && (
                <button
                  type="button"
                  onClick={() => void onCancel()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border hover:border-rose-500/40 hover:bg-rose-500/10 text-xs text-rose-300 transition-colors cursor-pointer"
                >
                  <Square size={11} />
                  <span>{t.agent.cancelBtn}</span>
                </button>
              )}
            </div>
          </div>

          {/* Execution Environment Advisory */}
          {!run.executionAvailable && run.executionReason && (
            <div className="px-3 py-2 rounded-lg border border-border/80 bg-transparent flex items-start gap-2 text-[11px] text-muted-foreground">
              <AlertTriangle size={13} className="text-amber-400 shrink-0 mt-0.5" />
              <span dir="auto" className="leading-relaxed text-start">
                {t.agent.localizeExecutionReason(run.executionReason)}
              </span>
            </div>
          )}

          {/* Actual Capabilities / Tools Used Strip */}
          {(() => {
            const capCounts = new Map<string, number>();
            const bump = (key: string) => capCounts.set(key, (capCounts.get(key) || 0) + 1);
            const evs = Array.isArray(run.activityEvents) ? run.activityEvents : [];
            for (const ev of evs) {
              if (ev.type !== 'tool_call_completed') continue;
              const name = (ev.toolName || '').toLowerCase();
              if (name === 'load_skill') bump('skills');
              else if (name === 'ui_ux_pro_max_search') bump('uiux');
              else if (name === 'awesome_design_md_fetch') bump('designmd');
              else if (name === 'code_graph_analyze') bump('graph');
              else if (name === 'sitemap_flow_scan') bump('sitemap');
              else if (name === 'threejs_generate_scene' || name === 'img2threejs_reconstruct') bump('threejs');
              else if (name === 'playwright_browser') bump('browser');
              else if (name === 'exec_command' || name === 'exec_elevated_command') bump('terminal');
              else if (name === 'web_search_and_read' || name === 'web_deep_research') bump('web');
            }
            if (run.liveWorkspace?.graph && !capCounts.has('graph')) bump('graph');
            if (run.liveWorkspace?.sitemap && !capCounts.has('sitemap')) bump('sitemap');
            if (run.liveWorkspace?.browser && !capCounts.has('browser')) bump('browser');
            if (run.liveWorkspace?.three && !capCounts.has('threejs')) bump('threejs');
            if (capCounts.size === 0) return null;

            const labels: Record<string, { ar: string; en: string; jumpToWorkspace?: boolean }> = {
              skills: { ar: 'المهارات', en: 'Skills' },
              uiux: { ar: 'UI/UX Pro Max', en: 'UI/UX Pro Max' },
              designmd: { ar: 'DESIGN.md', en: 'DESIGN.md' },
              graph: { ar: 'خريطة الكود', en: 'Code Graph', jumpToWorkspace: true },
              sitemap: { ar: 'خريطة الموقع', en: 'Sitemap & Flow', jumpToWorkspace: true },
              threejs: { ar: 'Three.js 3D', en: 'Three.js 3D', jumpToWorkspace: true },
              terminal: { ar: 'الطرفية والاختبارات', en: 'Terminal & Tests' },
              browser: { ar: 'معاينة المتصفح', en: 'Browser Preview', jumpToWorkspace: true },
              web: { ar: 'بحث الويب', en: 'Web Research' },
            };

            return (
              <div className="flex items-center gap-1.5 flex-wrap px-0.5">
                <span className="text-[10.5px] font-medium text-muted-foreground me-1">
                  {isRtl ? 'الأدوات المُستخدَمة:' : 'Capabilities used:'}
                </span>
                {Array.from(capCounts.entries()).map(([key, count]) => {
                  const meta = labels[key];
                  if (!meta) return null;
                  const canJump = Boolean(meta.jumpToWorkspace && run.liveWorkspace);
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={!canJump}
                      onClick={() => {
                        if (!canJump) return;
                        const el = document.getElementById(`live-workspace-${run.id}`);
                        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-border/70 bg-transparent text-[10.5px] font-medium text-foreground/90 ${
                        canJump ? 'hover:bg-white/10 cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <span>{isRtl ? meta.ar : meta.en}</span>
                      {count > 1 && (
                        <span className="text-[10px] font-mono text-muted-foreground tabular-nums">×{count}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })()}

          {/* Hierarchical Task Plan Tree (shown above execution steps) */}
          {run.tasks && run.tasks.length > 0 && (
            <AgentTaskTree
              tasks={run.tasks}
              planVersion={run.planVersion}
              stepCount={run.stepCount}
              maxSteps={run.maxSteps}
            />
          )}

          {/* Working Through Steps Collapsible Trace */}
          {hasWorkingSteps && (
            <div className="border border-border/70 rounded-xl bg-transparent overflow-hidden">
              <div className="px-3.5 py-2 flex items-center justify-between gap-2 bg-transparent">
                <button
                  type="button"
                  onClick={() => setWorkingStepsOpen((prev) => !prev)}
                  aria-expanded={workingStepsOpen}
                  className="flex items-center gap-2 min-w-0 flex-1 text-start cursor-pointer"
                >
                  <Brain size={14} className="text-muted-foreground shrink-0" />
                  <span className="text-xs sm:text-[13px] font-medium text-foreground">
                    {t.agent.workingThroughSteps}
                  </span>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  {workingStepsOpen && collapsibleIds.length > 1 && (
                    <button
                      type="button"
                      onClick={handleToggleAll}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-border/60 hover:bg-white/10 text-[11px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    >
                      <ChevronsUpDown size={11} />
                      <span>{anyCollapsed ? t.agent.actExpandAll : t.agent.actCollapseAll}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setWorkingStepsOpen((prev) => !prev)}
                    aria-label={t.agent.workingThroughSteps}
                    className="p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {workingStepsOpen ? (
                      <ChevronDown size={14} />
                    ) : isRtl ? (
                      <ChevronLeft size={14} />
                    ) : (
                      <ChevronRight size={14} />
                    )}
                  </button>
                </div>
              </div>

              {workingStepsOpen && (
                <div className="border-t border-border/60 p-2.5 sm:p-3 space-y-2">
                  {hasAgentThinking && (
                    <ThinkingBlock
                      thinking={agentReasoningText}
                      isThinking={isAgentThinkingNow}
                      elapsedMs={run.thinkingDurationMs}
                      activeSince={run.thinkingActiveSince}
                      startedAt={run.thinkingStartedAt}
                    />
                  )}

                  {hasProgressLedger && (
                    <ProgressLedgerBlock
                      entries={run.progressLedger || []}
                      isActive={isRunning && !run.assistantOutput}
                    />
                  )}

                  {feedBlocks.length > 0 && (
                    <div className="space-y-1.5">
                      {feedBlocks.map(renderActivityBlock)}
                    </div>
                  )}

                  {!hasTypedActivity && run.liveTools && run.liveTools.length > 0 && (
                    <div className="space-y-1 text-xs">
                      {run.liveTools.slice(-6).map((tool) => (
                        <div
                          key={tool.toolCallId}
                          className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-border/60 bg-transparent"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {tool.status === 'running' ? (
                              isLiveActiveRun ? (
                                <Loader2 size={12} className="animate-spin text-sky-400 shrink-0" />
                              ) : isPaused || isInterrupted ? (
                                <Pause size={12} className="text-amber-400 shrink-0" />
                              ) : (
                                <XCircle size={12} className="text-rose-400 shrink-0" />
                              )
                            ) : tool.status === 'ok' ? (
                              <CheckCircle2 size={12} className="text-emerald-400 shrink-0" />
                            ) : (
                              <XCircle size={12} className="text-rose-400 shrink-0" />
                            )}
                            {getToolCategoryIcon(tool.toolName)}
                            <span dir="ltr" className="font-mono text-foreground shrink-0">
                              {tool.toolName}
                            </span>
                            {tool.argsSummary && (
                              <span dir="ltr" className="font-mono text-[11px] text-muted-foreground truncate">
                                {tool.argsSummary}
                              </span>
                            )}
                          </div>
                          {typeof tool.durationMs === 'number' && (
                            <span className="text-[11px] font-mono tabular-nums text-muted-foreground shrink-0">
                              {Math.round(tool.durationMs)}ms
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Pending Human Approval Gate */}
          {run.pendingApproval && run.pendingApproval.decision === 'pending' && (
            <AgentApprovalCard approval={run.pendingApproval} onDecision={onApproveDecision} />
          )}

          {/* Fallback Terminal Execution Logs */}
          {!terminalHasActivityEvent && run.terminals && run.terminals.length > 0 && (
            <AgentTerminalPanel terminals={run.terminals} />
          )}

          {/* Unified Collapsible / Expandable Live Interactive Workspace */}
          {run.liveWorkspace && (
            <div id={`live-workspace-${run.id}`}>
              <LiveWorkspaceWidget
                runId={run.id}
                workspaceRoot={run.workspaceRoot}
                liveWorkspace={run.liveWorkspace}
                browserAutonomousMode={run.browserAutonomousMode}
                onTakeControl={onTakeControl || (async () => undefined)}
                onReturnControl={onReturnControl || (async () => undefined)}
                onToggleBrowserAutonomous={onToggleBrowserAutonomous}
                onBrowserAction={onBrowserAction}
              />
            </div>
          )}

          {/* Interrupted Banner */}
          {isInterrupted && (
            <div className="px-3.5 py-2.5 rounded-xl border border-amber-500/35 bg-transparent text-xs text-amber-200 flex items-center justify-between gap-3 flex-wrap">
              <span>{t.agent.actPartialPreserved}</span>
              <button
                type="button"
                onClick={() => void onResume()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-black text-xs font-semibold cursor-pointer"
              >
                <Play size={11} />
                <span>{t.agent.resumeBtn}</span>
              </button>
            </div>
          )}

          {/* Error Banner with Root-Cause Hint & One-Click Fallback Model Retry */}
          {run.errorMessage && (() => {
            const raw = run.errorMessage;
            const low = raw.toLowerCase();
            let diagnosis = '';
            if (low.includes('429') || low.includes('rate limit') || low.includes('quota')) {
              diagnosis = isRtl
                ? 'تم تجاوز حد الطلبات (Rate Limit / 429) على هذا المزود. جرّب نموذجاً بديلاً الآن بنقرة واحدة.'
                : 'Provider rate limit / quota reached (HTTP 429). Retry with a fallback model in one click.';
            } else if (low.includes('404') || low.includes('not found')) {
              diagnosis = isRtl
                ? 'النموذج أو المسار غير متاح حالياً لدى المزود (HTTP 404). بدّل إلى نموذج بديل متاح.'
                : 'Model or endpoint not found on provider (HTTP 404). Switch to an available fallback model.';
            } else if (low.includes('401') || low.includes('403') || low.includes('api key') || low.includes('unauthorized') || low.includes('not_configured')) {
              diagnosis = isRtl
                ? 'مفتاح API غير مضبوط أو غير صالح (أو تمت إعادة ضبطه في وضع المعاينة المؤقت). حدّث المفتاح أو جرّب نموذجاً مجانياً بديلاً.'
                : 'API key missing or invalid (note: hosted preview resets ephemeral keys on restart). Update key or retry with a free fallback model.';
            } else if (low.includes('stopped repeated non-retryable') || low.includes('circuit breaker')) {
              diagnosis = isRtl
                ? 'توقف الوكيل لحماية الجلسة بعد تكرار خطأ غير قابل للإعادة. أعد المحاولة بنفس الهدف أو بنموذج أكثر استقراراً.'
                : 'Agent halted after repeating a non-retryable tool error. Retry the goal or switch to a stronger model.';
            } else if (low.includes('timeout') || low.includes('econn') || low.includes('fetch failed')) {
              diagnosis = isRtl
                ? 'انقطع الاتصال أو انتهت مهلة المزود. أعد المحاولة أو استخدم نموذجاً بديلاً.'
                : 'Provider connection dropped or timed out. Retry or switch to a fallback model.';
            }
            const alts = fallbackModels.filter((m) => m.id !== run.model).slice(0, 2);
            return (
              <div className="px-3.5 py-3 rounded-xl border border-rose-500/35 bg-rose-500/[0.04] text-xs flex flex-col gap-2">
                {diagnosis && (
                  <div className="text-rose-200 font-medium leading-relaxed text-start">
                    {diagnosis}
                  </div>
                )}
                <div dir="auto" className="text-[11px] font-mono text-rose-300/85 break-words text-start">
                  {raw}
                </div>
                {(onRetryRun || (onRetryWithModel && alts.length > 0)) && (
                  <div className="flex items-center gap-2 flex-wrap pt-0.5">
                    {onRetryRun && (
                      <button
                        type="button"
                        onClick={onRetryRun}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border hover:border-white/30 hover:bg-white/[0.06] text-foreground text-[11px] font-medium transition-colors cursor-pointer"
                      >
                        <RotateCcw size={11} />
                        <span>{isRtl ? 'إعادة المحاولة' : 'Retry'}</span>
                      </button>
                    )}
                    {onRetryWithModel && alts.map((alt) => (
                      <button
                        key={alt.id}
                        type="button"
                        onClick={() => onRetryWithModel(alt.id)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white text-black hover:bg-white/90 text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        <Play size={10} />
                        <span className="truncate max-w-[200px]" dir="auto">
                          {isRtl ? `جرّب: ${alt.name}` : `Retry with ${alt.name}`}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* End of Execution Widgets Column */}
        </div>
      </div>

      {/* Standalone Conversational Chat Reply (Always rendered outside Agent Steps, browser, and progress widgets) */}
      {proseContent && (
        <div
          data-testid="agent-prose-reply"
          className="flex gap-2.5 sm:gap-4 min-w-0"
        >
          <div className="hidden sm:flex flex-shrink-0 mt-0.5 w-8 h-8 items-center justify-center">
            <div className="w-8 h-8 rounded-full border border-border/70 bg-transparent flex items-center justify-center text-foreground/85">
              <AgentLogoIcon size={16} />
            </div>
          </div>
          <div className="flex-1 min-w-0 space-y-2">
            <div className="text-base leading-relaxed text-foreground min-w-0 w-full max-w-full">
              <MarkdownRenderer
                content={proseContent}
                enableAutoRtl={true}
                isStreaming={isRunning}
              />
            </div>

          {/* Chat-Parity Assistant Action Bar (Copy, Retry, Export, Metadata) */}
          {showOutputActions && (
            <>
              <div className="flex items-center gap-1.5 mt-1">
                <button
                  type="button"
                  onClick={() => handleCopyText(proseContent, 'output')}
                  className="p-1.5 rounded-lg transition-all duration-150 text-muted-foreground hover:text-foreground hover:bg-white/10 active:bg-white/15 active:text-white active:scale-95 cursor-pointer"
                  title={t.agent.copyOutputTooltip}
                >
                  {copiedOutput ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                </button>

                {onRetryRun && (
                  <button
                    type="button"
                    onClick={onRetryRun}
                    className="p-1.5 rounded-lg transition-all duration-150 text-muted-foreground hover:text-foreground hover:bg-white/10 active:bg-white/15 active:text-white active:scale-95 cursor-pointer"
                    title={t.agent.retryRunTooltip}
                  >
                    <RotateCcw size={14} />
                  </button>
                )}

                {onDownloadResponse && (
                  <div className="relative" ref={exportMenuRef}>
                    <button
                      type="button"
                      onClick={() => setExportOpen((prev) => !prev)}
                      className={`p-1.5 rounded-lg transition-all duration-150 cursor-pointer active:scale-95 active:bg-white/15 active:text-white ${
                        exportOpen || exportSuccess
                          ? 'bg-white/15 text-white'
                          : 'text-muted-foreground hover:text-foreground hover:bg-white/10'
                      }`}
                      title={t.chat.exportResponse}
                    >
                      {exportSuccess ? (
                        <Check size={14} className="text-emerald-400" />
                      ) : (
                        <Download size={14} />
                      )}
                    </button>

                    <AnimatePresence>
                      {exportOpen && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.92, y: 6 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.92, y: 6 }}
                          transition={{ type: 'spring', damping: 25, stiffness: 360 }}
                          className="absolute start-0 bottom-full mb-2 w-48 bg-[#141414]/95 backdrop-blur-xl border border-white/15 rounded-2xl shadow-2xl p-1.5 z-50 flex flex-col gap-1"
                        >
                          <button
                            type="button"
                            onClick={() => void handleExportFormat('md')}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-foreground hover:bg-white/10 active:bg-white/15 active:text-white active:scale-95 rounded-xl text-start transition-all duration-150 cursor-pointer"
                          >
                            <FileText size={15} className="text-purple-400 shrink-0" />
                            <span>{t.chat.exportMarkdown}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleExportFormat('txt')}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-foreground hover:bg-white/10 active:bg-white/15 active:text-white active:scale-95 rounded-xl text-start transition-all duration-150 cursor-pointer"
                          >
                            <FileText size={15} className="text-sky-400 shrink-0" />
                            <span>{t.chat.exportPlainText}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleExportFormat('html')}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-foreground hover:bg-white/10 active:bg-white/15 active:text-white active:scale-95 rounded-xl text-start transition-all duration-150 cursor-pointer"
                          >
                            <FileCode size={15} className="text-emerald-400 shrink-0" />
                            <span>{t.chat.exportHtml}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleExportFormat('pdf')}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-foreground hover:bg-white/10 active:bg-white/15 active:text-white active:scale-95 rounded-xl text-start transition-all duration-150 cursor-pointer"
                          >
                            <FileText size={15} className="text-rose-400 shrink-0" />
                            <span>{t.chat.exportPdf}</span>
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 text-xs text-muted-foreground/80 hover:text-muted-foreground mt-1 select-none transition-colors flex-wrap">
                <Info size={13} className="shrink-0" />
                <span dir="ltr" className="[unicode-bidi:isolate]">
                  {modelDisplayName || run.model}
                </span>
                <span>·</span>
                <span className="tabular-nums">{runElapsedText}</span>
              </div>

              {isLatestRun &&
                run.relatedQuestions &&
                run.relatedQuestions.length > 0 &&
                onSelectFollowUp && (
                  <div className="mt-4 animate-fade-in border-t border-border pt-3">
                    <div className="flex items-center gap-2 text-muted-foreground mb-2 text-sm font-medium select-none">
                      <Repeat2 size={14} /> <span>{t.chat.related}</span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      {run.relatedQuestions.map((q, qIdx) => {
                        const isRtlQuestion = /[\u0600-\u06FF\u0590-\u05FF]/.test(q);
                        return (
                          <button
                            key={qIdx}
                            type="button"
                            dir={isRtlQuestion ? 'rtl' : 'ltr'}
                            onClick={() => onSelectFollowUp(q)}
                            className="w-full flex items-center justify-between gap-3 px-3 py-2 text-sm text-muted-foreground hover:text-foreground transition-colors rounded-xl hover:bg-white/[0.04] border border-transparent hover:border-white/10 group cursor-pointer text-start"
                          >
                            <span className="leading-relaxed flex-1 text-start">{q}</span>
                            <Plus
                              size={15}
                              className="shrink-0 text-muted-foreground group-hover:text-foreground transition-colors"
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
            </>
          )}
          </div>
        </div>
      )}
    </div>
  );
};
