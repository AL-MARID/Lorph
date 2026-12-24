import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  FolderGit2,
  Folder,
  FolderOpen,
  Globe,
  Plus,
  Shield,
  ShieldCheck,
  AlertTriangle,
  FileDiff,
  FileCode2,
  Sparkles,
  Check,
  X,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  ArrowLeft,
  ArrowRight,
  CornerLeftUp,
  Lock,
  Loader2,
  RefreshCw,
  Trash2,
  Star,
  Wrench,
  Settings2,
  Activity,
} from 'lucide-react';
import type {
  AgentApprovalMode,
  ExecutionEnvironmentStatus,
  FsEntryItem,
  ModelToolCapability,
  SkillMetadataItem,
  ToolAvailabilityStatus,
  ToolRegistryHealthReport,
  WorkspaceInfo,
} from '../types';
import {
  listFsDirectory,
  listWorkspaceFiles,
  searchFsEntries,
} from '../services/agentApi';
import { useLanguage } from '../i18n/LanguageContext';

interface AgentComposerDockProps {
  workspaces: WorkspaceInfo[];
  activeWorkspace: WorkspaceInfo | null;
  selectedWorkspaceIds: string[];
  onSelectWorkspace: (id: string) => Promise<unknown>;
  onSetSelectedWorkspaces: (ids: string[], primaryId?: string) => Promise<unknown>;
  onUpdateWorkspaceConfig: (
    id: string,
    patch: {
      name?: string;
      readOnly?: boolean;
      isActive?: boolean;
      selectedForTask?: boolean;
    }
  ) => Promise<unknown>;
  onRemoveWorkspace: (id: string) => Promise<unknown>;
  onAddWorkspace: (payload: {
    rootPath: string;
    name?: string;
    entryType?: 'directory' | 'file';
    readOnly?: boolean;
    activate?: boolean;
    selectedForTask?: boolean;
  }) => Promise<unknown>;
  onOpenFsBrowser: () => void;
  onOpenSkillsManager: () => void;
  approvalMode: AgentApprovalMode;
  onApprovalModeChange: (mode: AgentApprovalMode) => void;
  browserAutonomousMode?: boolean;
  onBrowserAutonomousModeChange?: (enabled: boolean) => void;
  execStatus: ExecutionEnvironmentStatus | null;
  toolCapability: ModelToolCapability;
  toolHealth: ToolRegistryHealthReport | null;
  onRefreshToolHealth: () => Promise<unknown>;
  onVerifyToolCalling?: () => Promise<{
    ok: boolean;
    verified?: boolean;
    supported?: boolean;
    reason?: string;
    error?: string;
    cached?: boolean;
    rateLimited?: boolean;
    retryAfterSec?: number;
    detail?: {
      capability?: string;
      reason?: string;
    };
    latencyMs?: number;
  } | null>;
  activeRunDiffCount: number;
  onOpenDiffModal: () => void;
  skills: SkillMetadataItem[];
  composerInput: string;
  composerCursorIndex?: number;
  mentionKeyHandlerRef?: React.MutableRefObject<((e: React.KeyboardEvent) => boolean) | null>;
  onInsertMention: (trigger: '@' | '/', value: string, cursorAt?: number) => void;
}

