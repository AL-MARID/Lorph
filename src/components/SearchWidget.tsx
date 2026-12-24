import React, { useState } from 'react';
import { SearchResult } from '../types';
import { PlayCircle, Play, FileText, Check, ChevronDown, ChevronUp, Search } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { formatResultsCount } from '../i18n/translations';

interface SearchWidgetProps {
  results?: SearchResult[];
  isLoading?: boolean;
  query?: string;
}

export const SearchWidget: React.FC<SearchWidgetProps> = ({ results, isLoading, query }) => {
  const { lang, t } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const [isWidgetOpen, setIsWidgetOpen] = useState(true);

  // Loading Skeleton
  if (isLoading) {
    return (
      <div className="w-full max-w-3xl my-6 animate-pulse">
         <div className="h-14 w-full bg-muted/50 rounded-2xl mb-4 border border-border" />
         <div className="grid grid-cols-2 gap-2 mb-4">
            <div className="aspect-video bg-muted/50 rounded-lg border border-border" />
            <div className="aspect-video bg-muted/50 rounded-lg border border-border" />
         </div>
      </div>
    );
  }

  if (!results || results.length === 0) return null;

  const visuals = results.filter(r => r.type === 'video' || r.type === 'image' || r.imageUrl);
  const visualGrid = visuals.slice(0, 4);
  const textResults = results.filter(r => !visualGrid.includes(r));
  
  // Show 3 items initially so the 4th spot is taken by "View More" in a 2x2 grid
  const initialCount = 3;
  
  const visibleTextCount = expanded ? textResults.length : initialCount;
  const displayText = textResults.slice(0, visibleTextCount);
  const hiddenCount = textResults.length - initialCount;

  // Get unique sources for the header icons (Top 3)
  const uniqueSources = Array.from(new Set(results.map(r => r.source))).slice(0, 3);

  return (
    <div className="my-6 w-full max-w-3xl font-sans select-none">
      
      {/* 1. Header Bar - Transparent, No button background by default */}
      <div 
        className="w-full flex items-center justify-between gap-2 p-2 ps-2 border border-border rounded-2xl mb-3 bg-transparent hover:bg-muted/50 transition-colors cursor-pointer group"
        onClick={() => setIsWidgetOpen(!isWidgetOpen)}
      >
        
        {/* Start: Icon + Text */}
        <div className="flex items-center gap-2.5 overflow-hidden flex-1 min-w-0 ps-1">
          <Search size={17} className="text-muted-foreground flex-shrink-0" />
          <span dir="auto" className="text-sm sm:text-[15px] text-foreground font-normal truncate">{query}</span>
        </div>
        
        {/* End: Stats + Icons + Toggle */}
        <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0 pe-1">
             
             {/* Results Count */}
             <div className="flex items-center gap-1.5 text-xs font-medium shrink-0">
                <Check size={14} className="text-emerald-500" strokeWidth={3} />
                <span className="text-muted-foreground whitespace-nowrap">{formatResultsCount(results.length, lang)}</span>
             </div>

             {/* Favicon Stack */}
             <div className="hidden sm:flex items-center -space-x-2 rtl:space-x-reverse me-1 shrink-0">
                {uniqueSources.map((source, idx) => (
                    <div key={idx} className="w-6 h-6 rounded-full bg-secondary border border-border flex items-center justify-center overflow-hidden relative z-[10] shadow-sm">
                        <img 
                            src={`https://www.google.com/s2/favicons?domain=${source}&sz=32`}
                            alt=""
                            className="w-3.5 h-3.5 opacity-90"
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                        />
                    </div>
                ))}
             </div>

             {/* Toggle Chevron */}
             <div className="h-8 w-8 flex items-center justify-center text-muted-foreground group-hover:text-foreground transition-colors rounded-lg group-hover:bg-muted">
                 {isWidgetOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
             </div>
        </div>
      </div>

      {isWidgetOpen && (
        <div className="animate-fade-in space-y-4 px-0.5">
          
          {/* 2. Visuals Grid */}
          {visualGrid.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {visualGrid.map((item, idx) => (
                <a
                  key={`vis-${idx}`}
                  href={item.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group relative aspect-video bg-secondary rounded-xl overflow-hidden border border-border hover:border-ring transition-all"
                >
                  {item.imageUrl ? (
                    <img 
                      src={item.imageUrl} 
                      alt="" 
                      className="w-full h-full object-cover opacity-70 group-hover:opacity-100 transition-opacity duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-secondary">
                       <PlayCircle size={32} className="text-muted-foreground/50 group-hover:text-muted-foreground transition-colors mb-2" />
                    </div>
                  )}
                  
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent opacity-90" />
                  <div className="absolute bottom-0 left-0 right-0 p-3">
                     <p dir="auto" className="text-[11px] font-medium text-foreground/80 line-clamp-1 group-hover:text-foreground text-start">
                        {item.title}
                     </p>
                  </div>
                </a>
              ))}
            </div>
          )}

          {/* 3. Sources Header Pill */}
          <div className="flex items-center mt-3 mb-2">
             <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-secondary rounded-full text-foreground/80">
                 <FileText size={14} className="text-muted-foreground" />
                 <span className="text-xs font-medium">{t.searchWidget.sources}</span>
             </div>
          </div>

          {/* 4. Sources Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {displayText.map((item, i) => (
              <a
                key={i}
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col justify-between p-3 rounded-xl bg-card border border-border hover:bg-accent hover:border-ring transition-all group min-h-[84px] relative overflow-hidden"
              >
                {item.imageUrl && (
                  <div className="absolute inset-0 opacity-10 group-hover:opacity-20 transition-opacity z-0">
                    <img src={item.imageUrl} alt="" className="w-full h-full object-cover" />
                  </div>
                )}
                <div className="relative z-10 flex flex-col h-full justify-between">
                  <h4 dir="auto" className="text-[13px] font-medium text-foreground/80 leading-snug line-clamp-2 mb-2 group-hover:text-foreground text-start">
                    {item.type === 'video' && <Play size={11} className="inline-block me-1.5 text-red-400 fill-red-400 align-middle" />}
                    {item.title}
                  </h4>

                  <div className="flex items-center gap-2 mt-auto">
                     <div className="w-4 h-4 rounded-full bg-secondary flex items-center justify-center overflow-hidden flex-shrink-0">
                        <img 
                          src={`https://www.google.com/s2/favicons?domain=${item.source}&sz=32`} 
                          alt=""
                          className="w-3 h-3 opacity-70 group-hover:opacity-100"
                          onError={(e) => { e.currentTarget.style.display = 'none'; }}
                        />
                     </div>
                     <span dir="ltr" className="text-[11px] font-medium text-muted-foreground group-hover:text-foreground/80 truncate [unicode-bidi:isolate]">
                       {item.source}
                     </span>
                  </div>
                </div>
              </a>
            ))}
            
            {!expanded && hiddenCount > 0 && (
                <button
                    type="button"
                    onClick={() => setExpanded(true)}
                    className="flex flex-col items-center justify-center p-3 rounded-xl bg-card border border-border hover:bg-accent hover:border-ring active:bg-white/15 active:scale-[0.98] transition-all duration-150 touch-manipulation select-none group min-h-[90px] cursor-pointer"
                >
                    <div className="flex flex-col items-center gap-1">
                        <span className="text-sm font-semibold text-foreground/80 group-hover:text-foreground">{t.searchWidget.viewMore(hiddenCount)}</span>
                        <ChevronDown size={16} className="text-muted-foreground group-hover:text-foreground/80" />
                    </div>
                </button>
            )}
            
            {expanded && (
                <button
                    type="button"
                    onClick={() => setExpanded(false)}
                    className="flex flex-col items-center justify-center p-3 rounded-xl bg-card border border-border hover:bg-accent hover:border-ring active:bg-white/15 active:scale-[0.98] transition-all duration-150 touch-manipulation select-none group min-h-[90px] cursor-pointer"
                >
                    <div className="flex items-center gap-2 text-muted-foreground group-hover:text-foreground/80">
                        <ChevronUp size={16} />
                        <span className="text-xs font-medium">{t.searchWidget.showLess}</span>
                    </div>
                </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
