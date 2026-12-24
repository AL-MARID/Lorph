import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { TRANSLATIONS, Translations, UILanguage } from './translations';

const STORAGE_KEY = 'lorph_ui_lang_v1';

type TransitionPhase = 'idle' | 'out' | 'in';

interface LanguageContextValue {
  lang: UILanguage;
  dir: 'rtl' | 'ltr';
  isRtl: boolean;
  t: Translations;
  isTransitioning: boolean;
  shellTransitionClass: string;
  setLanguage: (next: UILanguage) => void;
  toggleLanguage: () => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function readInitialLanguage(): UILanguage {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'ar' || saved === 'en') return saved;
  } catch {}
  return 'ar';
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<UILanguage>(() => readInitialLanguage());
  const [transitionPhase, setTransitionPhase] = useState<TransitionPhase>('idle');
  const [glideSign, setGlideSign] = useState<1 | -1>(1);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  // Keep <html lang="..." dir="..."> strictly synchronized
  useEffect(() => {
    const nextDir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    document.documentElement.dir = nextDir;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {}
  }, [lang]);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const setLanguage = useCallback(
    (next: UILanguage) => {
      if (next === lang) return;
      clearTimers();

      // Determine subtle directional glide matching RTL <-> LTR spatial shift
      setGlideSign(next === 'ar' ? -1 : 1);
      setTransitionPhase('out');

      // Midpoint swap while smoothly dissolved so layout direction flips with zero snap
      const swapTimer = window.setTimeout(() => {
        document.documentElement.lang = next;
        document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
        setLangState(next);
        setTransitionPhase('in');

        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            setTransitionPhase('idle');
          });
        });
      }, 175);

      timersRef.current.push(swapTimer);
    },
    [lang, clearTimers]
  );

  const toggleLanguage = useCallback(() => {
    setLanguage(lang === 'ar' ? 'en' : 'ar');
  }, [lang, setLanguage]);

  const dir: 'rtl' | 'ltr' = lang === 'ar' ? 'rtl' : 'ltr';
  const isRtl = lang === 'ar';
  const isTransitioning = transitionPhase !== 'idle';

  const shellTransitionClass =
    transitionPhase === 'out'
      ? glideSign < 0
        ? 'lorph-lang-shell lorph-lang-shell-out-left'
        : 'lorph-lang-shell lorph-lang-shell-out-right'
      : transitionPhase === 'in'
      ? glideSign < 0
        ? 'lorph-lang-shell lorph-lang-shell-in-right'
        : 'lorph-lang-shell lorph-lang-shell-in-left'
      : 'lorph-lang-shell lorph-lang-shell-idle';

  return (
    <LanguageContext.Provider
      value={{
        lang,
        dir,
        isRtl,
        t: TRANSLATIONS[lang],
        isTransitioning,
        shellTransitionClass,
        setLanguage,
        toggleLanguage,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
