import React, { useState } from 'react';
import { Loader2, CheckCircle2, Circle, ChevronDown, ChevronRight, ChevronLeft } from 'lucide-react';
import { ProgressEvent } from '../types';
import { useLanguage } from '../i18n/LanguageContext';
import { localizeResearchStepTitle } from '../i18n/translations';

interface ProgressWidgetProps {
  events: ProgressEvent[];
}

export const ProgressWidget: React.FC<ProgressWidgetProps> = ({ events }) => {
  const { lang, isRtl, t } = useLanguage();
  const [isExpanded, setIsExpanded] = useState(false);
  
  if (!events || events.length === 0) return null;

  // Group events by step, keeping only the latest event for each step
  const latestEventsByStep = events.reduce((acc, event) => {
    acc[event.step] = event;
    return acc;
  }, {} as Record<string, ProgressEvent>);

  const displayEvents = Object.values(latestEventsByStep);
  const isAllDone = displayEvents.every(e => e.status === 'done') && displayEvents.length >= 4;

  if (isAllDone && !isExpanded) {
    return (
      <button 
        type="button"
        onClick={() => setIsExpanded(true)}
        className="flex items-center gap-2 my-4 p-3 bg-muted/30 border border-border rounded-xl text-foreground text-sm font-medium hover:bg-muted/50 active:bg-white/10 active:scale-[0.99] transition-all duration-150 touch-manipulation select-none w-full text-start animate-fade-in cursor-pointer"
      >
        <CheckCircle2 size={18} className="text-emerald-500 shrink-0" />
        <span>{t.research.progressCompleted}</span>
        {isRtl ? (
          <ChevronLeft size={16} className="ms-auto text-muted-foreground" />
        ) : (
          <ChevronRight size={16} className="ms-auto text-muted-foreground" />
        )}
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-3 my-4 p-4 bg-secondary/30 border border-border rounded-xl animate-fade-in">
      {isAllDone ? (
        <button 
          type="button"
          onClick={() => setIsExpanded(false)}
          className="flex items-center gap-2 mb-1 pb-3 border-b border-border w-full text-start font-medium hover:opacity-80 active:opacity-70 transition-all duration-150 touch-manipulation select-none text-sm cursor-pointer"
        >
          <CheckCircle2 size={18} className="text-emerald-500 shrink-0" />
          <span>{t.research.progressCompleted}</span>
          <ChevronDown size={16} className="ms-auto text-muted-foreground" />
        </button>
      ) : (
        <div className="text-sm font-medium text-foreground mb-2 flex items-center gap-2">
          <Loader2 size={16} className="animate-spin text-primary shrink-0" />
          <span>{t.research.progressInProgress}</span>
        </div>
      )}
      <div className="flex flex-col gap-3">
        {displayEvents.map((event, idx) => (
          <div key={idx} className="flex items-start gap-3 text-sm">
            <div className="mt-0.5 flex-shrink-0">
              {event.status === 'done' ? (
                <CheckCircle2 size={16} className="text-emerald-500" />
              ) : event.status === 'active' ? (
                <Loader2 size={16} className="animate-spin text-blue-500" />
              ) : (
                <Circle size={16} className="text-muted-foreground" />
              )}
            </div>
            <div className="flex flex-col min-w-0">
              <span dir="auto" className={`font-medium text-start ${event.status === 'active' ? 'text-foreground' : 'text-muted-foreground'}`}>
                {localizeResearchStepTitle(event.message, lang)}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
