'use client';

import React, { createContext, useContext, useEffect, useId, useMemo, useState, useSyncExternalStore } from 'react';
import en from '../locales/en.json';
import zhTW from '../locales/zh-TW.json';
import { translateToZhTW } from './translations';

export type Locale = 'en' | 'zh-TW';

const LocaleContext = createContext<{
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (path: string) => string;
}>({
  locale: 'en',
  setLocale: () => {},
  t: (path: string) => path,
});

// Attributes that hold UI text. Input/textarea *values* are user data and
// are never touched; placeholders are UI text and are translated.
const TRANSLATED_ATTRIBUTES = ['placeholder', 'title', 'aria-label', 'alt'] as const;

// Original English for every text node / attribute we have translated, so
// switching back to English restores the page exactly.
const originalText = new WeakMap<Text, string>();
const originalAttributes = new WeakMap<Element, Map<string, string>>();

function isTranslatableTextNode(node: Text): boolean {
  const parent = node.parentElement;
  if (!parent) return false;
  // Never touch scripts/styles/code, editable areas, form field values
  // (textarea text is its value), or anything marked data-no-translate
  // (use that attribute around user-entered content).
  return !parent.closest(
    'script, style, code, pre, textarea, [contenteditable="true"], [data-no-translate]',
  );
}

function translateNodeValue(value: string): string {
  const leading = value.match(/^\s*/)?.[0] ?? '';
  const trailing = value.match(/\s*$/)?.[0] ?? '';
  const core = value.trim();
  if (!core) return value;
  const translated = translateToZhTW(core);
  return translated === core ? value : `${leading}${translated}${trailing}`;
}

function applyToTextNode(node: Text, locale: Locale) {
  if (!isTranslatableTextNode(node)) return;
  const current = node.nodeValue ?? '';
  const stored = originalText.get(node);
  // If React re-rendered this node with new English, adopt it as original.
  const original =
    stored !== undefined && (current === stored || current === translateNodeValue(stored))
      ? stored
      : current;
  originalText.set(node, original);
  const next = locale === 'zh-TW' ? translateNodeValue(original) : original;
  if (node.nodeValue !== next) node.nodeValue = next;
}

function applyToElementAttributes(element: Element, locale: Locale) {
  if (element.closest('[data-no-translate]')) return;
  for (const attribute of TRANSLATED_ATTRIBUTES) {
    const current = element.getAttribute(attribute);
    if (current === null) continue;
    let stored = originalAttributes.get(element);
    if (!stored) {
      stored = new Map();
      originalAttributes.set(element, stored);
    }
    const previous = stored.get(attribute);
    const original =
      previous !== undefined && (current === previous || current === translateToZhTW(previous))
        ? previous
        : current;
    stored.set(attribute, original);
    const next = locale === 'zh-TW' ? translateToZhTW(original) : original;
    if (current !== next) element.setAttribute(attribute, next);
  }
}

function applyToSubtree(root: Node, locale: Locale) {
  if (root.nodeType === Node.TEXT_NODE) {
    applyToTextNode(root as Text, locale);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
  if (root.nodeType === Node.ELEMENT_NODE) applyToElementAttributes(root as Element, locale);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let node = walker.nextNode();
  while (node) {
    if (node.nodeType === Node.TEXT_NODE) applyToTextNode(node as Text, locale);
    else applyToElementAttributes(node as Element, locale);
    node = walker.nextNode();
  }
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  // Stored choice is read via useSyncExternalStore so server and first
  // client render agree (English), then the stored locale is adopted.
  const storedLocale = useSyncExternalStore<Locale>(
    () => () => {},
    () => {
      try {
        if (document.cookie.split('; ').some((c) => c === 'locale=zh-TW')) return 'zh-TW';
        return localStorage.getItem('locale') === 'zh-TW' ? 'zh-TW' : 'en';
      } catch {
        return 'en';
      }
    },
    () => 'en',
  );
  const [chosenLocale, setLocale] = useState<Locale | null>(null);
  const locale = chosenLocale ?? storedLocale;

  useEffect(() => {
    if (chosenLocale !== null) {
      try {
        localStorage.setItem('locale', chosenLocale);
        document.cookie = `locale=${chosenLocale}; path=/; max-age=31536000; samesite=lax`;
      } catch {}
    }
    document.documentElement.lang = locale === 'zh-TW' ? 'zh-TW' : 'en';
    document.title =
      locale === 'zh-TW' ? translateToZhTW('Tzu Chi Malawi Office') : 'Tzu Chi Malawi Office';
    applyToSubtree(document.body, locale);
  }, [locale, chosenLocale]);

  // Translate content that appears after navigation / data loading, and
  // restore/adopt originals when React updates a node.
  useEffect(() => {
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === 'characterData') {
          applyToTextNode(mutation.target as Text, locale);
        } else if (mutation.type === 'attributes') {
          applyToElementAttributes(mutation.target as Element, locale);
        } else {
          mutation.addedNodes.forEach((node) => applyToSubtree(node, locale));
        }
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TRANSLATED_ATTRIBUTES],
    });
    return () => observer.disconnect();
  }, [locale]);

  // Alert/confirm messages are UI text too; translate them in zh-TW.
  useEffect(() => {
    if (locale !== 'zh-TW') return;
    const originalAlert = window.alert.bind(window);
    const originalConfirm = window.confirm.bind(window);
    window.alert = (message?: unknown) =>
      originalAlert(message === undefined ? message : translateToZhTW(String(message)));
    window.confirm = (message?: string) =>
      originalConfirm(message === undefined ? message : translateToZhTW(message));
    return () => {
      window.alert = originalAlert;
      window.confirm = originalConfirm;
    };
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

/** English / 繁體中文 selector, used in the navigation and on the login page. */
export function LanguageSelector({ className = 'flex' }: { className?: string }) {
  const { locale, setLocale, t } = useLocale();
  const id = useId();
  return (
    <div className={`${className} items-center gap-2`} data-no-translate>
      <label htmlFor={id} className="text-sm font-medium">
        {t('nav.language')}:
      </label>
      <select
        id={id}
        value={locale}
        onChange={(e) => setLocale(e.target.value as Locale)}
        className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900"
      >
        <option value="en">English</option>
        <option value="zh-TW">繁體中文</option>
      </select>
    </div>
  );
}
