import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, ChevronRight, ChevronLeft, Brain } from 'lucide-react';
import { MarkdownRenderer } from './MarkdownRenderer';
import { useLanguage } from '../i18n/LanguageContext';
import { formatDurationLocalized } from '../i18n/translations';

export function ShiningText({ text }: { text: string }) {
  return (
    <motion.span
      className="bg-[linear-gradient(110deg,#52525b,35%,#ffffff,50%,#52525b,75%,#52525b)] bg-[length:200%_100%] bg-clip-text text-xs sm:text-sm font-medium text-transparent"
      initial={{ backgroundPosition: '200% 0' }}
      animate={{ backgroundPosition: '-200% 0' }}
      transition={{
        repeat: Infinity,
        duration: 2,
        ease: 'linear',
      }}
    >
      {text}
    </motion.span>
  );
}

interface ThinkingBlockProps {
  thinking: string;
  isThinking?: boolean;
  duration?: string;
  startedAt?: number;
  elapsedMs?: number;
  activeSince?: number;
}

export const ThinkingBlock: React.FC<ThinkingBlockProps> = ({
  thinking,
  isThinking = false,
  duration,
  startedAt,
  elapsedMs,
  activeSince,
}) => {
  const { lang, isRtl, t } = useLanguage();
  const [isExpanded, setIsExpanded] = useState<boolean>(isThinking);
  const [userToggled, setUserToggled] = useState<boolean>(false);
  const [nowTs, setNowTs] = useState<number>(() => Date.now());
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const userScrolledUpRef = useRef<boolean>(false);
  const isTouchingRef = useRef<boolean>(false);
  const touchStartYRef = useRef<number | null>(null);
  const touchReleaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isThinking || (!activeSince && !startedAt && elapsedMs === undefined)) return;
    setNowTs(Date.now());
    const timer = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isThinking, activeSince, startedAt, elapsedMs]);

  useEffect(() => {
    return () => {
      if (touchReleaseTimerRef.current) clearTimeout(touchReleaseTimerRef.current);
    };
  }, []);

  // Sync default state cleanly unless user explicitly clicked expand/collapse
  useEffect(() => {
    if (!userToggled) {
      setIsExpanded(isThinking);
    }
  }, [isThinking, userToggled]);

  // Smart auto-scroll while live thinking unless user manually scrolled up or is actively touching
  useEffect(() => {
    if (!isExpanded || !isThinking || userScrolledUpRef.current || isTouchingRef.current) return;
    const el = scrollContainerRef.current;
    if (!el || el.scrollHeight <= el.clientHeight + 4) return;
    const rafId = requestAnimationFrame(() => {
      if (!userScrolledUpRef.current && !isTouchingRef.current && scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [thinking, isExpanded, isThinking]);

  const handleThinkingScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (el.scrollHeight <= el.clientHeight + 28) {
      userScrolledUpRef.current = false;
      return;
    }
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    userScrolledUpRef.current = distFromBottom > 28;
  };

  const handleToggle = () => {
    setUserToggled(true);
    setIsExpanded(prev => !prev);
  };

  const safeThinking = typeof thinking === 'string' ? thinking : '';
  if (!safeThinking.trim() && !isThinking) return null;

  const totalComputedMs = (() => {
    const base = typeof elapsedMs === 'number' ? Math.max(0, elapsedMs) : 0;
    if (activeSince) return base + Math.max(0, nowTs - activeSince);
    if (isThinking && startedAt) return Math.max(base, nowTs - startedAt);
    return base;
  })();

  const formattedDuration = duration
    ? formatDurationLocalized(duration, lang)
    : totalComputedMs >= 500
    ? formatDurationLocalized(Math.max(1, Math.round(totalComputedMs / 1000)), lang)
    : '';

  return (
    <div className="my-2 rounded-xl border border-border/80 bg-transparent overflow-hidden">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isExpanded}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-start hover:bg-white/[0.03] active:bg-white/10 transition-all duration-150 touch-manipulation select-none cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Brain
            size={14}
            className={`shrink-0 ${isThinking ? 'text-foreground' : 'text-muted-foreground'}`}
          />
          {isThinking ? (
            <div className="flex items-center gap-2 min-w-0">
              <ShiningText text={t.thinking.thinkingLive} />
              {formattedDuration && (
                <span className="text-[11px] font-mono tabular-nums text-muted-foreground shrink-0">
                  · {formattedDuration}
                </span>
              )}
            </div>
          ) : (
            <span className="text-xs sm:text-sm font-medium text-muted-foreground tabular-nums">
              {formattedDuration ? t.agent.thoughtForDuration(formattedDuration) : t.thinking.thoughtProcess}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0 text-muted-foreground">
          {isExpanded ? <ChevronDown size={15} /> : isRtl ? <ChevronLeft size={15} /> : <ChevronRight size={15} />}
        </div>
      </button>

      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="border-t border-white/10 px-3 py-2.5 bg-transparent"
          >
            <div
              ref={scrollContainerRef}
              onScroll={handleThinkingScroll}
              onWheel={(e) => {
                if (e.deltaY < 0) {
                  const el = scrollContainerRef.current;
                  if (el && el.scrollHeight > el.clientHeight + 28) {
                    userScrolledUpRef.current = true;
                  }
                }
              }}
              onTouchStart={(e) => {
                if (touchReleaseTimerRef.current) {
                  clearTimeout(touchReleaseTimerRef.current);
                  touchReleaseTimerRef.current = null;
                }
                if (e.touches.length > 1) {
                  isTouchingRef.current = false;
                  touchStartYRef.current = null;
                  return;
                }
                isTouchingRef.current = true;
                touchStartYRef.current = e.touches[0]?.clientY ?? null;
                const el = scrollContainerRef.current;
                if (el && el.scrollHeight > el.clientHeight + 28 && el.scrollHeight - el.scrollTop - el.clientHeight > 28) {
                  userScrolledUpRef.current = true;
                }
              }}
              onTouchMove={(e) => {
                if (e.touches.length > 1) return;
                const el = scrollContainerRef.current;
                if (!el || el.scrollHeight <= el.clientHeight + 28) return;
                const startY = touchStartYRef.current;
                const currY = e.touches[0]?.clientY;
                if (startY !== null && typeof currY === 'number' && currY - startY > 8) {
                  userScrolledUpRef.current = true;
                }
              }}
              onTouchEnd={(e) => {
                if (e.touches.length === 0) {
                  touchStartYRef.current = null;
                  touchReleaseTimerRef.current = setTimeout(() => {
                    isTouchingRef.current = false;
                  }, 160);
                }
              }}
              onTouchCancel={() => {
                touchStartYRef.current = null;
                isTouchingRef.current = false;
              }}
              className="max-h-80 overflow-y-auto overscroll-y-contain lorph-scroll-area custom-scrollbar pe-1"
            >
              <MarkdownRenderer
                content={safeThinking.trim() || t.thinking.analyzing}
                isStreaming={isThinking}
                compact
                plainLinks
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
