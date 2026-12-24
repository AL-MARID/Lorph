import React, { useState, useEffect, useRef } from 'react';
import { X, Brain, Loader2, Pause, Play, Trash2, AlertCircle, Shield, RefreshCw, CheckCircle2, Info, Cpu, ChevronDown, Check } from 'lucide-react';
import { MemoryJobStatus, Model, UserMemoryProfile, UserMemorySettings } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';
import { useLanguage } from '../i18n/LanguageContext';

export interface MemorySyncResult {
  updated?: boolean;
  queued?: boolean;
  skipped?: boolean;
  paused?: boolean;
  reason?: string;
  error?: string;
}

interface MemoryProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  memory: UserMemoryProfile;
  isUpdating: boolean;
  settings?: UserMemorySettings;
  jobStatus?: MemoryJobStatus;
  allModels?: Model[];
  onToggleMemoryEnabled?: (enabled: boolean) => Promise<void>;
  onToggleFallback?: (allow: boolean) => Promise<void>;
  onUpdateMemoryModelSettings?: (patch: {
    useDedicatedMemoryModel?: boolean;
    dedicatedMemoryModel?: string;
  }) => Promise<void>;
  onClearMemory?: () => Promise<void>;
  onSyncMemory?: () => Promise<MemorySyncResult | void>;
}

const formatArabicUnit = (
  n: number,
  singular: string,
  dual: string,
  pluralFew: string,
  singularAcc: string
): string => {
  if (n === 1) return singular;
  if (n === 2) return dual;
  if (n >= 3 && n <= 10) return `${n} ${pluralFew}`;
  return `${n} ${singularAcc}`;
};

const formatRelativeTime = (timestamp: number, lang: 'ar' | 'en'): string => {
  if (!timestamp) return lang === 'ar' ? 'لم يُحدَّث بعد' : 'Not updated yet';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) {
    return lang === 'ar' ? 'منذ لحظات' : 'Just now';
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return lang === 'ar'
      ? `منذ ${formatArabicUnit(diffMin, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')}`
      : `${diffMin}m ago`;
  }
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) {
    return lang === 'ar'
      ? `منذ ${formatArabicUnit(diffHr, 'ساعة', 'ساعتين', 'ساعات', 'ساعة')}`
      : `${diffHr}h ago`;
  }
  const diffDay = Math.floor(diffHr / 24);
  return lang === 'ar'
    ? `منذ ${formatArabicUnit(diffDay, 'يوم', 'يومين', 'أيام', 'يوماً')}`
    : `${diffDay}d ago`;
};

