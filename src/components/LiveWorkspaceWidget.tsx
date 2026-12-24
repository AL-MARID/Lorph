import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Box,
  ChevronDown,
  ChevronUp,
  GitBranch,
  Globe,
  Hand,
  Loader2,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  RefreshCw,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  LiveWorkspaceGraphState,
  LiveWorkspaceMode,
  LiveWorkspaceSitemapState,
  LiveWorkspaceState,
} from '../types';
import { getCodeGraph, getSitemapFlow } from '../services/agentApi';
import { useLanguage } from '../i18n/LanguageContext';

const ThreeViewportLazy = lazy(() =>
  import('./ThreeViewport').then((m) => ({ default: m.ThreeViewport }))
);

interface LiveWorkspaceWidgetProps {
  runId: string;
  workspaceRoot?: string;
  liveWorkspace: LiveWorkspaceState;
  browserAutonomousMode?: boolean;
  onTakeControl: () => Promise<any>;
  onReturnControl: () => Promise<any>;
  onToggleBrowserAutonomous?: (enabled: boolean) => Promise<any>;
  onBrowserAction?: (payload: {
    action: 'go_back' | 'go_forward' | 'reload' | 'tab_list' | 'tab_new' | 'tab_select' | 'tab_close' | 'screenshot' | 'goto';
    url?: string;
    tabIndex?: number;
  }) => Promise<any>;
  onPatchLocalState?: (patch: Partial<LiveWorkspaceState>) => void;
}

