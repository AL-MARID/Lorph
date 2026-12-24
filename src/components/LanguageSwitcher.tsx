import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Languages } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

export const LanguageSwitcher: React.FC = () => {
  const { lang, t, isTransitioning, toggleLanguage } = useLanguage();

  return (
    <button
      type="button"
      onClick={toggleLanguage}
      disabled={isTransitioning}
      title={t.switchTooltip}
      aria-label={t.switchTooltip}
      className="group relative flex items-center justify-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl bg-card/85 hover:bg-muted active:bg-white/15 border border-border text-xs font-medium text-muted-foreground hover:text-foreground transition-all duration-200 active:scale-95 cursor-pointer backdrop-blur-md shadow-sm select-none overflow-hidden shrink-0"
    >
      <Languages
        size={14}
        className="shrink-0 text-muted-foreground group-hover:text-foreground transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105"
      />
      <div className="relative h-4 min-w-[26px] flex items-center justify-center overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={lang}
            initial={{ y: 9, opacity: 0, filter: 'blur(2px)' }}
            animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
            exit={{ y: -9, opacity: 0, filter: 'blur(2px)' }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="block leading-none tracking-tight whitespace-nowrap"
          >
            {lang === 'ar' ? 'EN' : 'العربية'}
          </motion.span>
        </AnimatePresence>
      </div>
    </button>
  );
};
