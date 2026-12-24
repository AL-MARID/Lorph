import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Search, Globe, CheckCircle2, Loader2, ChevronDown, ChevronUp, Lightbulb, Telescope, ArrowDown, Play, X as XIcon, ExternalLink } from 'lucide-react';
import { ResearchStep, SearchResult, ProgressLedgerEntry, ResearchFunnelStats } from '../types';
import { ProgressLedgerBlock } from './ProgressLedgerBlock';
import { ThinkingBlock } from './ThinkingBlock';
import { useLanguage } from '../i18n/LanguageContext';
import { computeTimelineAutoFollowTop, shouldPauseAutoFollowOnScroll } from '../lib/researchScroll';
import {
  formatStepsCount,
  formatSourcesCount,
  formatQueriesCount,
  formatPagesCount,
  formatDurationLocalized,
  localizeResearchStepTitle,
} from '../i18n/translations';

export function ShiningText({ text }: { text: string }) {
  return (
    <motion.h1
      className="bg-[linear-gradient(110deg,#404040,35%,#fff,50%,#404040,75%,#404040)] bg-[length:200%_100%] bg-clip-text text-sm font-medium text-transparent inline-block animate-shining-wave"
      initial={{ backgroundPosition: "200% 0" }}
      animate={{ backgroundPosition: ["200% 0", "-200% 0"] }}
      transition={{
        repeat: Infinity,
        duration: 2,
        ease: "linear",
      }}
      style={{
        WebkitBackgroundClip: "text",
        WebkitTextFillColor: "transparent"
      }}
    >
      {text}
    </motion.h1>
  );
}

