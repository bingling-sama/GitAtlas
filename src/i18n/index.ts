import { useCallback } from 'react';
import type { ChapterDefinition, LevelDefinition } from '@/levels/schema';
import { CHAPTERS_EN, LEVELS_EN } from './levelsEn';
import { t, type MessageKey } from './messages';
import type { Locale, TranslateParams } from './types';
import { useLocaleStore } from './useLocaleStore';

export type { Locale, MessageKey, TranslateParams };
export { t, useLocaleStore, CHAPTERS_EN, LEVELS_EN };

/** React hook returning current locale, translator `t(key, params)`, and toggle helper */
export function useI18n() {
  const locale = useLocaleStore((s) => s.locale);
  const setLocale = useLocaleStore((s) => s.setLocale);
  const toggleLocale = useLocaleStore((s) => s.toggleLocale);

  const translate = useCallback(
    (key: MessageKey, params?: TranslateParams) => t(locale, key, params),
    [locale]
  );

  return {
    locale,
    setLocale,
    toggleLocale,
    t: translate,
  };
}

export function getLocalizedChapter(chapter: ChapterDefinition, locale: Locale): ChapterDefinition {
  if (locale === 'zh') return chapter;
  const tr = CHAPTERS_EN[chapter.id];
  if (!tr) return chapter;
  return {
    ...chapter,
    title: tr.title,
    subtitle: tr.subtitle,
  };
}

export function getLocalizedLevel(level: LevelDefinition, locale: Locale): LevelDefinition {
  if (locale === 'zh') return level;
  const inlineEn = level.i18n?.en;
  if (inlineEn) {
    return {
      ...level,
      title: inlineEn.title,
      subtitle: inlineEn.subtitle,
      introSlides: inlineEn.introSlides,
      hints: inlineEn.hints,
      challenge: level.challenge
        ? {
            ...level.challenge,
            acceptanceCriteria:
              inlineEn.acceptanceCriteria ?? level.challenge.acceptanceCriteria,
          }
        : undefined,
    };
  }
  const tr = LEVELS_EN[level.id];
  if (!tr) return level;
  return {
    ...level,
    title: tr.title,
    subtitle: tr.subtitle,
    introSlides: tr.introSlides,
    hints: tr.hints,
  };
}
