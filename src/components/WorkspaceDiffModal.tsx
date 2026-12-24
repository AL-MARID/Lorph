import React, { useState } from 'react';
import { X, RotateCcw, FileDiff, Loader2, CheckCircle2, WrapText } from 'lucide-react';
import type { WorkspaceDiffEntry } from '../types';
import { useLanguage } from '../i18n/LanguageContext';

interface WorkspaceDiffModalProps {
  isOpen: boolean;
  onClose: () => void;
  diffs: WorkspaceDiffEntry[];
  runId: string;
  onRollback?: () => Promise<{ ok: boolean; restored: string[]; errors: string[] }>;
}

export const WorkspaceDiffModal: React.FC<WorkspaceDiffModalProps> = ({
  isOpen,
  onClose,
  diffs,
  onRollback,
}) => {
  const { t, dir } = useLanguage();
  const [confirmRollback, setConfirmRollback] = useState(false);
  const [rollingBack, setRollingBack] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [wrapLines, setWrapLines] = useState(true);

  if (!isOpen) return null;

  const handleRollback = async () => {
    if (!onRollback) return;
    setRollingBack(true);
    setFeedback(null);
    try {
      const res = await onRollback();
      setConfirmRollback(false);
      setFeedback({
        ok: res.ok,
        text: res.ok
          ? t.agent.rollbackSuccess(res.restored.length)
          : res.errors.join(', ') || 'Rollback failed',
      });
    } catch (e: any) {
      setFeedback({ ok: false, text: e?.message || 'Rollback failed' });
    } finally {
      setRollingBack(false);
    }
  };

  return (
    <div dir={dir} className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
      <div className="bg-card text-card-foreground border border-border w-full max-w-4xl max-h-[88vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <FileDiff size={17} className="text-foreground shrink-0" />
            <h3 className="text-sm sm:text-base font-semibold text-foreground truncate">
              {t.agent.diffModalTitle}
            </h3>
            <span className="text-xs font-mono tabular-nums text-muted-foreground">
              · {diffs.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setWrapLines((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] cursor-pointer transition-colors ${
                wrapLines
                  ? 'border-white/30 bg-white/10 text-foreground'
                  : 'border-border text-muted-foreground hover:text-foreground hover:bg-white/5'
              }`}
              title={t.agent.fileViewerWrapLines}
            >
              <WrapText size={13} />
              <span className="hidden sm:inline">{t.agent.fileViewerWrapLines}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.common.close}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X size={17} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-5 space-y-4">
          {feedback && (
            <div
              className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center gap-2 ${
                feedback.ok
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
              }`}
            >
              <CheckCircle2 size={14} className="shrink-0" />
              <span>{feedback.text}</span>
            </div>
          )}

          {diffs.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-10">{t.agent.noDiffsYet}</p>
          ) : (
            diffs.map((entry, idx) => (
              <div key={`${entry.path}-${idx}`} className="border border-border rounded-xl overflow-hidden">
                <div className="px-3.5 py-2 border-b border-border/80 bg-white/[0.02] flex items-center justify-between gap-2 flex-wrap">
                  <code dir="ltr" className="text-xs font-mono text-foreground break-all">
                    {entry.path}
                  </code>
                  <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
                    <span className="text-muted-foreground">{entry.action}</span>
                    <span className="text-emerald-400">+{entry.additions}</span>
                    <span className="text-rose-400">-{entry.deletions}</span>
                  </div>
                </div>
                <pre
                  dir="ltr"
                  className={`p-3 text-[11px] font-mono bg-black/35 max-h-80 custom-scrollbar ${
                    wrapLines
                      ? 'whitespace-pre-wrap [overflow-wrap:anywhere] break-words overflow-y-auto overflow-x-hidden'
                      : 'overflow-auto whitespace-pre'
                  }`}
                >
                  {entry.diff.split('\n').map((line, lIdx) => {
                    const cls =
                      line.startsWith('+') && !line.startsWith('+++')
                        ? 'text-emerald-300 bg-emerald-500/[0.08] px-1.5 -mx-1.5 rounded-xs'
                        : line.startsWith('-') && !line.startsWith('---')
                        ? 'text-rose-300 bg-rose-500/[0.09] px-1.5 -mx-1.5 rounded-xs'
                        : line.startsWith('@@')
                        ? 'text-sky-400 bg-sky-500/[0.06] px-1.5 -mx-1.5 rounded-xs'
                        : 'text-muted-foreground';
                    return (
                      <div key={lIdx} className={cls}>
                        {line || ' '}
                      </div>
                    );
                  })}
                </pre>
              </div>
            ))
          )}
        </div>

        <div className="px-5 py-3 border-t border-border flex items-center justify-between gap-3 flex-wrap">
          <div>
            {onRollback && diffs.length > 0 && (
              confirmRollback ? (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs text-amber-300">{t.agent.rollbackConfirm}</span>
                  <button
                    type="button"
                    disabled={rollingBack}
                    onClick={handleRollback}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500 text-white hover:bg-rose-600 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {rollingBack && <Loader2 size={12} className="animate-spin" />}
                    <span>{t.agent.rollbackBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRollback(false)}
                    className="px-2.5 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmRollback(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border hover:border-amber-500/40 hover:bg-amber-500/10 text-xs font-medium text-amber-300 transition-colors cursor-pointer"
                >
                  <RotateCcw size={13} />
                  <span>{t.agent.rollbackBtn}</span>
                </button>
              )
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl border border-border hover:bg-white/10 text-xs font-medium text-foreground cursor-pointer"
          >
            {t.common.close}
          </button>
        </div>
      </div>
    </div>
  );
};
