import React, { useState } from 'react';
import { Terminal, ChevronDown, ChevronRight, ChevronLeft, AlertTriangle, CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import type { AgentTerminalLog } from '../types';
import { useLanguage } from '../i18n/LanguageContext';

interface AgentTerminalPanelProps {
  terminals: AgentTerminalLog[];
}

export const AgentTerminalPanel: React.FC<AgentTerminalPanelProps> = ({ terminals }) => {
  const { t, isRtl } = useLanguage();
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  if (!terminals || terminals.length === 0) return null;

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  return (
    <div className="space-y-2">
      {terminals.map((term) => {
        const isOpen = expandedIds[term.id] ?? (term.status === 'running' || term.status === 'failed' || term.status === 'disabled');
        const statusColor =
          term.status === 'completed'
            ? 'text-emerald-400'
            : term.status === 'running'
            ? 'text-sky-400'
            : term.status === 'disabled'
            ? 'text-amber-400'
            : 'text-rose-400';

        return (
          <div key={term.id} className="border border-border rounded-xl bg-transparent overflow-hidden">
            <button
              type="button"
              onClick={() => toggleExpand(term.id)}
              className="w-full px-3.5 py-2 flex items-center justify-between gap-2 hover:bg-white/[0.03] transition-colors cursor-pointer text-start"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {term.status === 'running' ? (
                  <Loader2 size={13} className="animate-spin text-sky-400 shrink-0" />
                ) : term.status === 'completed' ? (
                  <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
                ) : term.status === 'disabled' ? (
                  <AlertTriangle size={13} className="text-amber-400 shrink-0" />
                ) : (
                  <XCircle size={13} className="text-rose-400 shrink-0" />
                )}
                <Terminal size={13} className="text-muted-foreground shrink-0" />
                <code dir="ltr" className="text-xs font-mono text-foreground truncate [unicode-bidi:isolate]">
                  {term.command}
                </code>
              </div>

              <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums shrink-0">
                <span className={statusColor}>{term.status}</span>
                {term.exitCode !== null && (
                  <>
                    <span className="text-muted-foreground/40" aria-hidden="true">·</span>
                    <span className="text-muted-foreground">
                      {t.agent.exitCodeLabel} {term.exitCode}
                    </span>
                  </>
                )}
                <span className="text-muted-foreground/40" aria-hidden="true">·</span>
                <span className="text-muted-foreground">{Math.round(term.durationMs)}ms</span>
                {isOpen ? (
                  <ChevronDown size={13} className="text-muted-foreground" />
                ) : isRtl ? (
                  <ChevronLeft size={13} className="text-muted-foreground" />
                ) : (
                  <ChevronRight size={13} className="text-muted-foreground" />
                )}
              </div>
            </button>

            {isOpen && (
              <div className="border-t border-border/70 p-3 space-y-2 bg-transparent">
                <div dir="ltr" className="text-[11px] font-mono text-muted-foreground truncate">
                  cwd: {term.cwd}
                </div>
                {term.stdout && (
                  <pre dir="ltr" className="text-[11px] font-mono text-foreground/90 whitespace-pre-wrap [overflow-wrap:anywhere] break-words max-h-56 overflow-y-auto custom-scrollbar">
                    {term.stdout}
                  </pre>
                )}
                {term.stderr && (
                  <pre dir="ltr" className="text-[11px] font-mono text-rose-300/90 whitespace-pre-wrap [overflow-wrap:anywhere] break-words max-h-40 overflow-y-auto custom-scrollbar">
                    {term.stderr}
                  </pre>
                )}
                {term.truncated && term.artifactPath && (
                  <div className="text-[11px] text-amber-300/90 font-mono">
                    {t.agent.artifactSavedLabel} {term.artifactPath}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
