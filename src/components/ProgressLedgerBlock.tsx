import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Activity,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Loader2,
  Wrench,
  Search,
} from 'lucide-react';
import { ProgressLedgerEntry } from '../types';
import { useLanguage } from '../i18n/LanguageContext';
import { formatDurationLocalized } from '../i18n/translations';
import { ShiningText } from './ThinkingBlock';

interface ProgressLedgerBlockProps {
  entries: ProgressLedgerEntry[];
  isActive?: boolean;
  duration?: string;
  title?: string;
  defaultExpanded?: boolean;
}

export const ProgressLedgerBlock: React.FC<ProgressLedgerBlockProps> = ({
  entries,
  isActive = false,
  duration,
  title,
  defaultExpanded = false,
}) => {
  const { lang, isRtl, t } = useLanguage();
  const [isExpanded, setIsExpanded] = useState<boolean>(isActive || defaultExpanded);
  const [userToggled, setUserToggled] = useState<boolean>(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!userToggled && isActive) {
      setIsExpanded(true);
    }
  }, [isActive, userToggled]);

  useEffect(() => {
    if (!isExpanded || !isActive) return;
    const el = scrollRef.current;
    if (!el || el.scrollHeight <= el.clientHeight + 4) return;
    el.scrollTop = el.scrollHeight;
  }, [entries.length, isExpanded, isActive]);

  if (!entries || entries.length === 0) return null;

  const activeEntry = [...entries].reverse().find((e) => e.status === 'active');
  const blockedCount = entries.filter((e) => e.status === 'blocked').length;
  const warningCount = entries.filter((e) => e.status === 'warning').length;
  const doneCount = entries.filter((e) => e.status === 'done').length;

  const headingText = title || t.research.progressLedgerTitle;
  const formattedDuration = duration ? formatDurationLocalized(duration, lang) : '';

  const renderStatusIcon = (entry: ProgressLedgerEntry) => {
    if (entry.status === 'active') {
      return <Loader2 size={13} className="animate-spin text-[#e8c39e] shrink-0" />;
    }
    if (entry.status === 'blocked') {
      return <ShieldAlert size={13} className="text-rose-400 shrink-0" />;
    }
    if (entry.status === 'warning') {
      return <AlertTriangle size={13} className="text-amber-400 shrink-0" />;
    }
    if (entry.tool) {
      return <Wrench size={12} className="text-emerald-400/90 shrink-0" />;
    }
    if (entry.query) {
      return <Search size={12} className="text-sky-400/90 shrink-0" />;
    }
    return <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />;
  };

  return (
    <div className="my-2 rounded-xl border border-border/80 bg-transparent overflow-hidden">
      <button
        type="button"
        onClick={() => {
          setUserToggled(true);
          setIsExpanded((prev) => !prev);
        }}
        aria-expanded={isExpanded}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-start hover:bg-white/[0.03] active:bg-white/10 transition-all duration-150 touch-manipulation select-none cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Activity
            size={14}
            className={`shrink-0 ${isActive ? 'text-[#e8c39e]' : 'text-muted-foreground'}`}
          />
          {isActive && activeEntry ? (
            <div className="flex items-center gap-2 min-w-0 truncate">
              <ShiningText text={t.agent.localizeBrowserActivity(activeEntry.summary)} />
            </div>
          ) : (
            <div className="flex items-center gap-2 min-w-0 text-xs sm:text-sm font-medium text-muted-foreground truncate">
              <span className="truncate">{headingText}</span>
              <span className="text-[11px] font-mono tabular-nums text-muted-foreground/80 shrink-0">
                · {entries.length}
                {blockedCount > 0 ? ` · ${blockedCount} ${t.agent.ledgerBlockedLabel}` : ''}
                {warningCount > 0 ? ` · ${warningCount} ${t.agent.ledgerWarnLabel}` : ''}
                {doneCount > 0 && blockedCount === 0 && warningCount === 0 ? ` · ${doneCount} ✓` : ''}
                {formattedDuration ? ` · ${formattedDuration}` : ''}
              </span>
            </div>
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
            className="border-t border-white/10 px-3 py-2 bg-transparent"
          >
            <div
              ref={scrollRef}
              className="max-h-72 overflow-y-auto overscroll-y-contain lorph-scroll-area custom-scrollbar flex flex-col gap-1.5 pe-1"
            >
              {entries.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-white/[0.03] transition-colors"
                >
                  <div className="mt-0.5">{renderStatusIcon(entry)}</div>
                  <div className="flex-1 min-w-0 text-start">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        dir="auto"
                        className={`font-medium leading-snug ${
                          entry.status === 'blocked'
                            ? 'text-rose-300'
                            : entry.status === 'warning'
                            ? 'text-amber-300'
                            : entry.status === 'active'
                            ? 'text-foreground'
                            : 'text-foreground/85'
                        }`}
                      >
                        {t.agent.localizeBrowserActivity(entry.summary)}
                      </span>
                      {entry.tool && (
                        <span
                          dir="ltr"
                          className="text-[10px] font-mono text-muted-foreground border border-white/10 px-1.5 py-0.5 rounded [unicode-bidi:isolate]"
                        >
                          {entry.tool}
                        </span>
                      )}
                      {typeof entry.durationMs === 'number' && entry.durationMs > 0 && (
                        <span className="text-[10px] font-mono tabular-nums text-muted-foreground/75">
                          {entry.durationMs < 1000
                            ? `${entry.durationMs}ms`
                            : `${(entry.durationMs / 1000).toFixed(1)}s`}
                        </span>
                      )}
                    </div>
                    {entry.query && (
                      <div dir="auto" className="text-[11px] text-sky-300/80 mt-0.5 truncate">
                        {entry.query}
                      </div>
                    )}
                    {entry.details && (
                      <div dir="auto" className="text-[11px] text-muted-foreground/80 mt-0.5 leading-relaxed">
                        {entry.details}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