export const LiveWorkspaceWidget: React.FC<LiveWorkspaceWidgetProps> = ({
  runId,
  workspaceRoot,
  liveWorkspace,
  browserAutonomousMode,
  onTakeControl,
  onReturnControl,
  onToggleBrowserAutonomous,
  onBrowserAction,
  onPatchLocalState,
}) => {
  const { t, isRtl } = useLanguage();
  const [expanded, setExpanded] = useState(true);
  const [wideMode, setWideMode] = useState(false);
  const [selectedTab, setSelectedTab] = useState<LiveWorkspaceMode | null>(null);
  const [controlBusy, setControlBusy] = useState(false);
  const [navBusy, setNavBusy] = useState(false);
  const [showFallbackSnapshot, setShowFallbackSnapshot] = useState(false);
  const [iframeFailed, setIframeFailed] = useState(false);
  const [viewerProbeStatus, setViewerProbeStatus] = useState<'idle' | 'checking' | 'ok' | 'failed'>('idle');
  const [viewerProbeError, setViewerProbeError] = useState<string>('');
  const [probeRetryNonce, setProbeRetryNonce] = useState(0);
  const [graphFilter, setGraphFilter] = useState<'all' | 'extracted' | 'inferred'>('all');
  const [localGraph, setLocalGraph] = useState<LiveWorkspaceGraphState | null>(null);
  const [localSitemap, setLocalSitemap] = useState<LiveWorkspaceSitemapState | null>(null);
  const [refreshingGraph, setRefreshingGraph] = useState(false);
  const [refreshingSitemap, setRefreshingSitemap] = useState(false);

  const browser = liveWorkspace.browser;
  const three = liveWorkspace.three;
  const graph = localGraph || liveWorkspace.graph;
  const sitemap = localSitemap || liveWorkspace.sitemap;
  const isBrowserAuto = Boolean(browser?.browserAutonomousMode ?? browserAutonomousMode);
  const [autoBusy, setAutoBusy] = useState(false);

  // Actively probe the live viewer proxy URL so expired tokens / 401 / 403 / 502 never show a silent black rectangle
  useEffect(() => {
    const vp = browser?.viewerPath;
    if (!vp || !browser?.viewerReady) {
      setViewerProbeStatus('failed');
      setViewerProbeError(
        !browser?.viewerReady
          ? isRtl
            ? 'لوحة العرض الحي غير متاحة حالياً — تم التحويل إلى لقطة الشاشة التفاعلية.'
            : 'Live browser viewer is unavailable — showing latest captured snapshot.'
          : ''
      );
      return;
    }
    let cancelled = false;
    setViewerProbeStatus('checking');
    setViewerProbeError('');
    setIframeFailed(false);
    fetch(vp, { method: 'GET', credentials: 'include' })
      .then((res) => {
        if (cancelled) return;
        if (res.ok) {
          setViewerProbeStatus('ok');
          setIframeFailed(false);
        } else {
          setViewerProbeStatus('failed');
          setIframeFailed(true);
          const isExpiredSession = res.status === 401 || res.status === 403 || res.status === 404;
          setViewerProbeError(
            isExpiredSession
              ? isRtl
                ? `انتهت جلسة البث الحي لهذا التشغيل (HTTP ${res.status}) — تم التحويل تلقائياً إلى آخر لقطة محفوظة.`
                : `Live viewer session expired or closed (HTTP ${res.status}) — showing latest saved snapshot.`
              : isRtl
                ? `تعذّر تحميل العرض الحي (HTTP ${res.status}) — تم التحويل تلقائياً إلى لقطة الشاشة.`
                : `Live viewer unreachable (HTTP ${res.status}) — falling back to latest snapshot.`
          );
        }
      })
      .catch(() => {
        if (cancelled) return;
        setViewerProbeStatus('failed');
        setIframeFailed(true);
        setViewerProbeError(
          isRtl
            ? 'تعذّر الاتصال ببث المتصفح الحي — تم التحويل تلقائياً إلى لقطة الشاشة.'
            : 'Unable to reach live browser stream — falling back to latest snapshot.'
        );
      });
    return () => {
      cancelled = true;
    };
  }, [browser?.viewerPath, browser?.viewerReady, isRtl, probeRetryNonce]);

  // Keep fullscreen maximize smooth: Escape exits and body scroll locks without unmounting the iframe
  useEffect(() => {
    if (!wideMode) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setWideMode(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [wideMode]);

  const activeTab: LiveWorkspaceMode =
    selectedTab ||
    liveWorkspace.activeTab ||
    (browser ? 'browser' : three ? 'threejs' : graph ? 'graph' : 'sitemap');

  const availableTabs = useMemo(() => {
    const tabs: Array<{ id: LiveWorkspaceMode; label: string; icon: React.ReactNode }> = [];
    if (browser) {
      tabs.push({ id: 'browser', label: t.agent.liveTabBrowser, icon: <Globe size={12} /> });
    }
    if (three) {
      tabs.push({ id: 'threejs', label: t.agent.liveTabThree, icon: <Box size={12} /> });
    }
    if (graph) {
      tabs.push({ id: 'graph', label: t.agent.liveTabGraph, icon: <GitBranch size={12} /> });
    }
    if (sitemap) {
      tabs.push({ id: 'sitemap', label: t.agent.liveTabSitemap, icon: <MapIcon size={12} /> });
    }
    return tabs;
  }, [browser, three, graph, sitemap, t]);

  const handleTakeoverToggle = async () => {
    setControlBusy(true);
    try {
      if (browser?.humanControlActive) {
        await onReturnControl();
      } else {
        await onTakeControl();
      }
    } finally {
      setControlBusy(false);
    }
  };

  const handleBrowserAction = async (payload: {
    action: 'go_back' | 'go_forward' | 'reload' | 'tab_list' | 'tab_new' | 'tab_select' | 'tab_close' | 'screenshot' | 'goto';
    url?: string;
    tabIndex?: number;
  }) => {
    if (!onBrowserAction) return;
    setNavBusy(true);
    try {
      await onBrowserAction(payload);
    } finally {
      setNavBusy(false);
    }
  };

  const handleToggleAuto = async () => {
    if (!onToggleBrowserAutonomous) return;
    setAutoBusy(true);
    try {
      await onToggleBrowserAutonomous(!isBrowserAuto);
    } finally {
      setAutoBusy(false);
    }
  };

  const handleInspectBlastRadius = async (targetPath: string) => {
    setRefreshingGraph(true);
    try {
      const res = await getCodeGraph(workspaceRoot, targetPath);
      setLocalGraph(res.graph);
      onPatchLocalState?.({ graph: res.graph, activeTab: 'graph' });
    } finally {
      setRefreshingGraph(false);
    }
  };

  const handleRefreshSitemap = async () => {
    setRefreshingSitemap(true);
    try {
      const res = await getSitemapFlow(workspaceRoot, true);
      setLocalSitemap(res.sitemap);
      onPatchLocalState?.({ sitemap: res.sitemap, activeTab: 'sitemap' });
    } finally {
      setRefreshingSitemap(false);
    }
  };

  const filteredGraphNodes = useMemo(() => {
    if (!graph) return [];
    if (graphFilter === 'all') return graph.nodes;
    return graph.nodes.filter((n) => n.provenance === graphFilter);
  }, [graph, graphFilter]);

  const statusIcon =
    activeTab === 'browser' ? (
      <Globe size={13} className="text-sky-400 shrink-0" />
    ) : activeTab === 'threejs' ? (
      <Box size={13} className="text-emerald-400 shrink-0" />
    ) : activeTab === 'graph' ? (
      <GitBranch size={13} className="text-amber-400 shrink-0" />
    ) : (
      <MapIcon size={13} className="text-violet-400 shrink-0" />
    );

  return (
    <>
      {wideMode && expanded && (
        <div
          aria-hidden="true"
          onClick={() => setWideMode(false)}
          className="fixed inset-0 z-[85] bg-black/80 backdrop-blur-sm"
        />
      )}
      <div
        data-run-id={runId}
        className={
          wideMode && expanded
            ? 'fixed inset-2 sm:inset-4 z-[90] border border-border rounded-xl bg-[#141414] overflow-hidden shadow-2xl flex flex-col'
            : 'border border-border/80 rounded-xl bg-[#141414] overflow-hidden transition-all'
        }
      >
      {/* Compact Header Strip (always visible whether collapsed or expanded) */}
      <div className="px-3.5 py-2 flex items-center justify-between gap-2 border-b border-border/60 bg-[#141414] shrink-0">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 min-w-0 flex-1 text-start cursor-pointer"
        >
          {statusIcon}
          {browser?.humanControlActive ? (
            <span className="text-[11px] font-medium px-2 py-0.5 border border-amber-500/40 bg-amber-500/10 text-amber-300 shrink-0 rounded">
              {t.agent.humanControlActiveBadge}
            </span>
          ) : (
            <span className="text-xs font-medium text-foreground truncate">
              {t.agent.localizeBrowserActivity(liveWorkspace.activity) || t.agent.liveWorkspaceTitle}
            </span>
          )}
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {expanded && (
            <button
              type="button"
              data-testid="live-workspace-maximize-btn"
              onClick={() => setWideMode((w) => !w)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                wideMode
                  ? 'border-sky-500/50 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'
                  : 'border-border/70 text-foreground/90 hover:bg-white/[0.06]'
              }`}
              title={wideMode ? t.agent.liveRestoreBtn : t.agent.liveMaximizeBtn}
            >
              {wideMode ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
              <span>{wideMode ? t.agent.liveRestoreBtn : t.agent.liveMaximizeBtn}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (expanded) setWideMode(false);
              setExpanded((v) => !v);
            }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-border/60 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
          >
            {expanded ? (
              <>
                <ChevronUp size={12} />
                <span>{t.agent.liveCollapseBtn}</span>
              </>
            ) : (
              <>
                <ChevronDown size={12} />
                <span>{t.agent.liveExpandBtn}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Expanded Live Interactive Viewport */}
      {expanded && (
        <div className={`flex flex-col ${wideMode ? 'flex-1 min-h-0' : ''}`}>
          {availableTabs.length > 1 && (
            <div className="px-3 py-1.5 border-b border-border/50 bg-[#101010] flex items-center gap-1.5 flex-wrap">
              {availableTabs.map((tab) => {
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-foreground/30 bg-white/10 text-foreground font-medium'
                        : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-white/[0.04]'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Tab 1: Official Playwright Live Browser + Multi-Tab + Human Takeover Lock */}
          {activeTab === 'browser' && browser && (
            <div className={`flex flex-col ${wideMode ? 'flex-1 min-h-0' : ''}`}>
              {/* Multi-tab strip when tabs exist */}
              {Array.isArray(browser.tabs) && browser.tabs.length > 0 && (
                <div className="px-2 py-1 border-b border-border/50 bg-[#0e0e10] flex items-center gap-1 overflow-x-auto custom-scrollbar">
                  {browser.tabs.map((tab) => (
                    <div
                      key={`tab-${tab.index}-${tab.url}`}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] shrink-0 max-w-[190px] ${
                        tab.active
                          ? 'border-sky-500/40 bg-sky-500/10 text-foreground'
                          : 'border-border/50 text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={navBusy || !onBrowserAction}
                        onClick={() => void handleBrowserAction({ action: 'tab_select', tabIndex: tab.index })}
                        className="truncate cursor-pointer"
                        title={tab.url}
                      >
                        {tab.title || `Tab ${tab.index + 1}`}
                      </button>
                      {browser.tabs && browser.tabs.length > 1 && onBrowserAction && (
                        <button
                          type="button"
                          disabled={navBusy}
                          onClick={() => void handleBrowserAction({ action: 'tab_close', tabIndex: tab.index })}
                          className="p-0.5 hover:text-rose-400 cursor-pointer shrink-0"
                          title={isRtl ? 'إغلاق التبويب' : 'Close tab'}
                        >
                          <X size={10} />
                        </button>
                      )}
                    </div>
                  ))}
                  {onBrowserAction && (
                    <button
                      type="button"
                      disabled={navBusy}
                      onClick={() => void handleBrowserAction({ action: 'tab_new' })}
                      className="p-1 rounded-md border border-border/50 text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
                      title={isRtl ? 'تبويب جديد' : 'New tab'}
                    >
                      <Plus size={11} />
                    </button>
                  )}
                </div>
              )}

              <div className="px-3 py-2 border-b border-border/50 bg-[#121212] flex items-center justify-between gap-2 flex-wrap">
                <div className="min-w-0 flex-1 flex items-center gap-1.5 text-xs">
                  {onBrowserAction && (
                    <div className="inline-flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={navBusy}
                        onClick={() => void handleBrowserAction({ action: 'go_back' })}
                        className="p-1 rounded border border-border/60 text-muted-foreground hover:text-foreground cursor-pointer"
                        title={isRtl ? 'رجوع' : 'Back'}
                      >
                        <ArrowLeft size={11} />
                      </button>
                      <button
                        type="button"
                        disabled={navBusy}
                        onClick={() => void handleBrowserAction({ action: 'go_forward' })}
                        className="p-1 rounded border border-border/60 text-muted-foreground hover:text-foreground cursor-pointer"
                        title={isRtl ? 'تقدّم' : 'Forward'}
                      >
                        <ArrowRight size={11} />
                      </button>
                      <button
                        type="button"
                        disabled={navBusy}
                        onClick={() => void handleBrowserAction({ action: 'reload' })}
                        className="p-1 rounded border border-border/60 text-muted-foreground hover:text-foreground cursor-pointer"
                        title={isRtl ? 'إعادة تحميل' : 'Reload'}
                      >
                        <RotateCw size={11} className={navBusy ? 'animate-spin' : ''} />
                      </button>
                    </div>
                  )}
                  {browser.currentUrl && (
                    <code dir="ltr" className="text-[11px] font-mono text-sky-300 truncate max-w-[300px]">
                      {browser.currentUrl}
                    </code>
                  )}
                  {browser.pageTitle && (
                    <span className="text-[11px] text-muted-foreground truncate">
                      · {browser.pageTitle}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  {onToggleBrowserAutonomous && (
                    <button
                      type="button"
                      disabled={autoBusy}
                      role="switch"
                      aria-checked={isBrowserAuto}
                      data-testid="live-browser-autonomous-toggle"
                      onClick={() => void handleToggleAuto()}
                      title={
                        isRtl
                          ? 'الوضع التلقائي للمتصفح فقط (مُعطّل افتراضياً): يتحكم في التنقل والنماذج داخل المتصفح الحي فقط دون موافقات متكررة.'
                          : 'Browser-only autonomous mode (OFF by default): controls routine browsing/forms inside the live browser only.'
                      }
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                        isBrowserAuto
                          ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                          : 'border-border/70 text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <Globe size={11} />
                      <span>
                        {isRtl
                          ? `متصفح تلقائي: ${isBrowserAuto ? t.agent.toggleOn : t.agent.toggleOff}`
                          : `Browser Auto: ${isBrowserAuto ? t.agent.toggleOn : t.agent.toggleOff}`}
                      </span>
                    </button>
                  )}
                  {(browser.lastSnapshotText || browser.lastScreenshotBase64) && (
                    <button
                      type="button"
                      onClick={() => {
                        setIframeFailed(false);
                        setShowFallbackSnapshot((s) => !s);
                      }}
                      className="px-2 py-1 rounded-md border border-border/70 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {showFallbackSnapshot
                        ? isRtl
                          ? 'عرض حي'
                          : 'Live View'
                        : isRtl
                        ? 'لقطة شاشة'
                        : 'Snapshot'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={controlBusy}
                    onClick={() => void handleTakeoverToggle()}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                      browser.humanControlActive
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                        : 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                    }`}
                  >
                    {controlBusy ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : browser.humanControlActive ? (
                      <Play size={12} />
                    ) : (
                      <Hand size={12} />
                    )}
                    <span>
                      {browser.humanControlActive ? t.agent.returnControlBtn : t.agent.takeControlBtn}
                    </span>
                  </button>
                </div>
              </div>

              {browser.challengeDetected && (
                <div
                  data-testid="browser-challenge-banner"
                  className="px-3 py-2 bg-rose-500/10 border-b border-rose-500/35 text-[11px] text-rose-200 flex items-center gap-2 shrink-0"
                >
                  <ShieldAlert size={14} className="text-rose-400 shrink-0" />
                  <span className="leading-relaxed">
                    {isRtl
                      ? 'تم اكتشاف تحقّق أمني / CAPTCHA. أوقف الوكيل التنفيذ التلقائي — اضغط "تكبير العرض" ثم فعّل الوضع التفاعلي (أيقونة القفل/فك القفل في شريط المتصفح العلوي) لإكمال التحقق يدوياً، وبعدها اضغط "إعادة التحكم للوكيل".'
                      : `${browser.challengeDetected.message} If the preview is read-only, click the lock/interactive toggle icon in the browser toolbar to click and type.`}
                  </span>
                </div>
              )}

              {browser.humanControlActive && !browser.challengeDetected && (
                <div className="px-3 py-1.5 bg-amber-500/10 border-b border-amber-500/30 text-[11px] text-amber-200 flex items-center justify-between gap-2 shrink-0">
                  <span>
                    {isRtl
                      ? 'التحكم اليدوي نشط — تم إيقاف الوكيل مؤقتاً. للتفاعل المباشر بالماوس ولوحة المفاتيح، اضغط أيقونة القفل/الوضع التفاعلي في شريط المتصفح أدناه (أو كبّر العرض لرؤية أوضح).'
                      : 'Human control active — agent paused. Click the lock/interactive mode icon in the viewer toolbar to enable mouse & keyboard input.'}
                  </span>
                </div>
              )}

              {viewerProbeError && !showFallbackSnapshot && (
                <div className="px-3 py-1.5 bg-amber-500/10 border-b border-amber-500/25 text-[11px] text-amber-200/90 flex items-center justify-between gap-2 flex-wrap shrink-0">
                  <span>{viewerProbeError}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setShowFallbackSnapshot(false);
                        setProbeRetryNonce((n) => n + 1);
                      }}
                      className="text-amber-200 underline hover:text-foreground cursor-pointer"
                    >
                      {t.agent.liveRetryStreamBtn}
                    </button>
                    {browser.viewerPath && (
                      <a
                        href={browser.viewerPath}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sky-300 underline shrink-0"
                      >
                        {t.agent.liveOpenNewTabBtn}
                      </a>
                    )}
                  </div>
                </div>
              )}

              <div className={wideMode ? 'flex-1 min-h-0' : 'h-[400px]'}>
                {showFallbackSnapshot || iframeFailed || viewerProbeStatus === 'failed' ? (
                  <div className="h-full overflow-auto p-3 space-y-3 bg-[#0c0c0e]">
                    {browser.lastScreenshotBase64 && (
                      <img
                        src={browser.lastScreenshotBase64}
                        alt={browser.pageTitle || 'Browser Screenshot'}
                        className="max-w-full rounded-lg border border-border/60"
                      />
                    )}
                    {browser.lastSnapshotText && (
                      <pre dir="ltr" className="text-[11px] font-mono text-muted-foreground whitespace-pre-wrap">
                        {browser.lastSnapshotText}
                      </pre>
                    )}
                    {!browser.lastScreenshotBase64 && !browser.lastSnapshotText && (
                      <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                        {viewerProbeError || browser.error || browser.activity}
                      </div>
                    )}
                  </div>
                ) : viewerProbeStatus === 'checking' ? (
                  <div className="h-full flex items-center justify-center gap-2 text-xs text-muted-foreground bg-[#0b0c0e]">
                    <Loader2 size={14} className="animate-spin" />
                    <span>{isRtl ? 'جاري التحقق من بث المتصفح الحي...' : 'Connecting live browser stream...'}</span>
                  </div>
                ) : browser.viewerPath && browser.viewerReady ? (
                  <iframe
                    src={browser.viewerPath}
                    title="Playwright Live Dashboard"
                    className="w-full h-full border-0 bg-[#0b0c0e]"
                    onError={() => setIframeFailed(true)}
                  />
                ) : browser.lastScreenshotBase64 ? (
                  <div className="h-full overflow-auto p-3 bg-[#0b0c0e] flex items-center justify-center">
                    <img
                      src={browser.lastScreenshotBase64}
                      alt={browser.pageTitle || 'Playwright Page'}
                      className="max-h-full max-w-full rounded-lg border border-border/60"
                    />
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                    {browser.error || browser.activity}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 2: Lazy-Loaded Interactive Three.js WebGL Viewport */}
          {activeTab === 'threejs' && three && (
            <div className={wideMode ? 'flex-1 min-h-0 flex flex-col overflow-hidden' : 'min-h-[460px] flex flex-col'}>
              <Suspense
                fallback={
                  <div className="h-[360px] flex items-center justify-center gap-2 text-xs text-muted-foreground">
                    <Loader2 size={14} className="animate-spin" />
                    <span>{t.agent.loadingThreeViewport}</span>
                  </div>
                }
              >
                <ThreeViewportLazy scene={three} />
              </Suspense>
            </div>
          )}

          {/* Tab 3: Code Graph & Blast-Radius Explorer */}
          {activeTab === 'graph' && graph && (
            <div className="p-3 space-y-3 bg-[#0d0e11] max-h-[480px] overflow-auto custom-scrollbar">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="space-y-0.5">
                  <div className="text-xs font-medium text-foreground flex items-center gap-2">
                    <span>{graph.engine}</span>
                    <span className="text-[11px] font-mono text-muted-foreground">
                      ({graph.totalFilesScanned} files · {graph.nodes.length} nodes · {graph.edges.length} edges)
                    </span>
                  </div>
                  <div className="text-[11px] text-amber-300/90">{graph.engineReason}</div>
                </div>

                <div className="flex items-center gap-1 border border-border/70 rounded-md p-0.5">
                  {(['all', 'extracted', 'inferred'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setGraphFilter(f)}
                      className={`px-2 py-0.5 text-[11px] rounded cursor-pointer ${
                        graphFilter === f
                          ? 'bg-white/10 text-foreground font-medium'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {f === 'all'
                        ? t.agent.graphFilterAll
                        : f === 'extracted'
                        ? t.agent.graphExtractedLabel
                        : t.agent.graphInferredLabel}
                    </button>
                  ))}
                </div>
              </div>

              {graph.blastRadius && (
                <div className="p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 space-y-1.5 text-xs">
                  <div className="font-medium text-amber-300 flex items-center justify-between gap-2">
                    <span>
                      {t.agent.graphBlastRadiusLabel}:{' '}
                      <code dir="ltr" className="font-mono">{graph.blastRadius.target}</code>
                    </span>
                    {refreshingGraph && <Loader2 size={12} className="animate-spin" />}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                    <div>
                      <div className="text-muted-foreground mb-1">{t.agent.graphDirectLabel} ({graph.blastRadius.directDependents.length})</div>
                      <div dir="ltr" className="font-mono text-foreground/90 space-y-0.5 max-h-24 overflow-auto">
                        {graph.blastRadius.directDependents.map((d) => (
                          <div key={d} className="truncate">{d}</div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted-foreground mb-1">{t.agent.graphTransitiveLabel} ({graph.blastRadius.transitiveDependents.length})</div>
                      <div dir="ltr" className="font-mono text-foreground/90 space-y-0.5 max-h-24 overflow-auto">
                        {graph.blastRadius.transitiveDependents.slice(0, 20).map((d) => (
                          <div key={d} className="truncate">{d}</div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted-foreground mb-1">{t.agent.graphImpactedRoutesLabel} ({graph.blastRadius.impactedRoutes.length})</div>
                      <div dir="ltr" className="font-mono text-sky-300 space-y-0.5 max-h-24 overflow-auto">
                        {graph.blastRadius.impactedRoutes.map((r) => (
                          <div key={r} className="truncate">{r}</div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div className="border border-border/60 rounded-lg p-2 space-y-1 max-h-64 overflow-auto">
                  {filteredGraphNodes
                    .filter((n) => n.kind === 'file')
                    .slice(0, 40)
                    .map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => void handleInspectBlastRadius(n.path)}
                        className="w-full px-2 py-1 rounded hover:bg-white/[0.04] flex items-center justify-between gap-2 text-start cursor-pointer"
                      >
                        <code dir="ltr" className="text-[11px] font-mono text-foreground truncate">
                          {n.path}
                        </code>
                        <span className="text-[10px] font-mono text-emerald-400 shrink-0">
                          {n.provenance} ({Math.round(n.confidence * 100)}%)
                        </span>
                      </button>
                    ))}
                </div>

                <div className="border border-border/60 rounded-lg p-2 space-y-1 max-h-64 overflow-auto">
                  {graph.edges.slice(0, 40).map((e, idx) => (
                    <div
                      key={`${e.from}-${e.to}-${idx}`}
                      dir="ltr"
                      className="text-[11px] font-mono flex items-center justify-between gap-2 px-1.5 py-0.5 border-b border-border/30 last:border-0"
                    >
                      <span className="truncate text-foreground/85">
                        {e.from.replace(/^file:/, '')} → {e.to.replace(/^(file:|sym:|route:)/, '')}
                      </span>
                      <span
                        className={`shrink-0 text-[10px] ${
                          e.provenance === 'extracted' ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        {e.relation} · {e.provenance}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Tab 4: Standalone Sitemap & User Flow Map */}
          {activeTab === 'sitemap' && sitemap && (
            <div className="p-3 space-y-3 bg-[#0d0e11] max-h-[480px] overflow-auto custom-scrollbar">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="space-y-0.5">
                  <div className="text-xs font-medium text-foreground">
                    {sitemap.engine} ({sitemap.nodes.length} nodes · {sitemap.flows.length} transitions)
                  </div>
                  <div className="text-[11px] text-emerald-400 inline-flex items-center gap-1.5">
                    <ShieldCheck size={12} />
                    <span>{t.agent.sitemapExcludedSecretsLabel(sitemap.excludedSensitiveCount)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={refreshingSitemap}
                  onClick={() => void handleRefreshSitemap()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-border/70 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <RefreshCw size={12} className={refreshingSitemap ? 'animate-spin' : ''} />
                  <span>{t.agent.sitemapRefreshBtn}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div className="border border-border/60 rounded-lg p-2 space-y-1 max-h-64 overflow-auto">
                  {sitemap.nodes.slice(0, 50).map((node) => (
                    <div
                      key={node.id}
                      className="px-2 py-1 border-b border-border/30 last:border-0 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-foreground truncate">{node.label}</div>
                        <div dir="ltr" className="font-mono text-[10px] text-muted-foreground truncate">
                          {node.path} · {node.sourceFile}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-sky-300 shrink-0">{node.kind}</span>
                    </div>
                  ))}
                </div>

                <div className="border border-border/60 rounded-lg p-2 space-y-1 max-h-64 overflow-auto">
                  {sitemap.flows.slice(0, 50).map((edge, idx) => (
                    <div
                      key={`${edge.from}-${edge.to}-${idx}`}
                      dir="ltr"
                      className="text-[11px] font-mono px-2 py-1 border-b border-border/30 last:border-0 flex items-center justify-between gap-2"
                    >
                      <span className="truncate text-foreground/90">
                        {edge.from.replace(/^(view:|modal:|api:)/, '')} → {edge.to.replace(/^(view:|modal:|api:)/, '')}
                      </span>
                      <span className="text-[10px] text-violet-300 shrink-0">{edge.trigger}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      </div>
    </>
  );
};
