import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FolderGit2, X } from 'lucide-react';
import { AgentEnvironmentSettings } from './AgentEnvironmentSettings';
import { useLanguage } from '../i18n/LanguageContext';

interface WorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onChanged?: () => void;
  onOpenFsBrowser?: () => void;
}

export const WorkspaceModal: React.FC<WorkspaceModalProps> = ({
  isOpen,
  onClose,
  onChanged,
  onOpenFsBrowser,
}) => {
  const { t, dir } = useLanguage();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      dir={dir}
      onClick={onClose}
      className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-sm animate-fade-in"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.agent.tabWorkspaces}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[86dvh] bg-card border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-border shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-secondary border border-border flex items-center justify-center shrink-0">
              <FolderGit2 size={16} className="text-foreground" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-foreground truncate">
                {t.agent.tabWorkspaces}
              </h3>
              <p className="text-[11px] text-muted-foreground truncate">
                {t.agent.workspacesSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="w-8 h-8 rounded-xl bg-transparent hover:bg-white/10 active:bg-white/15 active:scale-95 text-muted-foreground hover:text-foreground flex items-center justify-center transition-all cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-5">
          <AgentEnvironmentSettings
            section="workspaces"
            onChanged={onChanged}
            onOpenFsBrowser={onOpenFsBrowser}
          />
        </div>

        <div className="flex items-center justify-end px-5 py-3 border-t border-border shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-medium border border-border bg-transparent hover:bg-white/10 text-foreground rounded-xl transition-colors cursor-pointer"
          >
            {t.common.done}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