const BIDI_MARKS_RE = /[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

export const AgentComposerDock: React.FC<AgentComposerDockProps> = ({
  workspaces,
  activeWorkspace,
  selectedWorkspaceIds,
  onSelectWorkspace,
  onSetSelectedWorkspaces,
  onUpdateWorkspaceConfig,
  onRemoveWorkspace,
  onAddWorkspace,
  onOpenFsBrowser,
  onOpenSkillsManager,
  approvalMode,
  onApprovalModeChange,
  browserAutonomousMode = false,
  onBrowserAutonomousModeChange,
  execStatus,
  toolCapability,
  toolHealth,
  onRefreshToolHealth,
  onVerifyToolCalling,
  activeRunDiffCount,
  onOpenDiffModal,
  skills,
  composerInput,
  composerCursorIndex,
  mentionKeyHandlerRef,
  onInsertMention,
}) => {
  const { t, dir, isRtl } = useLanguage();

  // Workspace selector popover + inline add form
  const [showWorkspacePopover, setShowWorkspacePopover] = useState(false);
  const [showAddWs, setShowAddWs] = useState(false);
  const [wsPath, setWsPath] = useState('');
  const [wsName, setWsName] = useState('');
  const [wsReadOnly, setWsReadOnly] = useState(false);
  const [wsError, setWsError] = useState('');
  const [addingWs, setAddingWs] = useState(false);

  // Tool health popover + live verification probe state
  const [showHealthPopover, setShowHealthPopover] = useState(false);
  const [refreshingHealth, setRefreshingHealth] = useState(false);
  const [verifyingTools, setVerifyingTools] = useState(false);
  const [probeCooldownUntil, setProbeCooldownUntil] = useState(0);
  const [verifyProbeMessage, setVerifyProbeMessage] = useState<{
    tone: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  // @ mention picker state (supports both workspace & independent OS filesystem)
  const [mentionMode, setMentionMode] = useState<'workspace' | 'os'>('workspace');
  const [includeHidden, setIncludeHidden] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  // Workspace mention results
  const [wsFiles, setWsFiles] = useState<Array<{ path: string; type: 'file' | 'dir'; size: number }>>([]);
  const [wsVisibleLimit, setWsVisibleLimit] = useState(25);
  const [wsLoading, setWsLoading] = useState(false);

  // OS FS mention results + navigation history
  const [osBrowseDir, setOsBrowseDir] = useState<string | undefined>(undefined);
  const osBrowseDirRef = useRef<string | undefined>(undefined);
  const [osParentDir, setOsParentDir] = useState<string | null>(null);
  const [osNavHistory, setOsNavHistory] = useState<string[]>([]);
  const [osEntries, setOsEntries] = useState<FsEntryItem[]>([]);
  const [osNextCursor, setOsNextCursor] = useState<number | null>(null);
  const [osPermissionError, setOsPermissionError] = useState('');
  const [osLoading, setOsLoading] = useState(false);
  const [dismissedAtCursorKey, setDismissedAtCursorKey] = useState<string | null>(null);

  const mentionAbortRef = useRef<AbortController | null>(null);
  const dockContainerRef = useRef<HTMLDivElement | null>(null);
  const healthBtnRef = useRef<HTMLButtonElement | null>(null);
  const workspaceBtnRef = useRef<HTMLButtonElement | null>(null);
  const healthPopoverRef = useRef<HTMLDivElement | null>(null);
  const workspacePopoverRef = useRef<HTMLDivElement | null>(null);
  const mentionPopoverRef = useRef<HTMLDivElement | null>(null);

  const [mentionPopoverStyle, setMentionPopoverStyle] = useState<React.CSSProperties>({
    position: 'fixed',
    visibility: 'hidden',
    top: -9999,
    left: -9999,
  });
  const [workspacePopoverStyle, setWorkspacePopoverStyle] = useState<React.CSSProperties>({
    position: 'fixed',
    visibility: 'hidden',
    top: -9999,
    left: -9999,
  });
  const [healthPopoverStyle, setHealthPopoverStyle] = useState<React.CSSProperties>({
    position: 'fixed',
    visibility: 'hidden',
    top: -9999,
    left: -9999,
  });

  useEffect(() => {
    osBrowseDirRef.current = osBrowseDir;
  }, [osBrowseDir]);

  useEffect(() => {
    if (!showHealthPopover && !showWorkspacePopover) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showHealthPopover) setShowHealthPopover(false);
        if (showWorkspacePopover) setShowWorkspacePopover(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (
        showHealthPopover &&
        !healthPopoverRef.current?.contains(target) &&
        !healthBtnRef.current?.contains(target)
      ) {
        setShowHealthPopover(false);
      }
      if (
        showWorkspacePopover &&
        !workspacePopoverRef.current?.contains(target) &&
        !workspaceBtnRef.current?.contains(target)
      ) {
        setShowWorkspacePopover(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [showHealthPopover, showWorkspacePopover]);

  // Cursor-aware & RTL/bidi-safe @ / detection
  const effectiveCursor =
    typeof composerCursorIndex === 'number'
      ? Math.max(0, Math.min(composerCursorIndex, composerInput.length))
      : composerInput.length;
  const textBeforeCursor = composerInput.slice(0, effectiveCursor).replace(BIDI_MARKS_RE, '');
  const mentionMatch = textBeforeCursor.match(/(?:^|[\s\u00A0])([@/])([^\s@/]*)$/);
  const rawActiveTrigger = mentionMatch ? (mentionMatch[1] as '@' | '/') : null;
  const mentionQuery = mentionMatch ? mentionMatch[2] : '';
  const triggerKey = rawActiveTrigger ? `${rawActiveTrigger}:${textBeforeCursor}` : null;

  // Reset dismissal immediately when cursor leaves a trigger token
  useEffect(() => {
    if (!triggerKey && dismissedAtCursorKey !== null) {
      setDismissedAtCursorKey(null);
    }
  }, [triggerKey, dismissedAtCursorKey]);

  const activeTrigger =
    rawActiveTrigger && dismissedAtCursorKey !== triggerKey ? rawActiveTrigger : null;

  const effectiveMentionSource: 'workspace' | 'os' = activeWorkspace ? mentionMode : 'os';

  const loadOsEntries = useCallback(
    async (targetDir: string | undefined, queryText: string, cursor = 0, append = false) => {
      mentionAbortRef.current?.abort();
      const ctrl = new AbortController();
      mentionAbortRef.current = ctrl;
      setOsLoading(true);
      if (!append) setOsPermissionError('');

      try {
        const trimmedQ = queryText.trim();
        const isAbsolutePrefix = trimmedQ.startsWith('/') || trimmedQ.startsWith('~');
        if (trimmedQ && !isAbsolutePrefix && trimmedQ.length >= 2 && targetDir && !append) {
          const searchRes = await searchFsEntries({
            root: targetDir,
            q: trimmedQ,
            hidden: includeHidden,
            limit: 60,
            signal: ctrl.signal,
          });
          if (!ctrl.signal.aborted) {
            osBrowseDirRef.current = searchRes.root;
            setOsBrowseDir(searchRes.root);
            setOsEntries(searchRes.entries || []);
            setOsNextCursor(null);
          }
        } else {
          const resolvedDir = isAbsolutePrefix ? trimmedQ : targetDir;
          const res = await listFsDirectory({
            path: resolvedDir,
            hidden: includeHidden,
            q: isAbsolutePrefix ? undefined : trimmedQ || undefined,
            cursor,
            limit: 50,
            signal: ctrl.signal,
          });
          if (!ctrl.signal.aborted) {
            osBrowseDirRef.current = res.currentPath;
            setOsBrowseDir(res.currentPath);
            setOsParentDir(res.parentPath);
            setOsEntries((prev) =>
              append ? [...prev, ...(res.entries || [])] : res.entries || []
            );
            setOsNextCursor(res.nextCursor);
            setOsPermissionError(res.permissionError || '');
          }
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError' && !ctrl.signal.aborted) {
          setOsPermissionError(err?.message || '');
          if (!append) setOsEntries([]);
        }
      } finally {
        if (!ctrl.signal.aborted) setOsLoading(false);
      }
    },
    [includeHidden]
  );

  const loadWorkspaceMentionFiles = useCallback(
    async (workspaceId: string, queryText: string) => {
      mentionAbortRef.current?.abort();
      const ctrl = new AbortController();
      mentionAbortRef.current = ctrl;
      setWsLoading(true);
      try {
        const items = await listWorkspaceFiles(workspaceId, queryText, '.', {
          hidden: includeHidden,
          signal: ctrl.signal,
        });
        if (!ctrl.signal.aborted) {
          setWsFiles(items);
          setWsVisibleLimit(25);
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError' && !ctrl.signal.aborted) {
          setWsFiles([]);
        }
      } finally {
        if (!ctrl.signal.aborted) setWsLoading(false);
      }
    },
    [includeHidden]
  );

  const enterOsSubdir = useCallback(
    (nextPath: string) => {
      const curr = osBrowseDirRef.current;
      if (curr && curr !== nextPath) {
        setOsNavHistory((prev) => (prev[prev.length - 1] === curr ? prev : [...prev.slice(-20), curr]));
      }
      osBrowseDirRef.current = nextPath;
      setOsBrowseDir(nextPath);
      setHighlightedIdx(0);
      if (activeTrigger === '@') {
        void loadOsEntries(nextPath, mentionQuery, 0, false);
      }
    },
    [activeTrigger, loadOsEntries, mentionQuery]
  );

  const canOsGoBack = osNavHistory.length > 0 || Boolean(osParentDir);

  const handleOsBack = useCallback(() => {
    if (osNavHistory.length > 0) {
      const prevPath = osNavHistory[osNavHistory.length - 1];
      setOsNavHistory((prev) => prev.slice(0, -1));
      osBrowseDirRef.current = prevPath;
      setOsBrowseDir(prevPath);
      void loadOsEntries(prevPath, mentionQuery, 0, false);
      return;
    }
    if (osParentDir) {
      osBrowseDirRef.current = osParentDir;
      setOsBrowseDir(osParentDir);
      void loadOsEntries(osParentDir, mentionQuery, 0, false);
    }
  }, [loadOsEntries, mentionQuery, osNavHistory, osParentDir]);

  // Trigger @ fetch cleanly without osBrowseDir dependency feedback loop
  useEffect(() => {
    if (activeTrigger !== '@') {
      mentionAbortRef.current?.abort();
      setWsFiles([]);
      setOsEntries([]);
      setOsPermissionError('');
      return;
    }

    const delay = mentionQuery ? 65 : 0;
    const timer = setTimeout(() => {
      if (effectiveMentionSource === 'workspace' && activeWorkspace?.id) {
        void loadWorkspaceMentionFiles(activeWorkspace.id, mentionQuery);
      } else {
        void loadOsEntries(osBrowseDirRef.current, mentionQuery, 0, false);
      }
    }, delay);

    return () => {
      clearTimeout(timer);
    };
  }, [
    activeTrigger,
    mentionQuery,
    includeHidden,
    effectiveMentionSource,
    activeWorkspace?.id,
    loadWorkspaceMentionFiles,
    loadOsEntries,
  ]);

  const lowerQ = mentionQuery.toLowerCase();
  const filteredSkills = useMemo(
    () =>
      activeTrigger === '/'
        ? skills
            .filter(
              (s) =>
                s.isEnabled &&
                (!lowerQ ||
                  s.name.toLowerCase().includes(lowerQ) ||
                  s.description.toLowerCase().includes(lowerQ))
            )
            .slice(0, 12)
        : [],
    [activeTrigger, lowerQ, skills]
  );

  const visibleWsFiles = useMemo(
    () => wsFiles.slice(0, wsVisibleLimit),
    [wsFiles, wsVisibleLimit]
  );

  const mentionItemCount =
    activeTrigger === '/'
      ? filteredSkills.length
      : activeTrigger === '@'
      ? effectiveMentionSource === 'workspace'
        ? visibleWsFiles.length
        : osEntries.length
      : 0;

  useEffect(() => {
    setHighlightedIdx(0);
  }, [activeTrigger, effectiveMentionSource, mentionQuery]);

  useEffect(() => {
    if (highlightedIdx >= mentionItemCount && mentionItemCount > 0) {
      setHighlightedIdx(mentionItemCount - 1);
    }
  }, [highlightedIdx, mentionItemCount]);

  // Register keyboard navigation (ArrowUp/ArrowDown/Enter/Escape) on active mention menu
  useEffect(() => {
    if (!mentionKeyHandlerRef) return;
    mentionKeyHandlerRef.current = (e: React.KeyboardEvent): boolean => {
      if (!activeTrigger) return false;
      if (e.key === 'Escape') {
        e.preventDefault();
        setDismissedAtCursorKey(triggerKey);
        return true;
      }
      if (mentionItemCount === 0) return false;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIdx((prev) => (prev + 1) % mentionItemCount);
        return true;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIdx((prev) => (prev - 1 + mentionItemCount) % mentionItemCount);
        return true;
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (activeTrigger === '/') {
          const sk = filteredSkills[highlightedIdx];
          if (sk) onInsertMention('/', sk.name, effectiveCursor);
          return true;
        }
        if (effectiveMentionSource === 'workspace') {
          const item = visibleWsFiles[highlightedIdx];
          if (item) onInsertMention('@', item.path, effectiveCursor);
          return true;
        }
        const osItem = osEntries[highlightedIdx];
        if (osItem) {
          onInsertMention('@', osItem.path, effectiveCursor);
          return true;
        }
      }
      return false;
    };
    return () => {
      if (mentionKeyHandlerRef) mentionKeyHandlerRef.current = null;
    };
  }, [
    mentionKeyHandlerRef,
    activeTrigger,
    triggerKey,
    mentionItemCount,
    filteredSkills,
    highlightedIdx,
    onInsertMention,
    effectiveCursor,
    effectiveMentionSource,
    visibleWsFiles,
    osEntries,
  ]);

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsPath.trim()) return;
    setWsError('');
    setAddingWs(true);
    try {
      await onAddWorkspace({
        rootPath: wsPath.trim(),
        name: wsName.trim() || undefined,
        readOnly: wsReadOnly,
        activate: true,
        selectedForTask: true,
      });
      setWsPath('');
      setWsName('');
      setWsReadOnly(false);
      setShowAddWs(false);
    } catch (err: any) {
      setWsError(err?.message || 'Failed to add workspace');
    } finally {
      setAddingWs(false);
    }
  };

  const toggleWorkspaceSelected = (ws: WorkspaceInfo) => {
    const currSet = new Set(selectedWorkspaceIds);
    if (currSet.has(ws.id)) {
      currSet.delete(ws.id);
    } else {
      currSet.add(ws.id);
    }
    const nextIds = Array.from(currSet);
    const nextPrimary =
      activeWorkspace?.id && nextIds.includes(activeWorkspace.id)
        ? activeWorkspace.id
        : nextIds[0];
    void onSetSelectedWorkspaces(nextIds, nextPrimary);
  };

  const renderToolStatusLabel = (status: ToolAvailabilityStatus): { text: string; color: string } => {
    switch (status) {
      case 'ready':
      case 'initialized':
        return { text: t.agent.toolReady, color: 'text-emerald-400' };
      case 'requires_approval':
        return { text: t.agent.toolRequiresApproval, color: 'text-sky-400' };
      case 'requires_workspace':
        return { text: t.agent.toolRequiresWorkspace, color: 'text-amber-400' };
      case 'requires_configuration':
      case 'unconfigured':
      case 'needs_setup':
        return { text: t.agent.toolRequiresConfig, color: 'text-amber-400' };
      case 'provider_unsupported':
      case 'unsupported':
        return { text: t.agent.toolUnsupported, color: 'text-rose-400' };
      case 'runtime_failure':
      case 'connection_failed':
        return { text: t.agent.toolRuntimeFailure, color: 'text-rose-400' };
      case 'uninstalled':
        return { text: t.agent.toolUninstalled, color: 'text-rose-400' };
      case 'registered':
        return { text: t.agent.toolRegistered, color: 'text-muted-foreground' };
      default:
        return { text: status, color: 'text-muted-foreground' };
    }
  };

  const selectedCount = selectedWorkspaceIds.length;
  const workspaceSummaryText = activeWorkspace
    ? selectedCount > 1
      ? `${activeWorkspace.name} (+${selectedCount - 1})`
      : `${activeWorkspace.name}`
    : t.agent.noWorkspaceSelected;

  const counts = toolHealth?.counts;

  const activePopoverKey = activeTrigger
    ? activeTrigger
    : showHealthPopover
    ? 'health'
    : showWorkspacePopover
    ? 'workspace'
    : null;

  const updateAnchoredPopoverPositions = useCallback(() => {
    const dockRect = dockContainerRef.current?.getBoundingClientRect();
    if (!dockRect || typeof window === 'undefined' || typeof document === 'undefined') return;

    const vv = window.visualViewport;
    const vvTop = vv?.offsetTop ?? 0;
    const vvLeft = vv?.offsetLeft ?? 0;
    const vh = vv?.height ?? window.innerHeight;
    const vw = vv?.width ?? window.innerWidth;
    const clientH = document.documentElement.clientHeight || window.innerHeight;
    const SAFE = 12;
    const GAP = 6;

    const computeVertical = (anchorRect: DOMRect, preferredMaxH: number): React.CSSProperties => {
      const spaceAbove = Math.max(0, anchorRect.top - (vvTop + SAFE) - GAP);
      const spaceBelow = Math.max(0, vvTop + vh - SAFE - anchorRect.bottom - GAP);
      const openAbove = spaceAbove >= 160 || spaceAbove >= spaceBelow;
      const availableH = openAbove ? spaceAbove : spaceBelow;
      const maxHeight = Math.max(110, Math.round(Math.min(preferredMaxH, availableH)));

      if (openAbove) {
        return {
          bottom: Math.round(Math.max(SAFE, clientH - anchorRect.top + GAP)),
          top: undefined,
          maxHeight,
          visibility: 'visible',
        };
      }
      return {
        top: Math.round(Math.max(vvTop + SAFE, anchorRect.bottom + GAP)),
        bottom: undefined,
        maxHeight,
        visibility: 'visible',
      };
    };

    const computeDockSpanHorizontal = (): React.CSSProperties => {
      const isNarrow = vw < 640;
      const rawLeft = isNarrow ? vvLeft + SAFE : dockRect.left + 24;
      const rawWidth = isNarrow ? vw - SAFE * 2 : Math.max(260, dockRect.width - 48);
      const minLeft = vvLeft + SAFE;
      const maxLeft = Math.max(minLeft, vvLeft + vw - SAFE - 240);
      const clampedLeft = Math.max(minLeft, Math.min(rawLeft, maxLeft));
      const maxAllowedWidth = Math.max(240, vvLeft + vw - SAFE - clampedLeft);
      return {
        left: Math.round(clampedLeft),
        width: Math.round(Math.min(rawWidth, maxAllowedWidth)),
      };
    };

    const computeContextualHorizontal = (anchorRect: DOMRect, preferredWidth: number): React.CSSProperties => {
      const maxAllowedW = Math.max(240, vw - SAFE * 2);
      const targetW = Math.round(Math.min(preferredWidth, maxAllowedW));
      const alignedLeft = isRtl ? anchorRect.right - targetW : anchorRect.left;
      const minLeft = vvLeft + SAFE;
      const maxLeft = Math.max(minLeft, vvLeft + vw - SAFE - targetW);
      const clampedLeft = Math.max(minLeft, Math.min(alignedLeft, maxLeft));
      return {
        left: Math.round(clampedLeft),
        width: targetW,
      };
    };

    if (activeTrigger === '@' || activeTrigger === '/') {
      const preferredH = activeTrigger === '@' ? Math.min(420, vh * 0.62) : Math.min(340, vh * 0.55);
      setMentionPopoverStyle({
        position: 'fixed',
        zIndex: 120,
        ...computeVertical(dockRect, preferredH),
        ...computeDockSpanHorizontal(),
      });
    }

    if (showWorkspacePopover) {
      const wsAnchor = workspaceBtnRef.current?.getBoundingClientRect() || dockRect;
      setWorkspacePopoverStyle({
        position: 'fixed',
        zIndex: 125,
        ...computeVertical(wsAnchor, Math.min(380, vh * 0.6)),
        ...computeContextualHorizontal(wsAnchor, 430),
      });
    }

    if (showHealthPopover) {
      const healthAnchor = healthBtnRef.current?.getBoundingClientRect() || dockRect;
      setHealthPopoverStyle({
        position: 'fixed',
        zIndex: 130,
        ...computeVertical(healthAnchor, Math.min(440, vh * 0.68)),
        ...computeContextualHorizontal(healthAnchor, 480),
      });
    }
  }, [activeTrigger, isRtl, showHealthPopover, showWorkspacePopover]);

  useLayoutEffect(() => {
    if (!activePopoverKey) return;
    updateAnchoredPopoverPositions();
    const rafId = window.requestAnimationFrame(updateAnchoredPopoverPositions);
    const vv = window.visualViewport;
    const ro =
      typeof ResizeObserver !== 'undefined' && dockContainerRef.current
        ? new ResizeObserver(() => updateAnchoredPopoverPositions())
        : null;
    if (ro && dockContainerRef.current) {
      ro.observe(dockContainerRef.current);
    }
    window.addEventListener('resize', updateAnchoredPopoverPositions);
    window.addEventListener('scroll', updateAnchoredPopoverPositions, true);
    window.addEventListener('transitionend', updateAnchoredPopoverPositions, true);
    vv?.addEventListener('resize', updateAnchoredPopoverPositions);
    vv?.addEventListener('scroll', updateAnchoredPopoverPositions);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', updateAnchoredPopoverPositions);
      window.removeEventListener('scroll', updateAnchoredPopoverPositions, true);
      window.removeEventListener('transitionend', updateAnchoredPopoverPositions, true);
      vv?.removeEventListener('resize', updateAnchoredPopoverPositions);
      vv?.removeEventListener('scroll', updateAnchoredPopoverPositions);
    };
  }, [
    activePopoverKey,
    updateAnchoredPopoverPositions,
    osEntries.length,
    wsFiles.length,
    filteredSkills.length,
    workspaces.length,
    showAddWs,
    verifyProbeMessage,
    toolHealth,
  ]);

  const floatingPopovers = (
    <>
      {/* Floating @ File & Folder Autocomplete Popover */}
      {activeTrigger === '@' && (
        <div
          ref={mentionPopoverRef}
          dir={dir}
          style={mentionPopoverStyle}
          className="flex flex-col bg-popover/95 backdrop-blur-xl border border-border rounded-xl shadow-2xl overflow-hidden"
        >
          <div className="px-3 py-1.5 border-b border-border/70 flex items-center justify-between gap-2 flex-wrap shrink-0 bg-background/50">
            <div className="flex items-center gap-1.5 min-w-0">
              {activeWorkspace && (
                <div className="inline-flex items-center gap-0.5 p-0.5 rounded-md border border-border bg-background/60">
                  <button
                    type="button"
                    onClick={() => setMentionMode('workspace')}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                      effectiveMentionSource === 'workspace'
                        ? 'bg-secondary text-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {t.agent.mentionWorkspaceTab}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMentionMode('os')}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                      effectiveMentionSource === 'os'
                        ? 'bg-secondary text-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {t.agent.mentionOsTab}
                  </button>
                </div>
              )}
              {!activeWorkspace && (
                <span className="text-[11px] font-medium text-muted-foreground">
                  {t.agent.mentionLinuxFsTitle}
                </span>
              )}
              {effectiveMentionSource === 'os' && osBrowseDir && (
                <span dir="ltr" className="text-[11px] font-mono text-muted-foreground truncate max-w-[180px] sm:max-w-[280px]">
                  {osBrowseDir}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {effectiveMentionSource === 'os' && canOsGoBack && (
                <button
                  type="button"
                  onClick={handleOsBack}
                  title={t.agent.fsBackBtn}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-border bg-white/5 hover:bg-white/15 text-[11px] font-semibold text-foreground cursor-pointer"
                >
                  {isRtl ? <ArrowRight size={12} /> : <ArrowLeft size={12} />}
                  <span>{t.agent.fsBackBtn}</span>
                </button>
              )}
              {effectiveMentionSource === 'os' && osParentDir && (
                <button
                  type="button"
                  onClick={() => enterOsSubdir(osParentDir)}
                  title={t.agent.fsUpBtn}
                  className="p-1 rounded border border-border hover:bg-white/10 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <CornerLeftUp size={12} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIncludeHidden((prev) => !prev)}
                title={t.agent.fsShowHidden}
                className={`p-1 rounded border cursor-pointer ${
                  includeHidden
                    ? 'border-white/30 bg-white/10 text-foreground'
                    : 'border-border text-muted-foreground hover:text-foreground'
                }`}
              >
                {includeHidden ? <Eye size={12} /> : <EyeOff size={12} />}
              </button>
              <button
                type="button"
                onClick={onOpenFsBrowser}
                className="px-2 py-0.5 rounded border border-border hover:bg-white/10 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {t.agent.browseLinuxFsBtn}
              </button>
              <button
                type="button"
                onClick={() => setDismissedAtCursorKey(triggerKey)}
                title={t.common.close}
                aria-label={t.common.close}
                className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-white/10 cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>
          </div>

          <div className="p-1.5 flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar">
            {effectiveMentionSource === 'workspace' ? (
              wsLoading ? (
                <div className="py-4 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                  <Loader2 size={13} className="animate-spin" />
                  <span>{t.common.loading}</span>
                </div>
              ) : visibleWsFiles.length === 0 ? (
                <div className="py-4 text-center text-xs text-muted-foreground">
                  {t.agent.fsEmptyDir}
                </div>
              ) : (
                <>
                  {visibleWsFiles.map((f, idx) => (
                    <button
                      key={f.path}
                      type="button"
                      onMouseEnter={() => setHighlightedIdx(idx)}
                      onClick={() => onInsertMention('@', f.path, effectiveCursor)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-foreground text-start cursor-pointer ${
                        idx === highlightedIdx ? 'bg-white/15' : 'hover:bg-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {f.type === 'dir' ? (
                          <Folder size={13} className="text-sky-400 shrink-0" />
                        ) : (
                          <FileCode2 size={13} className="text-muted-foreground shrink-0" />
                        )}
                        <span dir="ltr" className="font-mono truncate">
                          {f.path}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                        {f.type === 'dir' ? 'dir' : ''}
                      </span>
                    </button>
                  ))}
                  {wsFiles.length > wsVisibleLimit && (
                    <button
                      type="button"
                      onClick={() => setWsVisibleLimit((prev) => prev + 30)}
                      className="w-full py-1.5 text-center text-[11px] text-sky-400 hover:underline cursor-pointer"
                    >
                      {t.agent.fsLoadMore} ({wsFiles.length - wsVisibleLimit})
                    </button>
                  )}
                </>
              )
            ) : (
              <>
                {osPermissionError && (
                  <div className="mx-1 mb-1.5 px-2.5 py-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 text-[11px] text-amber-300 flex items-center gap-1.5">
                    <Lock size={12} className="shrink-0" />
                    <span>{osPermissionError}</span>
                  </div>
                )}
                {osLoading ? (
                  <div className="py-4 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                    <Loader2 size={13} className="animate-spin" />
                    <span>{t.common.loading}</span>
                  </div>
                ) : osEntries.length === 0 ? (
                  <div className="py-4 text-center text-xs text-muted-foreground">
                    {t.agent.fsEmptyDir}
                  </div>
                ) : (
                  <>
                    {osEntries.map((entry, idx) => {
                      const isDir = entry.type === 'dir' || entry.targetType === 'dir';
                      return (
                        <div
                          key={entry.path}
                          onMouseEnter={() => setHighlightedIdx(idx)}
                          className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-xs text-foreground ${
                            idx === highlightedIdx ? 'bg-white/15' : 'hover:bg-white/10'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (isDir) {
                                enterOsSubdir(entry.path);
                              } else {
                                onInsertMention('@', entry.path, effectiveCursor);
                              }
                            }}
                            className="flex items-center gap-2 min-w-0 flex-1 text-start cursor-pointer py-0.5"
                          >
                            {isDir ? (
                              <Folder size={13} className="text-sky-400 shrink-0" />
                            ) : (
                              <FileCode2 size={13} className="text-muted-foreground shrink-0" />
                            )}
                            <span dir="ltr" className="font-mono truncate">
                              {entry.relPath || entry.name}
                            </span>
                            {entry.restricted && <Lock size={11} className="text-amber-400 shrink-0" />}
                          </button>

                          {isDir && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => onInsertMention('@', entry.path, effectiveCursor)}
                                className="px-1.5 py-0.5 rounded border border-border/80 hover:bg-white/10 text-[10px] font-mono text-foreground cursor-pointer"
                              >
                                @{t.agent.mentionSelectItem}
                              </button>
                              <button
                                type="button"
                                onClick={() => enterOsSubdir(entry.path)}
                                title={t.agent.mentionOpenDir}
                                className="p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                              >
                                {isRtl ? <ChevronLeft size={13} /> : <ChevronRight size={13} />}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {osNextCursor !== null && (
                      <button
                        type="button"
                        onClick={() => void loadOsEntries(osBrowseDirRef.current, mentionQuery, osNextCursor, true)}
                        className="w-full py-1.5 text-center text-[11px] text-sky-400 hover:underline cursor-pointer"
                      >
                        {t.agent.fsLoadMore}
                      </button>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Floating Live / Slash Skills Menu */}
      {activeTrigger === '/' && (
        <div
          ref={mentionPopoverRef}
          dir={dir}
          style={mentionPopoverStyle}
          className="flex flex-col bg-popover/95 backdrop-blur-xl border border-border rounded-xl shadow-2xl overflow-hidden"
        >
          <div className="px-3 py-1.5 border-b border-border/70 flex items-center justify-between gap-2 shrink-0 bg-background/50">
            <span className="text-[11px] font-medium text-muted-foreground">
              {t.agent.mentionSkillsTitle}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenSkillsManager}
                className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:underline cursor-pointer"
              >
                <Settings2 size={11} />
                <span>{t.agent.skillsManageBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => setDismissedAtCursorKey(triggerKey)}
                title={t.common.close}
                aria-label={t.common.close}
                className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-white/10 cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>
          </div>
          <div className="p-1.5 flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar">
            {filteredSkills.length === 0 ? (
              <div className="py-3 px-2.5 text-xs text-muted-foreground flex items-center justify-between gap-2">
                <span>{t.agent.skillsNoFound}</span>
                <button
                  type="button"
                  onClick={onOpenSkillsManager}
                  className="text-sky-400 hover:underline shrink-0 cursor-pointer"
                >
                  {t.agent.skillsInstallBtn}
                </button>
              </div>
            ) : (
              filteredSkills.map((sk, idx) => (
                <button
                  key={sk.id}
                  type="button"
                  onMouseEnter={() => setHighlightedIdx(idx)}
                  onClick={() => onInsertMention('/', sk.name, effectiveCursor)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-foreground text-start cursor-pointer ${
                    idx === highlightedIdx ? 'bg-white/15' : 'hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Sparkles size={13} className="text-muted-foreground shrink-0" />
                    <span dir="ltr" className="font-mono font-medium shrink-0">
                      /{sk.name}
                    </span>
                    <span dir="auto" className="text-muted-foreground truncate">
                      {sk.description}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Multi-Workspace & Context Picker Popover */}
      {showWorkspacePopover && (
        <div
          ref={workspacePopoverRef}
          dir={dir}
          style={workspacePopoverStyle}
          className="flex flex-col bg-popover/95 backdrop-blur-xl border border-border rounded-xl shadow-2xl p-3 space-y-2.5 overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-semibold text-foreground">
              {t.agent.workspacesHeading}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setShowWorkspacePopover(false);
                  onOpenFsBrowser();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border hover:bg-white/10 text-[11px] font-medium text-foreground cursor-pointer"
              >
                <FolderOpen size={12} />
                <span>{t.agent.browseLinuxFsBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowWorkspacePopover(false)}
                className="p-1 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>
          </div>

          {workspaces.length === 0 ? (
            <div className="py-3 text-center text-xs text-muted-foreground space-y-2 border border-border/60 rounded-lg px-3 shrink-0">
              <p>{t.agent.noWorkspaceNeededHint}</p>
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar divide-y divide-border/50 border border-border/70 rounded-lg">
              {workspaces.map((ws) => {
                const isSelected = selectedWorkspaceIds.includes(ws.id);
                return (
                  <div
                    key={ws.id}
                    className="px-2.5 py-2 flex items-center justify-between gap-2 hover:bg-white/[0.02]"
                  >
                    <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleWorkspaceSelected(ws)}
                        title={t.agent.workspaceTaskCheckboxHint}
                        className="rounded border-border shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="font-medium text-foreground truncate">{ws.name}</span>
                          <span className="text-[10px] font-mono text-muted-foreground">
                            · {ws.entryType === 'file' ? t.agent.fileWorkspaceTag : t.agent.folderWorkspaceTag}
                          </span>
                          {ws.isActive && (
                            <span className="text-[10px] text-emerald-400 font-medium">
                              · {t.agent.primaryWorkspaceTag}
                            </span>
                          )}
                          {ws.readOnly && (
                            <span className="text-[10px] text-amber-400">
                              · {t.agent.readOnlyLabel}
                            </span>
                          )}
                        </div>
                        <div dir="ltr" className="text-[10px] font-mono text-muted-foreground truncate">
                          {ws.rootPath}
                        </div>
                      </div>
                    </label>

                    <div className="flex items-center gap-1 shrink-0">
                      {!ws.isActive && (
                        <button
                          type="button"
                          onClick={() => void onSelectWorkspace(ws.id)}
                          title={t.agent.activateWorkspace}
                          className="p-1 rounded hover:bg-white/10 text-muted-foreground hover:text-amber-400 cursor-pointer"
                        >
                          <Star size={12} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateWorkspaceConfig(ws.id, { readOnly: !ws.readOnly })
                        }
                        title={t.agent.readOnlyLabel}
                        className={`px-1.5 py-0.5 rounded border text-[10px] cursor-pointer ${
                          ws.readOnly
                            ? 'border-amber-500/40 text-amber-300'
                            : 'border-border text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        RO
                      </button>
                      <button
                        type="button"
                        onClick={() => void onRemoveWorkspace(ws.id)}
                        title={t.common.delete}
                        className="p-1 rounded hover:bg-rose-500/10 text-rose-400 cursor-pointer"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tool Registry Health & Live Probe Anchored Viewport-Safe Popover */}
      {showHealthPopover && (
        <div
          ref={healthPopoverRef}
          dir={dir}
          style={healthPopoverStyle}
          role="region"
          aria-label={t.agent.toolHealthTitle}
          className="flex flex-col bg-popover/95 backdrop-blur-xl border border-border rounded-xl shadow-2xl overflow-hidden"
        >
          {/* Fixed Popover Header */}
          <div className="px-3.5 py-2.5 border-b border-border/70 flex items-center justify-between gap-2 flex-wrap shrink-0 bg-background/50">
            <div className="flex items-center gap-2 min-w-0">
              <Wrench size={14} className="text-muted-foreground shrink-0" />
              <span className="text-xs font-semibold text-foreground truncate">
                {t.agent.toolHealthTitle}
              </span>
              {toolHealth && (
                <span className="text-[11px] font-mono tabular-nums text-muted-foreground shrink-0">
                  · {t.agent.toolHealthCount(toolHealth.readyCount, toolHealth.totalTools)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onVerifyToolCalling && (
                <button
                  type="button"
                  disabled={verifyingTools}
                  onClick={async () => {
                    if (Date.now() < probeCooldownUntil) {
                      const rem = Math.max(1, Math.ceil((probeCooldownUntil - Date.now()) / 1000));
                      setVerifyProbeMessage({
                        tone: 'warning',
                        text: t.agent.toolVerifyRateLimited(rem),
                      });
                      return;
                    }
                    setVerifyingTools(true);
                    setVerifyProbeMessage(null);
                    try {
                      const res = await onVerifyToolCalling();
                      if (res) {
                        const passed = Boolean(res.supported ?? res.verified);
                        const detailText =
                          res.reason ||
                          res.error ||
                          res.detail?.reason ||
                          (passed ? t.agent.toolVerifyPassed : t.agent.toolVerifyFailed);
                        const isRateLimited = Boolean(
                          !passed &&
                            (res.rateLimited ||
                              /HTTP 429|rate[_\s-]*limit|too many requests|cooling down/i.test(detailText))
                        );
                        if (passed) {
                          setProbeCooldownUntil(0);
                          setVerifyProbeMessage({
                            tone: 'success',
                            text: `${detailText}${res.latencyMs && !res.cached ? ` (${res.latencyMs}ms)` : ''}`,
                          });
                        } else if (isRateLimited) {
                          const waitSec = Math.max(2, Math.min(30, res.retryAfterSec || 5));
                          setProbeCooldownUntil(Date.now() + waitSec * 1000);
                          setVerifyProbeMessage({
                            tone: 'warning',
                            text: t.agent.toolVerifyRateLimited(waitSec),
                          });
                        } else {
                          setVerifyProbeMessage({
                            tone: 'error',
                            text: `${t.agent.toolVerifyFailed}: ${detailText}`,
                          });
                        }
                        void onRefreshToolHealth();
                      }
                    } catch (err: any) {
                      const errMsg = String(err?.message || '');
                      const isRateLimited = /HTTP 429|rate[_\s-]*limit|too many requests/i.test(errMsg);
                      if (isRateLimited) {
                        setProbeCooldownUntil(Date.now() + 5000);
                      }
                      setVerifyProbeMessage({
                        tone: isRateLimited ? 'warning' : 'error',
                        text: isRateLimited
                          ? t.agent.toolVerifyRateLimited(5)
                          : errMsg || t.agent.toolVerifyFailed,
                      });
                    } finally {
                      setVerifyingTools(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border hover:bg-white/10 text-[11px] font-medium text-foreground cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {verifyingTools ? (
                    <Loader2 size={11} className="animate-spin" />
                  ) : (
                    <Activity size={11} className="text-sky-400" />
                  )}
                  <span>
                    {verifyingTools ? t.agent.toolVerifyRunning : t.agent.toolVerifyLiveBtn}
                  </span>
                </button>
              )}
              <button
                type="button"
                disabled={refreshingHealth}
                onClick={async () => {
                  setRefreshingHealth(true);
                  try {
                    await onRefreshToolHealth();
                  } finally {
                    setRefreshingHealth(false);
                  }
                }}
                className="p-1.5 rounded-md hover:bg-white/10 text-muted-foreground hover:text-foreground cursor-pointer"
                title={t.common.refresh}
                aria-label={t.common.refresh}
              >
                <RefreshCw size={13} className={refreshingHealth ? 'animate-spin' : ''} />
              </button>
              <button
                type="button"
                onClick={() => setShowHealthPopover(false)}
                className="p-1.5 rounded-md hover:bg-white/10 text-muted-foreground hover:text-foreground cursor-pointer"
                title={t.common.close}
                aria-label={t.common.close}
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {/* Probe status + Clean Unboxed Tabular Summary */}
          {(verifyProbeMessage || counts) && (
            <div className="px-3.5 py-2 border-b border-border/50 space-y-2 shrink-0 bg-background/30">
              {verifyProbeMessage && (
                <div
                  className={`px-3 py-1.5 rounded-lg border text-[11px] ${
                    verifyProbeMessage.tone === 'success'
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                      : verifyProbeMessage.tone === 'warning'
                      ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                      : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                  }`}
                >
                  {verifyProbeMessage.text}
                </div>
              )}

              {counts && (
                <div className="flex items-center gap-x-3 gap-y-1 flex-wrap text-[11px] tabular-nums">
                  <span className="text-emerald-400 font-medium">
                    {t.agent.toolReady}: {counts.ready}
                  </span>
                  {counts.requiresApproval > 0 && (
                    <>
                      <span className="text-muted-foreground/40" aria-hidden="true">·</span>
                      <span className="text-sky-400">
                        {t.agent.toolRequiresApproval}: {counts.requiresApproval}
                      </span>
                    </>
                  )}
                  {counts.requiresWorkspace > 0 && (
                    <>
                      <span className="text-muted-foreground/40" aria-hidden="true">·</span>
                      <span className="text-amber-400">
                        {t.agent.toolRequiresWorkspace}: {counts.requiresWorkspace}
                      </span>
                    </>
                  )}
                  {counts.requiresConfiguration > 0 && (
                    <>
                      <span className="text-muted-foreground/40" aria-hidden="true">·</span>
                      <span className="text-amber-400">
                        {t.agent.toolRequiresConfig}: {counts.requiresConfiguration}
                      </span>
                    </>
                  )}
                  {(counts.providerUnsupported > 0 || counts.runtimeFailure > 0 || counts.uninstalled > 0) && (
                    <>
                      <span className="text-muted-foreground/40" aria-hidden="true">·</span>
                      <span className="text-rose-400">
                        {t.agent.toolRuntimeFailure}:{' '}
                        {counts.providerUnsupported + counts.runtimeFailure + counts.uninstalled}
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Independently Scrollable Tool List */}
          {toolHealth ? (
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar px-3.5 py-2 divide-y divide-border/50 text-[11px]">
              {toolHealth.tools.map((item) => {
                const badge = renderToolStatusLabel(item.status);
                return (
                  <div key={`${item.source}:${item.name}`} className="py-2 flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span dir="ltr" className="font-mono font-medium text-foreground">
                          {item.name}
                        </span>
                        <span className="text-[10px] font-mono text-muted-foreground">
                          · {item.source} · {item.riskTier}
                        </span>
                      </div>
                      <div className="text-[10px] text-muted-foreground mt-0.5 break-words">
                        {item.resolutionHint || item.reason}
                      </div>
                    </div>
                    <span className={`font-mono shrink-0 ${badge.color}`}>{badge.text}</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-6 text-center text-xs text-muted-foreground">
              {t.common.loading}
            </div>
          )}
        </div>
      )}
    </>
  );

  return (
    <div ref={dockContainerRef} dir={dir} className="relative">
      {typeof document !== 'undefined' ? createPortal(floatingPopovers, document.body) : floatingPopovers}

      {/* Docked Agent Bar above Composer */}
      <div className="mx-3.5 sm:mx-6 border border-b-0 border-border rounded-t-2xl bg-transparent backdrop-blur-md px-3 sm:px-4 py-2 space-y-2 overflow-hidden">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-x-2 gap-y-1 text-[11px] flex-wrap min-w-0">
            <button
              ref={healthBtnRef}
              type="button"
              onClick={() => {
                setShowWorkspacePopover(false);
                setShowHealthPopover((prev) => !prev);
              }}
              className={`inline-flex items-center gap-1 hover:underline cursor-pointer ${
                toolCapability === 'verified'
                  ? 'text-emerald-400'
                  : toolCapability === 'unsupported'
                  ? 'text-sky-400'
                  : 'text-amber-400'
              }`}
            >
              <span>
                {toolCapability === 'verified'
                  ? t.agent.toolsVerified
                  : toolCapability === 'unsupported'
                  ? t.agent.toolsUnsupported
                  : t.agent.toolsUnverified}
              </span>
              {toolHealth && (
                <span className="font-mono tabular-nums text-muted-foreground">
                  ({toolHealth.readyCount}/{toolHealth.totalTools})
                </span>
              )}
            </button>

            <span className="text-muted-foreground/40" aria-hidden="true">·</span>

            <span
              title={execStatus?.reason ? t.agent.localizeExecutionReason(execStatus.reason) : ''}
              className={`inline-flex items-center gap-1 ${
                execStatus?.executionAvailable && execStatus?.sandboxMode === 'bwrap' ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {execStatus?.executionAvailable && execStatus?.sandboxMode === 'bwrap' ? (
                <ShieldCheck size={12} />
              ) : (
                <AlertTriangle size={12} />
              )}
              <span>
                {execStatus?.executionAvailable
                  ? execStatus?.sandboxMode === 'bwrap'
                    ? t.agent.sandboxReady
                    : execStatus?.sandboxMode === 'isolated_worker'
                    ? t.agent.sandboxIsolatedWorker
                    : t.agent.sandboxSupervised
                  : t.agent.sandboxDisabled}
              </span>
            </span>

            {activeRunDiffCount > 0 && (
              <>
                <span className="text-muted-foreground/40" aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onOpenDiffModal}
                  className="inline-flex items-center gap-1 text-foreground hover:underline font-medium cursor-pointer"
                >
                  <FileDiff size={12} />
                  <span className="tabular-nums">{t.agent.changesBtn(activeRunDiffCount)}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Agent Workspace & Approval Controls */}
        <div className="pt-1.5 border-t border-border/60 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            {/* Multi-Workspace Selector + OS Browser + Quick Add */}
            <div className="flex items-center gap-1.5 min-w-0 w-full sm:w-auto sm:flex-1">
              <FolderGit2 size={13} className="text-muted-foreground shrink-0" />
              <span className="text-[11px] text-muted-foreground shrink-0">
                {t.agent.workspaceLabel}
              </span>

              <button
                ref={workspaceBtnRef}
                type="button"
                onClick={() => {
                  setShowHealthPopover(false);
                  setShowWorkspacePopover((prev) => !prev);
                }}
                className="flex-1 min-w-0 sm:max-w-[235px] bg-transparent border border-border hover:border-white/25 rounded-md px-2.5 py-1 text-xs font-mono text-foreground flex items-center justify-between gap-1.5 cursor-pointer"
              >
                <span dir="ltr" className="truncate">
                  {workspaceSummaryText}
                </span>
                <ChevronDown size={12} className="text-muted-foreground shrink-0" />
              </button>

              <button
                type="button"
                onClick={onOpenFsBrowser}
                title={t.agent.browseLinuxFsBtn}
                className="p-1.5 sm:p-1 rounded-md border border-border hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
              >
                <FolderOpen size={12} />
              </button>

              <button
                type="button"
                onClick={() => setShowAddWs((prev) => !prev)}
                title={t.agent.addWorkspaceBtn}
                className="p-1.5 sm:p-1 rounded-md border border-border hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
              >
                {showAddWs ? <X size={12} /> : <Plus size={12} />}
              </button>
            </div>

            {/* Approval Policy Segmented Toggle */}
            <div className="flex items-center justify-between sm:justify-end gap-1.5 w-full sm:w-auto shrink-0 flex-wrap">
              <div className="flex items-center gap-1.5 shrink-0">
                <Shield size={12} className="text-muted-foreground shrink-0" />
                <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                  {t.agent.approvalModeLabel}
                </span>
              </div>
              <div className="inline-flex items-center gap-0.5 p-0.5 bg-transparent border border-border rounded-md shrink-0">
                {(['strict', 'smart', 'autonomous'] as AgentApprovalMode[]).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => onApprovalModeChange(tier)}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      approvalMode === tier
                        ? 'bg-secondary text-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {tier === 'strict'
                      ? t.agent.approvalStrict
                      : tier === 'smart'
                      ? t.agent.approvalSmart
                      : t.agent.approvalAutonomous}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Quick Inline Add Workspace / File Form */}
          {showAddWs && (
            <form
              onSubmit={handleCreateWorkspace}
              className="p-2.5 rounded-lg border border-border bg-transparent flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
            >
              <input
                type="text"
                dir="ltr"
                value={wsPath}
                onChange={(e) => setWsPath(e.target.value)}
                placeholder={t.agent.workspacePathPlaceholder}
                className="flex-1 bg-transparent border border-border rounded-md px-2.5 py-1 text-xs font-mono text-foreground placeholder-muted-foreground focus:outline-none"
              />
              <input
                type="text"
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                placeholder={t.agent.workspaceNamePlaceholder}
                className="sm:w-36 bg-transparent border border-border rounded-md px-2.5 py-1 text-xs text-foreground placeholder-muted-foreground focus:outline-none"
              />
              <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer px-1">
                <input
                  type="checkbox"
                  checked={wsReadOnly}
                  onChange={(e) => setWsReadOnly(e.target.checked)}
                  className="rounded border-border"
                />
                <span>{t.agent.readOnlyLabel}</span>
              </label>
              <button
                type="submit"
                disabled={addingWs || !wsPath.trim()}
                className="inline-flex items-center justify-center gap-1 px-3 py-1 rounded-md bg-white text-black hover:bg-white/90 text-xs font-semibold disabled:opacity-40 cursor-pointer shrink-0"
              >
                <Check size={12} />
                <span>{t.common.add}</span>
              </button>
              {wsError && <span className="text-[11px] text-rose-400">{wsError}</span>}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
