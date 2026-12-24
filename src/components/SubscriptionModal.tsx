import React from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, ArrowLeft, Plus, Check } from 'lucide-react';
import { SubscriptionProviderBrand } from '../subscriptionDetection';
import { useLanguage } from '../i18n/LanguageContext';

interface SubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  errorMessage: string;
  unaddedSuggestedModels: string[];
  alreadyAddedSuggestedModels?: string[];
  currentModelId: string;
  providerBrand?: SubscriptionProviderBrand;
  onSelectModel: (modelId: string) => void;
}

export const SubscriptionModal: React.FC<SubscriptionModalProps> = ({
  isOpen,
  onClose,
  unaddedSuggestedModels,
  alreadyAddedSuggestedModels = [],
  currentModelId,
  providerBrand = 'ollama',
  onSelectModel
}) => {
  const { dir, isRtl, t } = useLanguage();

  if (!isOpen) return null;

  const isGemini = providerBrand === 'gemini';
  const providerTitle = isGemini
    ? t.subscriptionModal.geminiTitle
    : providerBrand === 'ollama'
    ? t.subscriptionModal.ollamaTitle
    : t.subscriptionModal.genericTitle;
  const upgradeHref = isGemini ? 'https://aistudio.google.com/app/plan' : 'https://ollama.com/plans';
  const upgradeLabel = isGemini ? t.subscriptionModal.geminiUpgrade : t.subscriptionModal.ollamaUpgrade;
  const providerSourceLabel = isGemini ? t.subscriptionModal.geminiSource : t.subscriptionModal.ollamaSource;
  const DirectionalArrow = isRtl ? ArrowLeft : ArrowRight;

  const handleApplyModel = (modelId: string) => {
    onSelectModel(modelId);
    onClose();
  };

  return createPortal(
    <div 
      dir={dir}
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      <div 
        className="bg-card border border-border w-full max-w-md rounded-2xl shadow-2xl overflow-hidden p-4 sm:p-6 text-center animate-fade-in-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Lock Icon */}
        <div className="mx-auto w-16 h-16 bg-white/5 text-foreground border border-white/15 rounded-full flex items-center justify-center mb-4">
          <svg 
            xmlns="http://www.w3.org/2000/svg" 
            width="28" 
            height="28" 
            viewBox="0 0 24 24" 
            fill="none" 
            stroke="currentColor" 
            strokeWidth="2" 
            strokeLinecap="round" 
            strokeLinejoin="round"
          >
            <rect width="18" height="11" x="3" y="11" rx="2" ry="2"/>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
          </svg>
        </div>

        <h3 className="text-xl font-bold mb-2 text-foreground">{providerTitle}</h3>
        <p className="text-muted-foreground text-sm mb-4 leading-relaxed">
          {isGemini ? (
            <>
              {t.subscriptionModal.geminiBodyBefore}
              <code dir="ltr" className="text-foreground font-mono text-xs">{currentModelId}</code>
              {t.subscriptionModal.geminiBodyAfter}
            </>
          ) : (
            <>
              {t.subscriptionModal.ollamaBodyBefore}
              <code dir="ltr" className="text-foreground font-mono text-xs">{currentModelId}</code>
              {t.subscriptionModal.ollamaBodyAfter}
            </>
          )}
        </p>

        {/* Unadded Suggested Free Models */}
        {unaddedSuggestedModels.length > 0 && (
          <div className="mb-5 space-y-2 text-start">
            <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
              <span className="font-medium text-foreground/90">{t.subscriptionModal.suggestedFreeAlt}:</span>
              <span className="text-[10px] font-mono text-muted-foreground border border-white/20 px-1.5 py-0.5 rounded">{t.subscriptionModal.freePlan}</span>
            </div>

            <div className="flex flex-col gap-2">
              {unaddedSuggestedModels.map((modelName) => (
                <div
                  key={modelName}
                  className="p-3 bg-transparent border border-border rounded-xl flex items-center justify-between gap-2 hover:border-border/80 transition-colors"
                >
                  <div className="min-w-0 pe-2 text-start">
                    <div className="text-xs font-mono font-medium text-foreground truncate">
                      <span dir="ltr" className="inline-block [unicode-bidi:isolate]">{modelName}</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {providerSourceLabel}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleApplyModel(modelName)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-transparent border border-border hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 text-foreground text-xs font-semibold rounded-lg transition-all duration-150 touch-manipulation select-none shrink-0 cursor-pointer"
                  >
                    <Plus size={14} />
                    <span>{t.subscriptionModal.addAndSwitch}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* If suggested model is already added in the list */}
        {unaddedSuggestedModels.length === 0 && alreadyAddedSuggestedModels.length > 0 && (
          <div className="mb-5 space-y-2 text-start">
            <div className="flex items-center justify-between text-xs text-muted-foreground px-1 mb-1">
              <span className="text-[11px] text-muted-foreground font-medium">{t.subscriptionModal.suggestedFreeAlt}</span>
              <span className="text-[10px] font-mono text-muted-foreground border border-white/20 px-1.5 py-0.5 rounded">{t.subscriptionModal.freePlan}</span>
            </div>

            <div className="text-xs px-1 flex items-center gap-1.5 font-medium text-white mb-1">
              <Check size={14} className="text-emerald-400 shrink-0" />
              <span>{t.subscriptionModal.availableInList}</span>
            </div>
            <div className="flex flex-col gap-2">
              {alreadyAddedSuggestedModels.map((modelName) => (
                <div
                  key={modelName}
                  className="p-3 bg-transparent border border-border rounded-xl flex items-center justify-between gap-2 hover:border-border/80 transition-colors"
                >
                  <div className="min-w-0 pe-2 text-start">
                    <div className="text-xs font-mono font-medium text-foreground truncate">
                      <span dir="ltr" className="inline-block [unicode-bidi:isolate]">{modelName}</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                      <span className="text-foreground/80 font-medium">{providerSourceLabel}</span>
                      <span>·</span>
                      <span>{t.subscriptionModal.readyToSwitch}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleApplyModel(modelName)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-transparent border border-border hover:bg-white/10 active:bg-white/20 active:text-white active:scale-95 text-foreground text-xs font-semibold rounded-lg transition-all duration-150 touch-manipulation select-none shrink-0 cursor-pointer"
                  >
                    <span>{t.subscriptionModal.switchNow}</span>
                    <DirectionalArrow size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Buttons / Actions */}
        <div className="flex flex-col gap-3">
          <a
            href={upgradeHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="w-full inline-flex items-center justify-center gap-2 bg-white text-black font-semibold rounded-xl px-4 py-3 hover:bg-white/90 transition-all shadow-[0_0_15px_rgba(255,255,255,0.1)] hover:scale-[1.02]"
          >
            <span>{upgradeLabel}</span>
            <DirectionalArrow size={18} />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="w-full text-muted-foreground hover:text-foreground active:text-white active:bg-white/10 active:scale-[0.98] rounded-xl font-medium py-2 text-sm transition-all duration-150 touch-manipulation select-none cursor-pointer"
          >
            {t.subscriptionModal.maybeLater}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