const formatDuration = (totalSeconds: number): string => {
  if (totalSeconds < 60) {
    return `${totalSeconds.toFixed(1)}s`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = (totalSeconds % 60).toFixed(1);
  return `${minutes}m ${seconds}s`;
};

interface ResearchTimelineProps {
  steps: ResearchStep[];
  sources: SearchResult[];
  isSearching: boolean;
  duration?: string;
  startedAt?: number;
  funnel?: ResearchFunnelStats;
  progressLedger?: ProgressLedgerEntry[];
  thinking?: string;
  isThinking?: boolean;
  thinkingDuration?: string;
  onAutoFollowTick?: () => void;
}

export const ResearchTimeline: React.FC<ResearchTimelineProps> = ({
  steps,
  sources,
  isSearching,
  duration,
  startedAt,
  funnel,
  progressLedger,
  thinking,
  isThinking,
  thinkingDuration,
  onAutoFollowTick,
}) => {
  const { lang, dir, t } = useLanguage();
  const [isExpanded, setIsExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState<'process' | 'sources'>('process');
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({});
  const [activeVideo, setActiveVideo] = useState<{ src: string; title: string } | null>(null);
  const [visibleSourcesCount, setVisibleSourcesCount] = useState(24);
  const [liveElapsed, setLiveElapsed] = useState<string>('');
  const [frozenDuration, setFrozenDuration] = useState<string | null>(duration || null);
  const [isAutoFollowPaused, setIsAutoFollowPaused] = useState(false);

  const startTimeRef = useRef<number | null>(null);
  const activeStepRef = useRef<HTMLDivElement>(null);
  const timelineScrollRef = useRef<HTMLDivElement>(null);
  const timelineContentRef = useRef<HTMLDivElement>(null);
  const activeReadingListRef = useRef<HTMLDivElement>(null);

  const userScrolledUpRef = useRef<boolean>(false);
  const readingUserPausedRef = useRef<boolean>(false);
  const [isReadingPaused, setIsReadingPaused] = useState(false);
  const isSearchingRef = useRef<boolean>(isSearching);
  isSearchingRef.current = isSearching;
  const timelineWriteLockUntilRef = useRef<number>(0);
  const readingWriteLockUntilRef = useRef<number>(0);
  const lastTimelineScrollHeightRef = useRef<number>(0);
  const lastReadingScrollHeightRef = useRef<number>(0);
  const isTouchingTimelineRef = useRef<boolean>(false);
  const isTouchingReadingRef = useRef<boolean>(false);
  const isMultiTouchRef = useRef<boolean>(false);
  const timelineTouchReleaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const readingTouchReleaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timelineTargetTopRef = useRef<number | null>(null);
  const timelineLerpRafRef = useRef<number | null>(null);
  const readingLerpRafRef = useRef<number | null>(null);
  const timelineLastTsRef = useRef<number>(0);
  const readingLastTsRef = useRef<number>(0);
  const lastTimelineScrollTopRef = useRef<number>(0);
  const lastReadingScrollTopRef = useRef<number>(0);
  const touchStartYRef = useRef<number | null>(null);
  const readingTouchStartYRef = useRef<number | null>(null);
  const lastAutoFollowTickMsRef = useRef<number>(0);
  const lastActiveStepIdRef = useRef<string | null>(null);

  // Live Research Timer with smart formatting (preserved across session/tab switches via startedAt)
  useEffect(() => {
    if (isSearching) {
      if (!startTimeRef.current) {
        startTimeRef.current = startedAt && startedAt > 0 ? startedAt : Date.now();
      }
      const interval = setInterval(() => {
        if (startTimeRef.current) {
          const totalSec = Math.max(0.1, (Date.now() - startTimeRef.current) / 1000);
          setLiveElapsed(formatDuration(totalSec));
        }
      }, 100);
      return () => clearInterval(interval);
    } else {
      if (startTimeRef.current && !frozenDuration) {
        const totalSec = Math.max(0.1, (Date.now() - startTimeRef.current) / 1000);
        setFrozenDuration(formatDuration(totalSec));
      }
      setIsAutoFollowPaused(false);
      setIsReadingPaused(false);
    }
  }, [isSearching, frozenDuration, startedAt]);

  const activeStep = steps.find(s => s.status === 'active');
  const doneStep = steps.find(s => s.type === 'done');
  const isActiveStepExpanded = Boolean(activeStep && expandedSteps[activeStep.id]);

  const notifyParentFollow = useCallback(() => {
    const now = performance.now();
    if (now - lastAutoFollowTickMsRef.current >= 120) {
      lastAutoFollowTickMsRef.current = now;
      onAutoFollowTick?.();
    }
  }, [onAutoFollowTick]);

  const runReadingLerp = useCallback((now: number) => {
    readingLerpRafRef.current = null;
    const readingEl = activeReadingListRef.current;
    if (!readingEl || readingUserPausedRef.current || isTouchingReadingRef.current || isMultiTouchRef.current) {
      readingLastTsRef.current = 0;
      return;
    }
    const readingMax = Math.max(0, readingEl.scrollHeight - readingEl.clientHeight);
    if (readingMax <= 2) {
      readingLastTsRef.current = 0;
      return;
    }
    const diff = readingMax - readingEl.scrollTop;
    if (Math.abs(diff) <= 0.6) {
      if (Math.abs(diff) > 0.15) {
        readingWriteLockUntilRef.current = performance.now() + 180;
        lastReadingScrollHeightRef.current = readingEl.scrollHeight;
        readingEl.scrollTop = readingMax;
        lastReadingScrollTopRef.current = readingEl.scrollTop;
      }
      readingLastTsRef.current = 0;
      return;
    }
    const dt = readingLastTsRef.current ? Math.min(0.05, Math.max(0.004, (now - readingLastTsRef.current) / 1000)) : 0.016;
    readingLastTsRef.current = now;
    const alpha = 1 - Math.exp(-8.5 * dt);
    const step = Math.abs(diff) * alpha;
    readingWriteLockUntilRef.current = performance.now() + 180;
    lastReadingScrollHeightRef.current = readingEl.scrollHeight;
    readingEl.scrollTop += Math.sign(diff) * Math.max(Math.min(Math.abs(diff), 0.75), step);
    lastReadingScrollTopRef.current = readingEl.scrollTop;
    readingLerpRafRef.current = requestAnimationFrame(runReadingLerp);
  }, []);

  const runTimelineLerp = useCallback((now: number) => {
    timelineLerpRafRef.current = null;
    const container = timelineScrollRef.current;
    const targetTop = timelineTargetTopRef.current;
    if (!container || targetTop === null || userScrolledUpRef.current || isTouchingTimelineRef.current || isMultiTouchRef.current) {
      timelineLastTsRef.current = 0;
      return;
    }
    const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
    if (maxScroll <= 2) {
      timelineLastTsRef.current = 0;
      return;
    }
    const clampedTarget = Math.min(Math.max(0, targetTop), maxScroll);
    const diff = clampedTarget - container.scrollTop;
    if (Math.abs(diff) <= 0.6) {
      if (Math.abs(diff) > 0.15) {
        timelineWriteLockUntilRef.current = performance.now() + 180;
        lastTimelineScrollHeightRef.current = container.scrollHeight;
        container.scrollTop = clampedTarget;
        lastTimelineScrollTopRef.current = container.scrollTop;
      }
      timelineLastTsRef.current = 0;
      return;
    }
    const dt = timelineLastTsRef.current ? Math.min(0.05, Math.max(0.004, (now - timelineLastTsRef.current) / 1000)) : 0.016;
    timelineLastTsRef.current = now;
    const alpha = 1 - Math.exp(-8.5 * dt);
    const step = Math.abs(diff) * alpha;
    timelineWriteLockUntilRef.current = performance.now() + 180;
    lastTimelineScrollHeightRef.current = container.scrollHeight;
    container.scrollTop += Math.sign(diff) * Math.max(Math.min(Math.abs(diff), 0.75), step);
    lastTimelineScrollTopRef.current = container.scrollTop;
    timelineLerpRafRef.current = requestAnimationFrame(runTimelineLerp);
  }, []);

  const scrollToActiveTarget = useCallback((force = false) => {
    if (force || !userScrolledUpRef.current) {
      notifyParentFollow();
    }
    const container = timelineScrollRef.current;
    const el = activeStepRef.current;
    if (!container || !el) return;
    if (!force && (userScrolledUpRef.current || isTouchingTimelineRef.current || isMultiTouchRef.current)) return;

    const targetTop = computeTimelineAutoFollowTop({
      containerRect: container.getBoundingClientRect(),
      targetRect: el.getBoundingClientRect(),
      currentScrollTop: container.scrollTop,
      clientHeight: container.clientHeight,
      scrollHeight: container.scrollHeight,
      padding: 18,
    });

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    timelineTargetTopRef.current = targetTop;
    if (Math.abs(container.scrollTop - targetTop) > 1.5) {
      if (reducedMotion) {
        if (timelineLerpRafRef.current !== null) {
          cancelAnimationFrame(timelineLerpRafRef.current);
          timelineLerpRafRef.current = null;
        }
        timelineLastTsRef.current = 0;
        timelineWriteLockUntilRef.current = performance.now() + 180;
        lastTimelineScrollHeightRef.current = container.scrollHeight;
        container.scrollTop = targetTop;
        lastTimelineScrollTopRef.current = container.scrollTop;
      } else if (timelineLerpRafRef.current === null) {
        timelineLastTsRef.current = 0;
        timelineLerpRafRef.current = requestAnimationFrame(runTimelineLerp);
      }
    }

    // Also smoothly auto-follow inside nested active reading list unless user manually paused or is touching it
    const readingEl = activeReadingListRef.current;
    if (readingEl && (force || (!readingUserPausedRef.current && !isTouchingReadingRef.current && !isMultiTouchRef.current))) {
      const readingMax = Math.max(0, readingEl.scrollHeight - readingEl.clientHeight);
      if (readingMax > 2 && Math.abs(readingEl.scrollTop - readingMax) > 1.5) {
        if (reducedMotion) {
          if (readingLerpRafRef.current !== null) {
            cancelAnimationFrame(readingLerpRafRef.current);
            readingLerpRafRef.current = null;
          }
          readingLastTsRef.current = 0;
          readingWriteLockUntilRef.current = performance.now() + 180;
          lastReadingScrollHeightRef.current = readingEl.scrollHeight;
          readingEl.scrollTop = readingMax;
          lastReadingScrollTopRef.current = readingEl.scrollTop;
        } else if (readingLerpRafRef.current === null) {
          readingLastTsRef.current = 0;
          readingLerpRafRef.current = requestAnimationFrame(runReadingLerp);
        }
      }
    }
  }, [notifyParentFollow, runReadingLerp, runTimelineLerp]);

  // Auto-expand NEW active step and keep live focus on it
  useEffect(() => {
    if (!isSearching && doneStep) {
      if (lastActiveStepIdRef.current !== doneStep.id) {
        lastActiveStepIdRef.current = doneStep.id;
        readingUserPausedRef.current = false;
        setIsReadingPaused(false);
        setExpandedSteps({
          [doneStep.id]: true
        });
        const timer = setTimeout(() => scrollToActiveTarget(false), 80);
        return () => clearTimeout(timer);
      }
      return;
    }

    if (!isSearching) return;

    if (activeStep && activeStep.id !== lastActiveStepIdRef.current) {
      const prevActiveId = lastActiveStepIdRef.current;
      lastActiveStepIdRef.current = activeStep.id;
      readingUserPausedRef.current = false;
      setIsReadingPaused(false);

      setExpandedSteps(prev => {
        const next = { ...prev };
        if (prevActiveId && prevActiveId !== activeStep.id) {
          next[prevActiveId] = false;
        }
        next[activeStep.id] = true;
        return next;
      });
    }

    if (activeTab === 'process' && isExpanded) {
      const raf = requestAnimationFrame(() => scrollToActiveTarget(false));
      return () => cancelAnimationFrame(raf);
    }
  }, [steps, isSearching, activeStep, doneStep, activeTab, isExpanded, scrollToActiveTarget]);

  // Observe layout height changes smoothly across BOTH outer timeline & nested reading source list
  useEffect(() => {
    if (!isSearching || !isExpanded || activeTab !== 'process') return;
    const contentEl = timelineContentRef.current;
    const readingEl = activeReadingListRef.current;
    if (!contentEl && !readingEl) return;

    let rafId: number | null = null;
    const scheduleFollow = () => {
      if (userScrolledUpRef.current && readingUserPausedRef.current) return;
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        scrollToActiveTarget(false);
      });
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleFollow) : null;
    if (contentEl) resizeObserver?.observe(contentEl);
    if (readingEl) resizeObserver?.observe(readingEl);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
    };
  }, [isSearching, isExpanded, activeTab, activeStep?.id, isActiveStepExpanded, scrollToActiveTarget]);

  useEffect(() => {
    return () => {
      if (timelineTouchReleaseTimerRef.current) clearTimeout(timelineTouchReleaseTimerRef.current);
      if (readingTouchReleaseTimerRef.current) clearTimeout(readingTouchReleaseTimerRef.current);
      if (timelineLerpRafRef.current !== null) cancelAnimationFrame(timelineLerpRafRef.current);
      if (readingLerpRafRef.current !== null) cancelAnimationFrame(readingLerpRafRef.current);
    };
  }, []);

  const pauseTimelineAutoFollow = () => {
    if (timelineLerpRafRef.current !== null) {
      cancelAnimationFrame(timelineLerpRafRef.current);
      timelineLerpRafRef.current = null;
    }
    timelineLastTsRef.current = 0;
    const container = timelineScrollRef.current;
    if (!container || container.scrollHeight <= container.clientHeight + 36) return;
    if (isSearching && !userScrolledUpRef.current) {
      userScrolledUpRef.current = true;
      setIsAutoFollowPaused(true);
    }
  };

  const pauseReadingAutoFollow = () => {
    if (readingLerpRafRef.current !== null) {
      cancelAnimationFrame(readingLerpRafRef.current);
      readingLerpRafRef.current = null;
    }
    readingLastTsRef.current = 0;
    const readingEl = activeReadingListRef.current;
    if (!readingEl || readingEl.scrollHeight <= readingEl.clientHeight + 28) return;
    if (isSearching && !readingUserPausedRef.current) {
      readingUserPausedRef.current = true;
      setIsReadingPaused(true);
    }
  };

  const handleTimelineScroll = () => {
    const container = timelineScrollRef.current;
    if (!container) return;
    const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
    const currentTop = container.scrollTop;
    const distFromBottom = maxScroll - currentTop;
    const prevHeight = lastTimelineScrollHeightRef.current;
    const isProgrammaticLock = performance.now() < timelineWriteLockUntilRef.current;

    if (maxScroll <= 36 || distFromBottom <= 32) {
      if (userScrolledUpRef.current) {
        userScrolledUpRef.current = false;
        setIsAutoFollowPaused(false);
      }
      lastTimelineScrollTopRef.current = currentTop;
      lastTimelineScrollHeightRef.current = container.scrollHeight;
      return;
    }
    if (
      shouldPauseAutoFollowOnScroll({
        currentTop,
        lastTop: lastTimelineScrollTopRef.current,
        scrollHeight: container.scrollHeight,
        prevScrollHeight: prevHeight,
        distFromBottom,
        isProgrammaticLock,
        bottomThreshold: 36,
        minUpwardDelta: 8,
      })
    ) {
      pauseTimelineAutoFollow();
    }
    lastTimelineScrollTopRef.current = currentTop;
    lastTimelineScrollHeightRef.current = container.scrollHeight;
  };

  const handleResumeLiveFollow = (e: React.MouseEvent) => {
    e.stopPropagation();
    userScrolledUpRef.current = false;
    readingUserPausedRef.current = false;
    isTouchingTimelineRef.current = false;
    isTouchingReadingRef.current = false;
    isMultiTouchRef.current = false;
    setIsAutoFollowPaused(false);
    setIsReadingPaused(false);
    scrollToActiveTarget(true);
  };

  const toggleStep = (id: string) => {
    setExpandedSteps(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const getFaviconUrl = (domain: string) => `https://www.google.com/s2/favicons?domain=${domain}&sz=32`;

  if (steps.length === 0) return null;

  return (
    <div className="my-4 border border-border/50 rounded-2xl bg-transparent overflow-hidden text-gray-300 font-sans">
      {/* Header */}
      <button 
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between gap-2 p-3 sm:p-4 hover:bg-white/[0.03] active:bg-white/10 transition-all duration-150 touch-manipulation select-none text-start flex-wrap sm:flex-nowrap cursor-pointer"
      >
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 flex-wrap sm:flex-nowrap">
          <div className="flex items-center gap-2 min-w-0">
            <Telescope size={17} className={`shrink-0 ${isSearching ? "text-[#e8c39e] animate-pulse" : "text-gray-400"}`} />
            <span className="font-semibold text-sm sm:text-base text-white truncate">
              {isSearching ? t.research.researching : t.research.researchComplete}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] sm:text-xs text-muted-foreground font-mono shrink-0 sm:ms-auto tabular-nums flex-wrap">
            <span className="text-foreground/85 whitespace-nowrap">
              {formatStepsCount(steps.length, lang)}
            </span>
            <span className="text-muted-foreground/40" aria-hidden="true">·</span>
            <span className="text-foreground/85 whitespace-nowrap">
              {formatSourcesCount(sources.length, lang)}
            </span>
            {isSearching ? (
              <>
                <span className="text-muted-foreground/40" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <Loader2 size={11} className="animate-spin shrink-0 text-muted-foreground" />
                  <ShiningText text={formatDurationLocalized(liveElapsed || 0, lang)} />
                </span>
              </>
            ) : (duration || frozenDuration || liveElapsed) ? (
              <>
                <span className="text-muted-foreground/40" aria-hidden="true">·</span>
                <span className="text-muted-foreground whitespace-nowrap">
                  {formatDurationLocalized(duration || frozenDuration || liveElapsed, lang)}
                </span>
              </>
            ) : null}
          </div>
        </div>
        {isExpanded ? <ChevronUp size={17} className="text-gray-500 shrink-0" /> : <ChevronDown size={17} className="text-gray-500 shrink-0" />}
      </button>

      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: 'easeInOut' }}
            className="overflow-hidden border-t border-border/50"
          >
            {/* Tabs */}
            <div className="flex items-center p-2 gap-2 bg-transparent border-b border-border/50">
              <button 
                type="button"
                onClick={() => setActiveTab('process')}
                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-sm font-medium transition-all duration-150 active:scale-[0.98] active:bg-white/15 touch-manipulation select-none cursor-pointer ${activeTab === 'process' ? 'bg-white/10 text-white' : 'text-gray-500 hover:text-gray-300'}`}
              >
                <Telescope size={16} />
                {t.research.tabProcess} <span className="text-xs opacity-50">{steps.length}</span>
              </button>
              <button 
                type="button"
                onClick={() => setActiveTab('sources')}
                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-sm font-medium transition-all duration-150 active:scale-[0.98] active:bg-white/15 touch-manipulation select-none cursor-pointer ${activeTab === 'sources' ? 'bg-white/10 text-white' : 'text-gray-500 hover:text-gray-300'}`}
              >
                <Globe size={16} />
                {t.research.tabSources} <span className="text-xs opacity-50">{sources.length}</span>
              </button>
            </div>

            {/* Funnel Breakdown Bar (Discovered · Read · Verified · Cited — never conflated) */}
            {funnel && (funnel.discovered > 0 || funnel.read > 0 || funnel.verifiedRelevant > 0 || funnel.cited > 0) && (
              <div className="px-3 sm:px-4 py-2 border-b border-border/40 flex items-center gap-3 sm:gap-4 flex-wrap text-[11px] font-mono tabular-nums text-muted-foreground">
                <span className="whitespace-nowrap">
                  <span className="text-foreground/90 font-semibold">{funnel.discovered}</span>{' '}
                  {t.research.funnelDiscovered}
                </span>
                <span className="text-muted-foreground/30" aria-hidden="true">·</span>
                <span className="whitespace-nowrap">
                  <span className="text-foreground/90 font-semibold">{funnel.read}</span>{' '}
                  {t.research.funnelRead}
                </span>
                <span className="text-muted-foreground/30" aria-hidden="true">·</span>
                <span className="whitespace-nowrap">
                  <span className="text-emerald-300/95 font-semibold">{funnel.verifiedRelevant}</span>{' '}
                  {t.research.funnelVerified}
                </span>
                <span className="text-muted-foreground/30" aria-hidden="true">·</span>
                <span className="whitespace-nowrap">
                  <span className="text-[#e8c39e] font-semibold">{funnel.cited}</span>{' '}
                  {t.research.funnelCited}
                </span>
              </div>
            )}

            <div className="relative">
              <div
                ref={timelineScrollRef}
                onScroll={handleTimelineScroll}
                onWheel={(e) => {
                  timelineWriteLockUntilRef.current = 0;
                  if (timelineLerpRafRef.current !== null) {
                    cancelAnimationFrame(timelineLerpRafRef.current);
                    timelineLerpRafRef.current = null;
                  }
                  timelineLastTsRef.current = 0;
                  const container = timelineScrollRef.current;
                  if (
                    e.deltaY < 0 &&
                    container &&
                    container.scrollHeight > container.clientHeight + 36 &&
                    container.scrollHeight - container.scrollTop - container.clientHeight > 36
                  ) {
                    pauseTimelineAutoFollow();
                  }
                }}
                onTouchStart={(e) => {
                  timelineWriteLockUntilRef.current = 0;
                  if (timelineTouchReleaseTimerRef.current) {
                    clearTimeout(timelineTouchReleaseTimerRef.current);
                    timelineTouchReleaseTimerRef.current = null;
                  }
                  if (timelineLerpRafRef.current !== null) {
                    cancelAnimationFrame(timelineLerpRafRef.current);
                    timelineLerpRafRef.current = null;
                  }
                  timelineLastTsRef.current = 0;
                  if (e.touches.length > 1) {
                    isMultiTouchRef.current = true;
                    touchStartYRef.current = null;
                    return;
                  }
                  isMultiTouchRef.current = false;
                  isTouchingTimelineRef.current = true;
                  touchStartYRef.current = e.touches[0]?.clientY ?? null;
                }}
                onTouchMove={(e) => {
                  if (e.touches.length > 1 || isMultiTouchRef.current) return;
                  const container = timelineScrollRef.current;
                  if (!container || container.scrollHeight <= container.clientHeight + 36) return;
                  const startY = touchStartYRef.current;
                  const currY = e.touches[0]?.clientY;
                  if (
                    startY !== null &&
                    typeof currY === 'number' &&
                    currY - startY > 8 &&
                    container.scrollHeight - container.scrollTop - container.clientHeight > 32
                  ) {
                    pauseTimelineAutoFollow();
                  }
                }}
                onTouchEnd={(e) => {
                  if (e.touches.length === 0) {
                    isMultiTouchRef.current = false;
                    touchStartYRef.current = null;
                    timelineTouchReleaseTimerRef.current = setTimeout(() => {
                      isTouchingTimelineRef.current = false;
                      if (isSearchingRef.current && !userScrolledUpRef.current) {
                        scrollToActiveTarget(false);
                      }
                    }, 160);
                  }
                }}
                onTouchCancel={() => {
                  isMultiTouchRef.current = false;
                  touchStartYRef.current = null;
                  isTouchingTimelineRef.current = false;
                }}
                className={`p-3 sm:p-4 overflow-x-clip overscroll-y-auto lorph-scroll-area custom-scrollbar bg-transparent ${
                  !isSearching && activeTab === 'process'
                    ? 'max-h-none overflow-visible'
                    : 'max-h-[min(46dvh,380px)] sm:max-h-[480px] overflow-y-auto'
                }`}
              >
                {activeTab === 'process' && (
                  <div ref={timelineContentRef} className="relative ps-1 sm:ps-2">
                    {progressLedger && progressLedger.length > 0 && (
                      <div className="mb-3">
                        <ProgressLedgerBlock
                          entries={progressLedger}
                          isActive={isSearching}
                          defaultExpanded={false}
                        />
                      </div>
                    )}
                    <div className="flex flex-col">
                      {steps.map((step, idx) => {
                        const isStepExpanded = expandedSteps[step.id];
                        const isFirst = idx === 0;
                        const isLast = idx === steps.length - 1;
                        
                        let Icon = Lightbulb;
                        if (step.type === 'searching') Icon = Search;
                        if (step.type === 'reading') Icon = Globe;
                        if (step.type === 'done') Icon = CheckCircle2;

                        const isCurrentStep = (activeStep && step.id === activeStep.id) || (!isSearching && doneStep && step.id === doneStep.id);

                        return (
                          <div key={step.id} ref={isCurrentStep ? activeStepRef : undefined} className="relative z-10 flex flex-col">
                            <button 
                              type="button"
                              onClick={() => toggleStep(step.id)}
                              className="w-full flex items-stretch gap-2.5 sm:gap-3.5 hover:bg-white/5 active:bg-white/10 rounded-lg px-1.5 sm:px-2 transition-all duration-150 touch-manipulation select-none group min-w-0 cursor-pointer"
                            >
                              {/* Centered Vertical Rail + Icon Column */}
                              <div className="relative w-6 sm:w-7 shrink-0 flex items-center justify-center py-2 sm:py-2.5">
                                {!isFirst && (
                                  <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-0 h-[calc(50%-10px)] w-[2px] bg-white/15" />
                                )}
                                {(!isLast) && (
                                  <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-[calc(50%+10px)] bottom-0 w-[2px] bg-white/15" />
                                )}
                                <div className="relative z-10 flex items-center justify-center w-5 h-5 bg-transparent rounded-full">
                                  {step.status === 'active' ? (
                                    <Loader2 size={17} className="animate-spin text-[#e8c39e]" />
                                  ) : step.status === 'done' ? (
                                    <CheckCircle2 size={17} className="text-green-500 bg-transparent rounded-full" />
                                  ) : (
                                    <div className="w-2 h-2 rounded-full bg-gray-600" />
                                  )}
                                </div>
                              </div>

                              <div className="flex-1 flex items-center gap-2 sm:gap-2.5 py-2 sm:py-2.5 min-w-0">
                                <Icon size={15} className={`shrink-0 ${step.status === 'active' ? 'text-[#e8c39e]' : 'text-gray-400'}`} />
                                {step.status === 'active' ? (
                                  <div className="flex-1 text-start min-w-0 truncate">
                                    <ShiningText text={localizeResearchStepTitle(step.title, lang)} />
                                  </div>
                                ) : (
                                  <span className={`flex-1 text-start text-xs sm:text-sm truncate min-w-0 ${step.status === 'done' ? 'text-gray-300' : 'text-gray-500'}`}>
                                    {localizeResearchStepTitle(step.title, lang)}
                                  </span>
                                )}
                                
                                {/* Meta info on the trailing side */}
                                <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-gray-500 shrink-0">
                                  {step.type === 'searching' && step.queries && (
                                    <span className="tabular-nums text-[11px] text-muted-foreground whitespace-nowrap">{formatQueriesCount(step.queries.length, lang)}</span>
                                  )}
                                  {step.type === 'reading' && step.results && (
                                    <span className="tabular-nums text-[11px] text-muted-foreground whitespace-nowrap">{formatPagesCount(step.results.length, lang)}</span>
                                  )}
                                  {isStepExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                </div>
                              </div>
                            </button>

                            {isStepExpanded && (
                              <div className="flex items-stretch px-1.5 sm:px-2">
                                  {/* Rail continues past expanded body ONLY if this is NOT the last step */}
                                  <div className="relative w-6 sm:w-7 shrink-0 me-2.5 sm:me-3.5">
                                    {!isLast && (
                                      <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-[2px] bg-white/15" />
                                    )}
                                  </div>

                                  <div className="flex-1 min-w-0 mb-2">
                                    {/* Thinking Content */}
                                    {step.type === 'thinking' && step.content && (
                                      <div dir="auto" className="p-3 bg-transparent rounded-xl text-sm text-gray-500 leading-relaxed border-s-2 border-gray-800 ps-4 italic text-start">
                                        {step.content}
                                      </div>
                                    )}

                                    {/* Searching Content */}
                                    {step.type === 'searching' && (
                                      <div className="flex flex-col gap-3 mt-1 border-s-2 border-gray-800 ps-4">
                                        {step.queries && step.queries.length > 0 && (
                                          <div className="flex flex-wrap gap-2">
                                            {step.queries.map((q, i) => (
                                              <div key={i} className="flex items-center gap-2 bg-transparent px-3 py-1.5 rounded-xl text-xs text-foreground/80 border border-border hover:border-border/80 transition-colors">
                                                <Search size={13} className="text-muted-foreground shrink-0" />
                                                <span dir="auto">{q}</span>
                                              </div>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    )}

                                    {/* Reading Content */}
                                    {step.type === 'reading' && step.results && (
                                      <div
                                        ref={step.status === 'active' ? activeReadingListRef : undefined}
                                        onScroll={(e) => {
                                          if (step.status !== 'active') return;
                                          const el = e.currentTarget;
                                          const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
                                          const currentTop = el.scrollTop;
                                          const distFromBottom = maxScroll - currentTop;
                                          const prevHeight = lastReadingScrollHeightRef.current;
                                          const isProgrammaticLock = performance.now() < readingWriteLockUntilRef.current;
                                          if (maxScroll <= 28 || distFromBottom <= 24) {
                                            if (readingUserPausedRef.current) {
                                              readingUserPausedRef.current = false;
                                              setIsReadingPaused(false);
                                            }
                                            lastReadingScrollTopRef.current = currentTop;
                                            lastReadingScrollHeightRef.current = el.scrollHeight;
                                            return;
                                          }
                                          if (
                                            shouldPauseAutoFollowOnScroll({
                                              currentTop,
                                              lastTop: lastReadingScrollTopRef.current,
                                              scrollHeight: el.scrollHeight,
                                              prevScrollHeight: prevHeight,
                                              distFromBottom,
                                              isProgrammaticLock,
                                              bottomThreshold: 28,
                                              minUpwardDelta: 8,
                                            })
                                          ) {
                                            pauseReadingAutoFollow();
                                          }
                                          lastReadingScrollTopRef.current = currentTop;
                                          lastReadingScrollHeightRef.current = el.scrollHeight;
                                        }}
                                        onWheel={(e) => {
                                          readingWriteLockUntilRef.current = 0;
                                          const el = e.currentTarget;
                                          const hasRoom = el.scrollHeight > el.clientHeight + 2;
                                          const canScrollInDir =
                                            hasRoom &&
                                            ((e.deltaY < 0 && el.scrollTop > 1) ||
                                              (e.deltaY > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1));
                                          if (canScrollInDir) {
                                            e.stopPropagation();
                                          }
                                          if (readingLerpRafRef.current !== null) {
                                            cancelAnimationFrame(readingLerpRafRef.current);
                                            readingLerpRafRef.current = null;
                                          }
                                          readingLastTsRef.current = 0;
                                          if (
                                            step.status === 'active' &&
                                            e.deltaY < 0 &&
                                            el.scrollHeight > el.clientHeight + 28 &&
                                            el.scrollHeight - el.scrollTop - el.clientHeight > 28
                                          ) {
                                            pauseReadingAutoFollow();
                                          }
                                        }}
                                        onTouchStart={(e) => {
                                          readingWriteLockUntilRef.current = 0;
                                          if (readingTouchReleaseTimerRef.current) {
                                            clearTimeout(readingTouchReleaseTimerRef.current);
                                            readingTouchReleaseTimerRef.current = null;
                                          }
                                          const el = e.currentTarget;
                                          if (e.touches.length > 1) {
                                            isMultiTouchRef.current = true;
                                            readingTouchStartYRef.current = null;
                                            return;
                                          }
                                          isMultiTouchRef.current = false;
                                          isTouchingReadingRef.current = true;
                                          if (el.scrollHeight > el.clientHeight + 2) {
                                            e.stopPropagation();
                                          }
                                          if (readingLerpRafRef.current !== null) {
                                            cancelAnimationFrame(readingLerpRafRef.current);
                                            readingLerpRafRef.current = null;
                                          }
                                          readingLastTsRef.current = 0;
                                          readingTouchStartYRef.current = e.touches[0]?.clientY ?? null;
                                        }}
                                        onTouchMove={(e) => {
                                          if (e.touches.length > 1 || isMultiTouchRef.current) return;
                                          const el = e.currentTarget;
                                          if (el.scrollHeight <= el.clientHeight + 28) return;
                                          e.stopPropagation();
                                          const startY = readingTouchStartYRef.current;
                                          const currY = e.touches[0]?.clientY;
                                          if (
                                            step.status === 'active' &&
                                            startY !== null &&
                                            typeof currY === 'number' &&
                                            currY - startY > 8 &&
                                            el.scrollHeight - el.scrollTop - el.clientHeight > 24
                                          ) {
                                            pauseReadingAutoFollow();
                                          }
                                        }}
                                        onTouchEnd={(e) => {
                                          if (e.touches.length === 0) {
                                            isMultiTouchRef.current = false;
                                            readingTouchStartYRef.current = null;
                                            readingTouchReleaseTimerRef.current = setTimeout(() => {
                                              isTouchingReadingRef.current = false;
                                              if (isSearchingRef.current && !readingUserPausedRef.current) {
                                                scrollToActiveTarget(false);
                                              }
                                            }, 160);
                                          }
                                        }}
                                        onTouchCancel={() => {
                                          isMultiTouchRef.current = false;
                                          readingTouchStartYRef.current = null;
                                          isTouchingReadingRef.current = false;
                                        }}
                                        className="flex flex-col gap-1 bg-transparent rounded-xl p-2 border-s-2 border-gray-800 mt-1 max-h-[200px] overflow-y-auto overflow-x-clip overscroll-y-auto lorph-scroll-area custom-scrollbar"
                                      >
                                        {step.results.map((r, i) => (
                                          <a key={i} href={r.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-2 hover:bg-white/5 rounded-lg transition-colors group/link">
                                            <img src={getFaviconUrl(r.domain)} alt="" className="w-4 h-4 rounded-sm shrink-0" />
                                            <span dir="auto" className="flex-1 text-sm text-gray-400 truncate group-hover/link:text-blue-400 transition-colors text-start">{r.title}</span>
                                            <span dir="ltr" className="text-xs text-gray-600 truncate max-w-[120px] [unicode-bidi:isolate]">{r.domain}</span>
                                          </a>
                                        ))}
                                      </div>
                                    )}

                                  {/* Done Content */}
                                  {step.type === 'done' && step.content && (
                                    <div dir="auto" className="p-3 bg-transparent rounded-xl text-sm text-gray-500 leading-relaxed border-s-2 border-gray-800 ps-4 mt-1 text-start">
                                      {step.content}
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === 'sources' && (
                <div className="flex flex-col gap-3">
                  {sources.slice(0, visibleSourcesCount).map((source, idx) => {
                    const hasMedia = Boolean(source.imageUrl || source.type === 'video');

                    if (hasMedia) {
                      return (
                        <a
                          key={idx}
                          href={source.link}
                          target={source.type === 'video' ? undefined : "_blank"}
                          rel={source.type === 'video' ? undefined : "noreferrer"}
                          onClick={(e) => {
                            if (source.type === 'video') {
                              e.preventDefault();
                              setActiveVideo({ src: source.link, title: source.title });
                            }
                          }}
                          className="p-3.5 sm:p-4 bg-transparent hover:bg-white/[0.03] rounded-2xl border border-white/10 hover:border-white/20 transition-all flex flex-col group cursor-pointer"
                        >
                          {/* Centered Large Media Container */}
                          <div className="relative w-full h-44 sm:h-52 rounded-xl overflow-hidden border border-white/10 bg-black/60 flex items-center justify-center group-hover:border-white/25 transition-all shadow-md mb-3">
                            {source.imageUrl ? (
                              <img
                                src={source.imageUrl}
                                alt=""
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <img
                                src={getFaviconUrl(source.source)}
                                alt=""
                                className="w-12 h-12 rounded-lg opacity-60 group-hover:opacity-100 transition-opacity"
                              />
                            )}
                            {source.type === 'video' && (
                              <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-[1px]">
                                <div className="w-12 h-12 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/40 group-hover:scale-110 transition-transform shadow-2xl">
                                  <Play className="w-5 h-5 text-white fill-white ms-0.5" />
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Details below media */}
                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-2 mb-1.5">
                              <img
                                src={getFaviconUrl(source.source)}
                                alt=""
                                className="w-4 h-4 rounded-sm shrink-0 opacity-80 group-hover:opacity-100"
                              />
                              <span dir="ltr" className="text-xs text-gray-400 font-mono truncate [unicode-bidi:isolate]">{source.source}</span>
                              {source.type === 'video' && (
                                <span className="text-[10px] bg-red-500/10 text-red-400 border border-red-500/20 px-1.5 py-0.2 rounded font-mono">{t.research.videoBadge}</span>
                              )}
                            </div>

                            <span dir="auto" className="text-sm font-semibold text-white/95 line-clamp-2 leading-snug group-hover:text-blue-400 transition-colors text-start">
                              {source.title}
                            </span>

                            {source.snippet && (
                              <p dir="auto" className="text-xs text-gray-400 line-clamp-2 mt-1.5 leading-relaxed text-start">
                                {source.snippet}
                              </p>
                            )}
                          </div>
                        </a>
                      );
                    }

                    // Standard text/web card
                    return (
                      <a
                        key={idx}
                        href={source.link}
                        target="_blank"
                        rel="noreferrer"
                        className="p-3.5 bg-transparent hover:bg-white/[0.03] rounded-2xl border border-white/10 hover:border-white/20 transition-all flex items-center justify-between gap-4 group cursor-pointer"
                      >
                        <div className="flex flex-col min-w-0 flex-1">
                          <div className="flex items-center gap-2 mb-1.5">
                            <img
                              src={getFaviconUrl(source.source)}
                              alt=""
                              className="w-4 h-4 rounded-sm shrink-0 opacity-80 group-hover:opacity-100"
                            />
                            <span dir="ltr" className="text-xs text-gray-400 font-mono truncate [unicode-bidi:isolate]">{source.source}</span>
                          </div>

                          <span dir="auto" className="text-sm font-semibold text-white/95 line-clamp-2 leading-snug group-hover:text-blue-400 transition-colors text-start">
                            {source.title}
                          </span>

                          {source.snippet && (
                            <p dir="auto" className="text-xs text-gray-400 line-clamp-2 mt-1.5 leading-relaxed text-start">
                              {source.snippet}
                            </p>
                          )}
                        </div>

                        <div className="w-10 h-10 rounded-xl overflow-hidden shrink-0 border border-white/10 bg-transparent flex items-center justify-center group-hover:border-white/20 transition-all">
                          <img
                            src={getFaviconUrl(source.source)}
                            alt=""
                            className="w-6 h-6 rounded-md opacity-60 group-hover:opacity-100 transition-opacity"
                          />
                        </div>
                      </a>
                    );
                  })}

                  {/* Progressive Load More button */}
                  {sources.length > visibleSourcesCount && (
                    <div className="pt-2 pb-1 text-center">
                      <button
                        type="button"
                        onClick={() => setVisibleSourcesCount(prev => Math.min(prev + 24, sources.length))}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-gray-300 hover:text-white bg-transparent hover:bg-white/[0.04] active:bg-white/15 active:text-white active:scale-95 border border-white/10 hover:border-white/20 rounded-xl transition-all duration-150 touch-manipulation select-none cursor-pointer"
                      >
                        <span>{t.research.showMoreSources(Math.min(visibleSourcesCount, sources.length), sources.length)}</span>
                        <ChevronDown size={14} />
                      </button>
                    </div>
                  )}

                  {sources.length === 0 && (
                    <div className="text-center text-sm text-gray-500 py-8">{t.research.noSourcesYet}</div>
                  )}
                </div>
              )}
              </div>

              {isSearching && (isAutoFollowPaused || isReadingPaused) && activeTab === 'process' && (
                <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center z-20">
                  <button
                    type="button"
                    onClick={handleResumeLiveFollow}
                    aria-label={t.research.followLive}
                    title={t.research.followLive}
                    className="pointer-events-auto w-8 h-8 rounded-full bg-[#141414]/90 hover:bg-[#1f1f1f] active:bg-white/15 border border-white/15 hover:border-white/30 text-white/85 hover:text-white backdrop-blur-md shadow-xl active:scale-95 transition-all flex items-center justify-center cursor-pointer"
                  >
                    <ArrowDown size={15} className="shrink-0" />
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Deep Research Thinking Block (rendered cleanly below the Research widget, right before the answer) */}
      {(thinking?.trim() || isThinking) && (
        <div className="mt-2.5">
          <ThinkingBlock
            thinking={thinking || ''}
            isThinking={Boolean(isThinking)}
            duration={thinkingDuration}
            startedAt={startedAt}
          />
        </div>
      )}

      {/* Video Player Modal */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {activeVideo && (
            <motion.div
              dir={dir}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setActiveVideo(null)}
              className="fixed inset-0 w-full h-[100dvh] z-[200] flex items-center justify-center bg-black/95 p-4 sm:p-8"
            >
              <motion.div
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.85, opacity: 0 }}
                transition={{ type: "spring", damping: 28, stiffness: 300 }}
                onClick={(e) => e.stopPropagation()}
                className="relative w-full max-w-4xl mx-auto flex flex-col gap-2.5"
              >
                {/* Top Controls Bar */}
                <div className="flex items-center justify-between gap-2 px-1 w-full">
                  <span dir="auto" className="text-xs sm:text-sm text-white/80 font-medium truncate max-w-[200px] sm:max-w-md text-start">
                    {activeVideo.title}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={activeVideo.src}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-600/90 hover:bg-red-600 text-white text-xs font-medium transition-colors shadow-sm"
                      title={t.research.openInYoutube}
                    >
                      <ExternalLink size={13} />
                      <span>{t.research.watchOnYoutube}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setActiveVideo(null)}
                      className="text-white bg-white/10 hover:bg-white/20 active:bg-white/25 active:scale-95 border border-white/20 rounded-full p-1.5 touch-manipulation select-none cursor-pointer transition-all duration-150"
                      title={t.common.close}
                    >
                      <XIcon className="size-4" />
                    </button>
                  </div>
                </div>

                <div className="w-full aspect-video border border-white/20 rounded-2xl overflow-hidden isolate relative shadow-2xl bg-black">
                  {(() => {
                    let embedUrl = activeVideo.src;
                    if (embedUrl.includes("youtube.com/watch?v=")) {
                      const videoId = embedUrl.split("v=")[1]?.split("&")[0];
                      if (videoId) embedUrl = `https://www.youtube.com/embed/${videoId}?autoplay=1&playsinline=1&rel=0`;
                    } else if (embedUrl.includes("youtu.be/")) {
                      const videoId = embedUrl.split("youtu.be/")[1]?.split(/[?#]/)[0];
                      if (videoId) embedUrl = `https://www.youtube.com/embed/${videoId}?autoplay=1&playsinline=1&rel=0`;
                    }
                    return (
                      <iframe
                        src={embedUrl}
                        className="w-full h-full block border-0 rounded-2xl"
                        allowFullScreen
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      />
                    );
                  })()}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
};
