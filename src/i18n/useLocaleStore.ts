import { create } from 'zustand';
import type { Locale } from './types';

const LOCALE_STORAGE_KEY = 'git-atlas:locale';

function detectInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'zh';
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'zh' || saved === 'en') return saved;
  } catch {
    // Ignore storage read errors
  }
  const navLang = typeof navigator !== 'undefined' ? navigator.language.toLowerCase() : 'zh';
  return navLang.startsWith('zh') ? 'zh' : 'en';
}

function applyDocumentLocale(locale: Locale) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
  document.documentElement.dataset.locale = locale;
  document.title =
    locale === 'zh'
      ? 'GitAtlas — 交互式 Git 分支可视化学习工作台'
      : 'GitAtlas — Interactive Git Branching Visual Workbench';
}

interface LocaleState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
}

const initialLocale = detectInitialLocale();
applyDocumentLocale(initialLocale);

export const useLocaleStore = create<LocaleState>((set, get) => ({
  locale: initialLocale,

  setLocale: (locale) => {
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage write errors
    }
    applyDocumentLocale(locale);
    set({ locale });
  },

  toggleLocale: () => {
    const next: Locale = get().locale === 'zh' ? 'en' : 'zh';
    get().setLocale(next);
  },
}));
