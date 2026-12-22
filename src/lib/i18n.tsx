'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import en from '../locales/en.json';
import zhTW from '../locales/zh-TW.json';

type Locale = 'en' | 'zh-TW';

const LocaleContext = createContext<{
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (path: string) => string;
}>({
  locale: 'en',
  setLocale: () => {},
  t: (path: string) => path,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocale] = useState<Locale>(() => {
    try {
      const stored = localStorage.getItem('locale');
      return stored === 'zh-TW' ? 'zh-TW' : 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('locale', locale);
    } catch {}
  }, [locale]);

  const translations = useMemo(() => (locale === 'zh-TW' ? zhTW : en), [locale]);

  const t = (path: string): string => {
    let curr: unknown = translations;
    for (const p of path.split('.')) {
      if (!curr || typeof curr !== 'object') return path;
      curr = (curr as Record<string, unknown>)[p];
    }
    return typeof curr === 'string' ? curr : path;
  };

  return (
    <LocaleContext.Provider value={{ locale, setLocale, t }}>{children}</LocaleContext.Provider>
  );
}

export function useLocale() {
  return useContext(LocaleContext);
}
