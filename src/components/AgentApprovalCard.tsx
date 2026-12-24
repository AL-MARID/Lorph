import React, { useState } from 'react';
import { ShieldAlert, Terminal, FolderOutput, Check, X, Loader2 } from 'lucide-react';
import type { AgentApprovalRememberScope, AgentApprovalRequest, ToolRiskTier } from '../types';
import { useLanguage } from '../i18n/LanguageContext';
import { getSmartInputDir } from '../i18n/translations';

interface AgentApprovalCardProps {
  approval: AgentApprovalRequest;
  onDecision: (
    approvalId: string,
    decision: 'approved' | 'denied',
    expectedHash: string,
    note?: string,
    rememberScope?: AgentApprovalRememberScope
  ) => Promise<unknown>;
}

export const AgentApprovalCard: React.FC<AgentApprovalCardProps> = ({ approval, onDecision }) => {
  const { t, dir } = useLanguage();
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState<'approved' | 'approved_remember' | 'denied' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const handleAction = async (
    decision: 'approved' | 'denied',
    rememberScope?: AgentApprovalRememberScope
  ) => {
    setErrorMsg('');
    setSubmitting(
      decision === 'denied'
        ? 'denied'
        : rememberScope && rememberScope !== 'once'
        ? 'approved_remember'
        : 'approved'
    );
    try {
      await onDecision(
        approval.id,
        decision,
        approval.requestHash,
        note.trim() || undefined,
        rememberScope
      );
    } catch (e: any) {
      setErrorMsg(e?.message || 'Approval request failed');
      setSubmitting(null);
    }
  };

  const getTierLabel = (tier: ToolRiskTier): string => {
    switch (tier) {
      case 'elevated_exec':
        return t.agent.tierElevatedExec;
      case 'external_write':
        return t.agent.tierExternalWrite;
      case 'workspace_write':
        return t.agent.tierWorkspaceWrite;
      default:
        return tier;
    }
  };

  const isDeleteApproval =
    approval.toolName === 'fs_delete' ||
    approval.toolName === 'workspace_delete_path' ||
    /\b(?:rm|rmdir|unlink|shred|git\s+clean|git\s+reset\s+--hard)\b/i.test(
      `${approval.elevatedCommand || ''} ${approval.argsSummary || ''} ${approval.reason || ''}`
    );
  const isElevated = approval.riskTier === 'elevated_exec';
  const isExternalWrite = approval.riskTier === 'external_write';

  const cardTheme = isElevated || isDeleteApproval
    ? 'border-rose-500/45 bg-transparent'
    : isExternalWrite
    ? 'border-amber-500/45 bg-transparent'
    : 'border-amber-500/35 bg-transparent';

  const iconColor = isElevated || isDeleteApproval ? 'text-rose-400' : 'text-amber-400';

  return (
    <div dir={dir} className={`border rounded-xl p-4 space-y-3 ${cardTheme}`}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          {isElevated ? (
            <Terminal size={16} className={`${iconColor} shrink-0`} />
          ) : isExternalWrite ? (
            <FolderOutput size={16} className={`${iconColor} shrink-0`} />
          ) : (
            <ShieldAlert size={16} className={`${iconColor} shrink-0`} />
          )}
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-semibold text-foreground">
              {t.agent.approvalRequiredTitle}
            </div>
            <div className={`text-[11px] font-medium ${iconColor}`}>
              {getTierLabel(approval.riskTier)}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono text-muted-foreground">
          <span dir="ltr" className="text-foreground font-semibold">
            {approval.toolName}
          </span>
        </div>
      </div>

      {approval.reason && (
        <p dir="auto" className="text-xs text-foreground/90 leading-relaxed text-start">
          {approval.reason}
        </p>
      )}

      {isElevated && (
        <div className="space-y-2">
          {approval.elevatedCommand && (
            <pre
              dir="ltr"
              className="text-xs font-mono bg-transparent border border-rose-500/35 rounded-lg p-2.5 whitespace-pre-wrap [overflow-wrap:anywhere] break-words text-rose-200"
            >
              {approval.elevatedCommand}
            </pre>
          )}
          <p className="text-[11px] text-rose-300/90 leading-relaxed">
            {t.agent.elevatedAuthHint}
          </p>
        </div>
      )}

      {approval.targetPaths && approval.targetPaths.length > 0 && (
        <div className="text-xs text-muted-foreground flex items-start gap-2 flex-wrap">
          <span className="shrink-0">{t.agent.targetPathsLabel}</span>
          <span dir="ltr" className="font-mono text-foreground break-all">
            {approval.targetPaths.join(', ')}
          </span>
        </div>
      )}

      {approval.argsSummary && !isElevated && (
        <pre
          dir="ltr"
          className="text-[11px] font-mono bg-transparent border border-border rounded-lg p-2.5 whitespace-pre-wrap [overflow-wrap:anywhere] break-words overflow-y-auto text-foreground/90 max-h-36 custom-scrollbar"
        >
          {approval.argsSummary}
        </pre>
      )}

      {approval.diffPreview && (
        <div className="space-y-1">
          <div className="text-[11px] font-medium text-muted-foreground">
            {t.agent.diffPreviewLabel}
          </div>
          <pre
            dir="ltr"
            className="text-[11px] font-mono bg-transparent border border-border rounded-lg p-2.5 whitespace-pre-wrap [overflow-wrap:anywhere] break-words overflow-y-auto max-h-52 custom-scrollbar"
          >
            {approval.diffPreview.split('\n').map((line, i) => {
              const lineClass =
                line.startsWith('+') && !line.startsWith('+++')
                  ? 'text-emerald-300 bg-emerald-500/[0.08] px-1 -mx-1 rounded-xs'
                  : line.startsWith('-') && !line.startsWith('---')
                  ? 'text-rose-300 bg-rose-500/[0.09] px-1 -mx-1 rounded-xs'
                  : line.startsWith('@@')
                  ? 'text-sky-400 bg-sky-500/[0.06] px-1 -mx-1 rounded-xs'
                  : 'text-muted-foreground';
              return (
                <div key={i} className={lineClass}>
                  {line || ' '}
                </div>
              );
            })}
          </pre>
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
        <input
          type="text"
          dir={getSmartInputDir(note, dir)}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t.agent.approvalNotePlaceholder}
          disabled={Boolean(submitting)}
          className="flex-1 bg-transparent border border-border rounded-lg px-3 py-1.5 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-ring"
        />
        <div className="flex items-center gap-2 shrink-0 justify-end flex-wrap">
          <button
            type="button"
            disabled={Boolean(submitting)}
            onClick={() => handleAction('denied')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border hover:border-rose-500/40 hover:bg-rose-500/10 text-xs font-medium text-rose-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {submitting === 'denied' ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <X size={13} />
            )}
            <span>{t.agent.denyBtn}</span>
          </button>
          {!isElevated && (
            <button
              type="button"
              disabled={Boolean(submitting)}
              onClick={() =>
                handleAction('approved', isExternalWrite ? 'path' : 'run_workspace')
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border hover:bg-white/10 text-xs font-medium text-foreground transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {submitting === 'approved_remember' ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Check size={13} />
              )}
              <span>
                {isExternalWrite
                  ? t.agent.approveRememberFolderBtn
                  : t.agent.approveRememberRunBtn}
              </span>
            </button>
          )}
          <button
            type="button"
            disabled={Boolean(submitting)}
            onClick={() => handleAction('approved', 'once')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white text-black hover:bg-white/90 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {submitting === 'approved' ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Check size={13} />
            )}
            <span>{t.agent.approveBtn}</span>
          </button>
        </div>
      </div>

      {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}
    </div>
  );
};