const LEGACY_MEMORY_HEADING_RE =
  /^\s{0,3}(?:#{1,6}\s*)?(?:\*{1,2})?(?:الملف العام والأهداف الرئيسية|المشاريع الجارية والأعمال التطبيقية|الاهتمامات البحثية والمجالات التقنية|أسلوب العمل والتفضيلات الدقيقة في الإجابات|المعايير الصارمة والقيود المهمة|الأنماط الملحوظة عبر المحادثات|Profile & Core Objectives|Active Projects & Practical Work|Research Domains & Technical Interests|Working Style & Response Preferences|Non-Negotiable Standards & Constraints|Cross-Session Patterns)(?:\*{1,2})?\s*[:：]?\s*$/i;

const EMPTY_MEMORY_PLACEHOLDER_RE =
  /^\s*[-*•]?\s*(?:لا توجد(?: معلومات| بيانات| ملاحظات| أنماط| تفاصيل)?(?:\s+كافية|\s+مسجلة)?(?:\s+بعد)?|غير متوفر(?:ة)?(?:\s+بعد)?|لم يُذكر بعد|none(?:\s+yet|\s+recorded)?|n\/a|not available|no data(?: yet)?|insufficient data)[.\s]*$/i;

const NEGATIVE_DISCLAIMER_RE =
  /(?:لم\s+يفصح|لم\s+يكشف|لم\s+يذكر\s+المستخدم|لم\s+يحدد\s+المستخدم|لا\s+توجد\s+(?:معلومات|بيانات|تفاصيل|قيود)\s+(?:كافية|موثقة|صريحة|مسجلة)|لم\s+تُرصَد|في\s+الجلسة\s+الحالية|من\s+التفاعل\s+الحالي\s+وحده|has\s+not\s+(?:disclosed|provided|specified|revealed|mentioned)|no\s+explicit\s+(?:disclosure|details|constraints|information)|nothing\s+confirmed\s+yet|in\s+the\s+current\s+session\s+alone|not\s+yet\s+established)/i;

function sanitizeMemoryDisplay(raw: string): string {
  const lines = (raw || '').replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  for (const line of lines) {
    if (LEGACY_MEMORY_HEADING_RE.test(line) || EMPTY_MEMORY_PLACEHOLDER_RE.test(line)) {
      continue;
    }
    const headingMatch = line.match(/^\s{0,3}#{1,6}\s+(.+?)\s*$/);
    if (headingMatch) {
      const headingText = headingMatch[1].replace(/\*+/g, '').replace(/[:：]+$/, '').trim();
      if (headingText && !NEGATIVE_DISCLAIMER_RE.test(headingText)) {
        if (out.length > 0 && out[out.length - 1] !== '') out.push('');
        out.push(`## ${headingText}`);
      }
      continue;
    }
    const isBullet = /^\s*[-*•·]\s+/.test(line);
    const stripped = line
      .replace(/^\s*(?:[-*•·]+(?:\s+|$)|\d+[.)](?:\s+|$)|>+\s*)/, '')
      .trim();
    if (!/[\p{L}\p{N}]/u.test(stripped)) {
      if (out.length > 0 && out[out.length - 1] !== '') out.push('');
      continue;
    }
    const cleanSentences = stripped
      .split(/(?<=[.!?؟۔])\s+/)
      .filter((s) => s.trim() && !NEGATIVE_DISCLAIMER_RE.test(s))
      .join(' ')
      .trim();
    if (!cleanSentences || NEGATIVE_DISCLAIMER_RE.test(cleanSentences)) {
      continue;
    }
    out.push(isBullet ? `- ${cleanSentences}` : cleanSentences);
  }
  const compacted = out.join('\n').replace(/\n{3,}/g, '\n\n').split('\n');
  const pruned: string[] = [];
  for (let i = 0; i < compacted.length; i++) {
    const cur = compacted[i];
    if (/^##\s+/.test(cur)) {
      let hasBody = false;
      for (let j = i + 1; j < compacted.length; j++) {
        const nxt = compacted[j].trim();
        if (!nxt) continue;
        if (/^##\s+/.test(nxt)) break;
        hasBody = true;
        break;
      }
      if (!hasBody) continue;
    }
    pruned.push(cur);
  }
  return pruned.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export const MemoryProfileModal: React.FC<MemoryProfileModalProps> = ({
  isOpen,
  onClose,
  memory,
  isUpdating,
  settings,
  jobStatus,
  allModels = [],
  onToggleMemoryEnabled,
  onToggleFallback,
  onUpdateMemoryModelSettings,
  onClearMemory,
  onSyncMemory,
}) => {
  const { lang: uiLang } = useLanguage();
  const [lang, setLang] = useState<'ar' | 'en'>(uiLang);
  const [confirmClear, setConfirmClear] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [isSyncRequestActive, setIsSyncRequestActive] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [syncFeedback, setSyncFeedback] = useState<{
    tone: 'success' | 'info' | 'warn' | 'error';
    message: string;
  } | null>(null);
  const [isMemoryModelMenuOpen, setIsMemoryModelMenuOpen] = useState(false);
  const memoryModelMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setLang(uiLang);
      setConfirmClear(false);
      setActionError(null);
      setSyncFeedback(null);
      setIsMemoryModelMenuOpen(false);
    }
  }, [isOpen, uiLang]);

  useEffect(() => {
    if (!syncFeedback) return;
    const timer = setTimeout(() => setSyncFeedback(null), 6500);
    return () => clearTimeout(timer);
  }, [syncFeedback]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isMemoryModelMenuOpen) {
          setIsMemoryModelMenuOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isMemoryModelMenuOpen, onClose]);

  useEffect(() => {
    if (!isMemoryModelMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (memoryModelMenuRef.current && !memoryModelMenuRef.current.contains(e.target as Node)) {
        setIsMemoryModelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [isMemoryModelMenuOpen]);

  if (!isOpen) return null;

  const isArabic = lang === 'ar';
  const memoryEnabled = settings ? settings.memoryEnabled : true;
  const allowFallback = settings ? settings.allowCrossProviderFallback : false;
  const useDedicatedModel = Boolean(settings?.useDedicatedMemoryModel);
  const dedicatedModelId = settings?.dedicatedMemoryModel || '';
  const selectedDedicatedObj =
    allModels.find((m) => m.id === dedicatedModelId) || allModels[0] || null;
  const currentStatus = jobStatus?.lastStatus || settings?.lastStatus || 'idle';
  const activeContent = sanitizeMemoryDisplay(isArabic ? memory.profileAr : memory.profileEn);
  const meaningfulChars = activeContent.replace(/[^\p{L}\p{N}]/gu, '');
  const hasContent = meaningfulChars.length >= 20;

  const handleTogglePause = async () => {
    if (!onToggleMemoryEnabled || isMutating) return;
    setActionError(null);
    setSyncFeedback(null);
    setIsMutating(true);
    try {
      await onToggleMemoryEnabled(!memoryEnabled);
    } catch (err: any) {
      setActionError(err?.message || (isArabic ? 'تعذر تغيير حالة الذاكرة' : 'Failed to update memory state'));
    } finally {
      setIsMutating(false);
    }
  };

  const handleToggleFallback = async () => {
    if (!onToggleFallback || isMutating) return;
    setActionError(null);
    setIsMutating(true);
    try {
      await onToggleFallback(!allowFallback);
    } catch (err: any) {
      setActionError(err?.message || (isArabic ? 'تعذر تحديث إعداد التوجيه' : 'Failed to update fallback preference'));
    } finally {
      setIsMutating(false);
    }
  };

  const handleToggleDedicatedModel = async () => {
    if (!onUpdateMemoryModelSettings || isMutating) return;
    setActionError(null);
    setIsMutating(true);
    try {
      const nextEnabled = !useDedicatedModel;
      const fallbackModelId = dedicatedModelId || allModels[0]?.id || '';
      await onUpdateMemoryModelSettings({
        useDedicatedMemoryModel: nextEnabled,
        ...(nextEnabled && fallbackModelId ? { dedicatedMemoryModel: fallbackModelId } : {}),
      });
      if (!nextEnabled) {
        setIsMemoryModelMenuOpen(false);
      }
    } catch (err: any) {
      setActionError(err?.message || (isArabic ? 'تعذر تحديث نموذج الذاكرة' : 'Failed to update memory model'));
    } finally {
      setIsMutating(false);
    }
  };

  const handleSelectDedicatedModel = async (modelId: string) => {
    if (!onUpdateMemoryModelSettings || isMutating) return;
    setActionError(null);
    setIsMemoryModelMenuOpen(false);
    setIsMutating(true);
    try {
      await onUpdateMemoryModelSettings({
        useDedicatedMemoryModel: true,
        dedicatedMemoryModel: modelId,
      });
    } catch (err: any) {
      setActionError(err?.message || (isArabic ? 'تعذر حفظ نموذج الذاكرة المخصص' : 'Failed to save dedicated memory model'));
    } finally {
      setIsMutating(false);
    }
  };

  const handleConfirmClear = async () => {
    if (!onClearMemory || isMutating) return;
    setActionError(null);
    setSyncFeedback(null);
    setIsMutating(true);
    try {
      await onClearMemory();
      setConfirmClear(false);
    } catch (err: any) {
      setActionError(err?.message || (isArabic ? 'تعذر مسح الذاكرة' : 'Failed to clear memory'));
    } finally {
      setIsMutating(false);
    }
  };

  const handleSyncNow = async () => {
    if (!onSyncMemory || isMutating || !memoryEnabled) return;
    setActionError(null);
    setSyncFeedback(null);
    setIsMutating(true);
    setIsSyncRequestActive(true);
    try {
      const res = await onSyncMemory();
      if (!res || typeof res !== 'object') {
        setSyncFeedback({
          tone: 'info',
          message: isArabic ? 'تم إرسال طلب تحديث الذاكرة.' : 'Memory sync requested.',
        });
        return;
      }
      if (res.reason === 'waiting_capacity' || res.reason === 'retry_scheduled') {
        setSyncFeedback({
          tone: 'warn',
          message: res.error
            ? `${isArabic ? 'بانتظار سعة المزود لإكمال التحديث: ' : 'Waiting for provider capacity: '}${res.error}`
            : isArabic
            ? 'بانتظار توفر سعة لدى المزود وسيُستكمل التحديث تلقائياً.'
            : 'Waiting for provider capacity — sync will resume automatically.',
        });
      } else if (res.error) {
        setSyncFeedback({
          tone: 'error',
          message: `${isArabic ? 'تعذر تحديث الذاكرة: ' : 'Memory sync failed: '}${res.error}`,
        });
      } else if (res.paused || res.reason === 'memory_paused') {
        setSyncFeedback({
          tone: 'warn',
          message: isArabic
            ? 'الذاكرة متوقفة مؤقتاً. اضغط «استئناف» لتحديثها.'
            : 'Memory is paused. Click Resume to update.',
        });
      } else if (res.reason === 'no_substantive_sessions') {
        setSyncFeedback({
          tone: 'info',
          message: isArabic
            ? 'لا توجد محادثات كافية غير تحيات لبناء الذاكرة بعد.'
            : 'No substantive conversations beyond greetings found yet.',
        });
      } else if (res.reason === 'already_up_to_date' || res.skipped) {
        setSyncFeedback({
          tone: 'info',
          message: isArabic
            ? 'الذاكرة محدّثة مسبقاً — لا توجد محادثات جديدة تتطلب التحليل.'
            : 'Memory is already up to date — no new conversations to analyze.',
        });
      } else if (res.updated) {
        setSyncFeedback({
          tone: 'success',
          message: isArabic
            ? 'تم تحليل المحادثات وتحديث الذاكرة بنجاح.'
            : 'Conversations analyzed and memory updated successfully.',
        });
      } else if (res.queued) {
        setSyncFeedback({
          tone: 'info',
          message: isArabic
            ? 'الذاكرة قيد المعالجة في الخلفية وستظهر التحديثات فور اكتمالها.'
            : 'Memory sync is processing in the background and will refresh shortly.',
        });
      }
    } catch (err: any) {
      setActionError(err?.message || (isArabic ? 'تعذر تحديث الذاكرة' : 'Failed to sync memory'));
    } finally {
      setIsMutating(false);
      setIsSyncRequestActive(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isArabic ? 'الذاكرة' : 'User Memory'}
    >
      <div
        dir={isArabic ? 'rtl' : 'ltr'}
        className="bg-card text-card-foreground border border-border w-full max-w-xl rounded-2xl shadow-2xl flex flex-col overflow-hidden max-h-[86dvh] animate-fade-in-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-border shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Brain size={17} className="text-muted-foreground shrink-0" />
            <h3
              dir={isArabic ? 'rtl' : 'ltr'}
              className="font-semibold text-base text-foreground truncate"
            >
              {isArabic ? 'الذاكرة' : 'User Memory'}
            </h3>
            {(isUpdating || isSyncRequestActive || currentStatus === 'updating' || currentStatus === 'queued') && memoryEnabled && (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 size={13} className="animate-spin shrink-0" />
                <span>
                  {currentStatus === 'queued'
                    ? isArabic
                      ? 'في قائمة التحديث...'
                      : 'Queued...'
                    : isArabic
                    ? 'جارٍ التحديث...'
                    : 'Updating...'}
                </span>
              </span>
            )}
            {(currentStatus === 'waiting_capacity' || currentStatus === 'retry_scheduled') && memoryEnabled && (
              <span className="inline-flex items-center gap-1.5 text-xs text-amber-300/90">
                <Loader2 size={13} className="animate-spin shrink-0" />
                <span>
                  {currentStatus === 'waiting_capacity'
                    ? isArabic
                      ? 'بانتظار سعة المزود...'
                      : 'Waiting capacity...'
                    : isArabic
                    ? 'إعادة محاولة مجدولة...'
                    : 'Retry scheduled...'}
                </span>
              </span>
            )}
            {!memoryEnabled && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-[11px] font-medium text-amber-300 shrink-0">
                <Pause size={10} />
                <span>{isArabic ? 'متوقفة مؤقتاً' : 'Paused'}</span>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-muted active:scale-95 transition-all cursor-pointer shrink-0"
            aria-label={isArabic ? 'إغلاق' : 'Close'}
          >
            <X size={18} />
          </button>
        </div>

        {/* Top Language Switcher + Memory Controls */}
        <div className="px-6 pt-4 pb-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang('ar')}
              className={`px-4 py-2 rounded-xl bg-transparent border text-xs transition-all duration-150 active:bg-white/15 active:scale-95 touch-manipulation select-none cursor-pointer whitespace-nowrap ${
                lang === 'ar'
                  ? 'border-white/40 text-foreground font-semibold bg-white/[0.04] shadow-sm'
                  : 'border-border text-muted-foreground hover:text-foreground hover:border-white/25 font-medium'
              }`}
            >
              العربية
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`px-4 py-2 rounded-xl bg-transparent border text-xs transition-all duration-150 active:bg-white/15 active:scale-95 touch-manipulation select-none cursor-pointer whitespace-nowrap ${
                lang === 'en'
                  ? 'border-white/40 text-foreground font-semibold bg-white/[0.04] shadow-sm'
                  : 'border-border text-muted-foreground hover:text-foreground hover:border-white/25 font-medium'
              }`}
            >
              English
            </button>
          </div>

          <div className="flex items-center gap-2">
            {onSyncMemory && (
              <button
                type="button"
                disabled={isMutating || !memoryEnabled || isUpdating}
                onClick={handleSyncNow}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-medium text-muted-foreground hover:text-foreground hover:border-white/25 hover:bg-white/5 active:bg-white/15 active:text-white active:scale-95 transition-all duration-150 touch-manipulation select-none cursor-pointer disabled:opacity-50"
                title={isArabic ? 'تحليل المحادثات وتحديث الذاكرة الآن' : 'Analyze conversations & update memory now'}
              >
                <RefreshCw size={12} className={isUpdating || isSyncRequestActive ? 'animate-spin' : ''} />
                <span>{isArabic ? 'تحديث' : 'Sync'}</span>
              </button>
            )}

            {onToggleMemoryEnabled && (
              <button
                type="button"
                disabled={isMutating}
                onClick={handleTogglePause}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition-all duration-150 active:scale-95 touch-manipulation select-none cursor-pointer disabled:opacity-50 ${
                  memoryEnabled
                    ? 'border-border text-muted-foreground hover:text-foreground hover:border-white/25 hover:bg-white/5 active:bg-white/15 active:text-white'
                    : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 active:bg-emerald-500/30'
                }`}
              >
                {memoryEnabled ? <Pause size={12} /> : <Play size={12} />}
                <span>
                  {memoryEnabled
                    ? isArabic
                      ? 'إيقاف مؤقت'
                      : 'Pause'
                    : isArabic
                    ? 'استئناف'
                    : 'Resume'}
                </span>
              </button>
            )}

            {onClearMemory && (
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setConfirmClear((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-medium text-muted-foreground hover:text-rose-300 hover:border-rose-500/35 hover:bg-rose-500/10 active:bg-rose-500/20 active:scale-95 transition-all duration-150 touch-manipulation select-none cursor-pointer disabled:opacity-50"
              >
                <Trash2 size={12} />
                <span>{isArabic ? 'مسح' : 'Clear'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Sync Feedback Banner */}
        {syncFeedback && (
          <div
            className={`mx-6 mt-1.5 px-3.5 py-2 rounded-xl border flex items-center gap-2 text-xs animate-fade-in ${
              syncFeedback.tone === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : syncFeedback.tone === 'warn'
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                : syncFeedback.tone === 'error'
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                : 'border-white/15 bg-white/[0.04] text-foreground/90'
            }`}
          >
            {syncFeedback.tone === 'success' ? (
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
            ) : syncFeedback.tone === 'error' || syncFeedback.tone === 'warn' ? (
              <AlertCircle
                size={14}
                className={syncFeedback.tone === 'warn' ? 'text-amber-400 shrink-0' : 'text-rose-400 shrink-0'}
              />
            ) : (
              <Info size={14} className="text-muted-foreground shrink-0" />
            )}
            <span className="min-w-0 flex-1 break-words">{syncFeedback.message}</span>
          </div>
        )}

        {/* Inline Clear Confirmation */}
        {confirmClear && (
          <div className="mx-6 mt-1.5 px-3.5 py-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-rose-200">
              {isArabic
                ? 'هل تريد مسح ملف الذاكرة بالكامل؟ ستبقى جميع محادثاتك كما هي.'
                : 'Clear your entire memory dossier? Your saved chat history stays intact.'}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={isMutating}
                onClick={handleConfirmClear}
                className="px-2.5 py-1 rounded-lg bg-rose-500/25 border border-rose-500/40 text-rose-100 hover:bg-rose-500/35 active:bg-rose-500/45 active:scale-95 transition-all duration-150 touch-manipulation select-none font-medium cursor-pointer disabled:opacity-50"
              >
                {isArabic ? 'تأكيد المسح' : 'Confirm Clear'}
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setConfirmClear(false)}
                className="px-2.5 py-1 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-white/5 active:bg-white/15 active:text-white active:scale-95 transition-all duration-150 touch-manipulation select-none cursor-pointer"
              >
                {isArabic ? 'إلغاء' : 'Cancel'}
              </button>
            </div>
          </div>
        )}

        {/* Observable Status / Error Banner (Honest reporting) */}
        {(actionError ||
          ((currentStatus === 'error' ||
            currentStatus === 'waiting_capacity' ||
            currentStatus === 'retry_scheduled') &&
            (jobStatus?.lastError || settings?.lastError))) && (
          <div
            className={`mx-6 mt-1.5 px-3.5 py-2 rounded-xl border flex items-start gap-2 text-xs ${
              !actionError &&
              (currentStatus === 'waiting_capacity' || currentStatus === 'retry_scheduled')
                ? 'border-amber-500/25 bg-amber-500/10 text-amber-200'
                : 'border-rose-500/25 bg-rose-500/10 text-rose-200'
            }`}
          >
            <AlertCircle
              size={14}
              className={`shrink-0 mt-0.5 ${
                !actionError &&
                (currentStatus === 'waiting_capacity' || currentStatus === 'retry_scheduled')
                  ? 'text-amber-400'
                  : 'text-rose-400'
              }`}
            />
            <div className="min-w-0 flex-1 break-words">
              <span className="font-semibold">
                {actionError || currentStatus === 'error'
                  ? isArabic
                    ? 'تعذر إكمال التحديث الأخير: '
                    : 'Last memory update failed: '
                  : currentStatus === 'waiting_capacity'
                  ? isArabic
                    ? 'بانتظار توفر سعة لدى المزود: '
                    : 'Waiting for provider capacity: '
                  : isArabic
                  ? 'إعادة المحاولة مجدولة تلقائياً: '
                  : 'Automatic retry scheduled: '}
              </span>
              <span className="opacity-90">
                {actionError || jobStatus?.lastError || settings?.lastError}
              </span>
            </div>
          </div>
        )}

        {/* Strictly Read-Only Scrollable Dossier Viewport */}
        <div className="px-6 py-3 flex-1 min-h-0 flex flex-col gap-2.5 overflow-y-auto lorph-scroll-area custom-scrollbar">
          <div
            dir={isArabic ? 'rtl' : 'ltr'}
            className="min-h-[190px] max-h-[min(42dvh,360px)] overflow-y-auto overscroll-y-contain lorph-scroll-area custom-scrollbar bg-transparent border border-border rounded-xl p-4 sm:p-5 select-text"
          >
            {hasContent ? (
              <div className="text-sm leading-relaxed text-foreground [&_h2]:text-sm [&_h2]:font-semibold [&_h2]:text-foreground [&_h2]:mt-4 [&_h2:first-child]:mt-0 [&_h2]:mb-2 [&_p]:text-[13.5px] [&_p]:text-foreground/90 [&_p]:leading-relaxed [&_p]:mb-2.5 [&_p:last-child]:mb-0 [&_ul]:list-disc [&_ul]:ps-5 [&_ul]:space-y-1.5 [&_ul]:mb-3 [&_ul:last-child]:mb-0 [&_ol]:list-decimal [&_ol]:ps-5 [&_ol]:space-y-1.5 [&_ol]:mb-3 [&_li]:text-[13.5px] [&_li]:text-foreground/90 [&_li]:leading-relaxed">
                <MarkdownRenderer content={activeContent} enableAutoRtl={false} />
              </div>
            ) : (
              <div className="h-full min-h-[175px] flex flex-col items-center justify-center text-center px-4 py-6 gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-transparent border border-border flex items-center justify-center text-muted-foreground">
                  {isUpdating && memoryEnabled ? (
                    <Loader2 size={18} className="animate-spin" />
                  ) : (
                    <Brain size={18} />
                  )}
                </div>
                <p className="text-sm font-medium text-foreground">
                  {!memoryEnabled
                    ? isArabic
                      ? 'الذاكرة متوقفة مؤقتاً ولا توجد بيانات محفوظة'
                      : 'Memory is paused with no stored dossier'
                    : isUpdating
                    ? isArabic
                      ? 'جارٍ تحليل محادثاتك وبناء ملف الذاكرة بدقة...'
                      : 'Analyzing your conversations and building your memory dossier...'
                    : isArabic
                    ? 'لم تُبنَ الذاكرة بعد'
                    : 'No memory dossier built yet'}
                </p>
                <p className="text-xs text-muted-foreground max-w-sm leading-relaxed">
                  {isArabic
                    ? 'مع استمرار محادثاتك عبر مختلف النماذج والنوافذ، يقوم النموذج المختار بتحديث ملف تحليلي دقيق باللغتين العربية والإنجليزية ليكون مرجعاً دائماً لأي نموذج تختاره.'
                    : 'As you converse across sessions and models, your selected model distills a precise bilingual dossier here that serves as shared memory for every model you switch to.'}
                </p>
              </div>
            )}
          </div>

          {/* Privacy Mode Row (Default strict selected-provider only) */}
          {onToggleFallback && (
            <button
              type="button"
              disabled={isMutating}
              onClick={handleToggleFallback}
              className="w-full flex items-center justify-between gap-2.5 px-3.5 py-2 rounded-xl border border-border hover:border-white/25 hover:bg-white/[0.03] active:bg-white/[0.08] active:scale-[0.99] bg-transparent text-start transition-all duration-150 touch-manipulation select-none cursor-pointer disabled:opacity-50 shrink-0"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Shield size={13} className="text-muted-foreground shrink-0" />
                <span className="text-[11px] text-muted-foreground truncate">
                  {isArabic
                    ? 'السماح بنموذج بديل عند تعذر النموذج المختار في تحديث الذاكرة'
                    : 'Allow backup provider if selected model fails memory extraction'}
                </span>
              </div>
              <span
                className={`text-[11px] font-medium px-2 py-0.5 rounded-lg border shrink-0 ${
                  allowFallback
                    ? 'border-white/30 text-foreground bg-white/[0.06]'
                    : 'border-border text-muted-foreground'
                }`}
              >
                {allowFallback
                  ? isArabic
                    ? 'مسموح'
                    : 'Allowed'
                  : isArabic
                  ? 'مغلق'
                  : 'Off'}
              </span>
            </button>
          )}

          {/* Dedicated Memory Model Toggle & Live Composer Selector (Directly Below Fallback Row) */}
          {onUpdateMemoryModelSettings && (
            <div className="flex flex-col gap-2 shrink-0" ref={memoryModelMenuRef}>
              <button
                type="button"
                disabled={isMutating}
                onClick={handleToggleDedicatedModel}
                className="w-full flex items-center justify-between gap-2.5 px-3.5 py-2 rounded-xl border border-border hover:border-white/25 hover:bg-white/[0.03] active:bg-white/[0.08] active:scale-[0.99] bg-transparent text-start transition-all duration-150 touch-manipulation select-none cursor-pointer disabled:opacity-50"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Cpu size={13} className="text-muted-foreground shrink-0" />
                  <span className="text-[11px] text-muted-foreground truncate">
                    {isArabic
                      ? 'استخدام نموذج مخصص للذاكرة'
                      : 'Use a dedicated model for Memory'}
                  </span>
                </div>
                <span
                  className={`text-[11px] font-medium px-2 py-0.5 rounded-lg border shrink-0 ${
                    useDedicatedModel
                      ? 'border-white/30 text-foreground bg-white/[0.06]'
                      : 'border-border text-muted-foreground'
                  }`}
                >
                  {useDedicatedModel
                    ? isArabic
                      ? 'مفعّل'
                      : 'On'
                    : isArabic
                    ? 'مغلق'
                    : 'Off'}
                </span>
              </button>

              {useDedicatedModel && allModels.length > 0 && (
                <div className="relative">
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => setIsMemoryModelMenuOpen((prev) => !prev)}
                    className="w-full h-9 px-3.5 rounded-xl bg-background hover:bg-muted/70 active:bg-white/10 active:scale-[0.99] border border-border hover:border-white/25 text-xs font-medium text-foreground flex items-center justify-between gap-2 transition-all duration-150 touch-manipulation select-none cursor-pointer disabled:opacity-50"
                  >
                    <span dir="ltr" className="truncate [unicode-bidi:isolate]">
                      {selectedDedicatedObj ? selectedDedicatedObj.name : dedicatedModelId}
                    </span>
                    <ChevronDown
                      size={13}
                      className={`text-muted-foreground shrink-0 transition-transform duration-150 ${
                        isMemoryModelMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isMemoryModelMenuOpen && (
                    <div
                      dir={isArabic ? 'rtl' : 'ltr'}
                      className="absolute bottom-full mb-1.5 inset-x-0 max-h-52 overflow-y-auto bg-popover/95 backdrop-blur-xl border border-border rounded-2xl shadow-2xl z-30 p-1 flex flex-col gap-0.5 custom-scrollbar animate-fade-in"
                    >
                      {allModels.map((model) => {
                        const isSelected = (dedicatedModelId || selectedDedicatedObj?.id) === model.id;
                        return (
                          <button
                            key={model.id}
                            type="button"
                            onClick={() => handleSelectDedicatedModel(model.id)}
                            className={`text-start px-3 py-2 rounded-lg text-xs transition-all duration-150 active:bg-white/15 active:text-white active:scale-[0.98] touch-manipulation select-none flex items-center justify-between cursor-pointer ${
                              isSelected
                                ? 'bg-accent text-accent-foreground'
                                : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span dir="ltr" className="truncate [unicode-bidi:isolate]">
                                {model.name}
                              </span>
                              {model.isCustom && (
                                <span className="text-[10px] bg-white/10 text-foreground px-1.5 py-0.5 rounded font-mono shrink-0">
                                  {isArabic ? 'مخصص' : 'Custom'}
                                </span>
                              )}
                            </div>
                            {isSelected && <Check size={13} className="text-foreground shrink-0 ms-2" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-border shrink-0">
          <div
            dir={isArabic ? 'rtl' : 'ltr'}
            className="text-xs text-muted-foreground tabular-nums truncate"
          >
            {hasContent && memory.version > 0 ? (
              isArabic ? (
                <span>
                  آخر تحديث: {formatRelativeTime(memory.updatedAt, 'ar')} ·{' '}
                  {memory.insightsCount} معلومة عبر {memory.totalSessionsAnalyzed} محادثات
                </span>
              ) : (
                <span>
                  Updated {formatRelativeTime(memory.updatedAt, 'en')} ·{' '}
                  {memory.insightsCount} insights across {memory.totalSessionsAnalyzed} sessions
                </span>
              )
            ) : (
              <span>
                {isArabic ? 'مرجع مشترك لجميع النماذج' : 'Shared reference across all models'}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold bg-white text-black hover:bg-white/90 active:bg-white/80 active:scale-95 rounded-xl shadow-sm transition-all cursor-pointer shrink-0"
          >
            {isArabic ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};

