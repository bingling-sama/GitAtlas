import { describe, expect, it } from 'vitest';
import { createInitialWorld, executeCommand } from '@/engine/gitEngine';
import { stamp } from '@/lib/ink/art/rubber-stamp';
import { ALL_CHAPTERS, ALL_LEVELS, CORE_CHAPTERS, CORE_LEVELS } from '@/levels/registry';
import { CHAPTERS_EN, getLocalizedChapter, getLocalizedLevel, LEVELS_EN } from '../index';
import { messages } from '../messages';

function extractPlaceholders(str: string): string[] {
  return Array.from(str.matchAll(/\{(\w+)\}/g), (m) => m[1]).sort();
}

describe('i18n Completeness & Bilingual Audit', () => {
  it('has 100% key and placeholder parity between zh and en UI dictionaries', () => {
    const zhKeys = Object.keys(messages.zh).sort();
    const enKeys = Object.keys(messages.en).sort();
    expect(enKeys).toEqual(zhKeys);

    for (const key of zhKeys as Array<keyof typeof messages.zh>) {
      const zhVal = messages.zh[key];
      const enVal = messages.en[key];
      expect(zhVal.trim().length, `Empty zh message for ${key}`).toBeGreaterThan(0);
      expect(enVal.trim().length, `Empty en message for ${key}`).toBeGreaterThan(0);
      expect(
        extractPlaceholders(enVal),
        `Placeholder mismatch for key "${key}"`
      ).toEqual(extractPlaceholders(zhVal));
    }
  });

  it('provides English translations for all core and challenge chapters', () => {
    expect(CORE_CHAPTERS.length).toBe(10);
    expect(ALL_CHAPTERS.length).toBeGreaterThanOrEqual(11);
    for (const ch of ALL_CHAPTERS) {
      expect(CHAPTERS_EN[ch.id], `Missing English chapter translation for ${ch.id}`).toBeDefined();
      const localized = getLocalizedChapter(ch, 'en');
      expect(localized.title).not.toBe(ch.title);
      expect(localized.subtitle.length).toBeGreaterThan(0);
    }
  });

  it('provides complete English translations for all built-in and challenge levels', () => {
    expect(CORE_LEVELS.length).toBe(49);
    expect(ALL_LEVELS.length).toBeGreaterThanOrEqual(54);
    for (const level of ALL_LEVELS) {
      const hasEn = Boolean(level.i18n?.en || LEVELS_EN[level.id]);
      expect(hasEn, `Missing English level translation for ${level.id}`).toBe(true);
      const enLevel = getLocalizedLevel(level, 'en');
      expect(enLevel.title.length).toBeGreaterThan(0);
      expect(enLevel.subtitle.length).toBeGreaterThan(0);
      expect(enLevel.introSlides.length).toBeGreaterThan(0);
      expect(enLevel.introSlides.length, `Slide count mismatch for ${level.id}`).toBe(
        level.introSlides.length
      );
      level.introSlides.forEach((zhSlide, idx) => {
        const enSlide = enLevel.introSlides[idx];
        expect(
          Boolean(enSlide.realGitNote),
          `realGitNote parity mismatch for ${level.id} slide ${idx}`
        ).toBe(Boolean(zhSlide.realGitNote));
      });
      expect(enLevel.hints.length).toBeGreaterThan(0);
    }
  });

  it('produces localized terminal outputs from Git Engine in both zh and en', () => {
    const w0 = createInitialWorld();

    const zhCommit = executeCommand(w0, 'git commit', 'zh');
    const enCommit = executeCommand(w0, 'git commit', 'en');
    expect(zhCommit.output[0].text).toBe('[main C2] 提交 C2');
    expect(enCommit.output[0].text).toBe('[main C2] commit C2');

    const zhErr = executeCommand(w0, 'git unknowncmd', 'zh');
    const enErr = executeCommand(w0, 'git unknowncmd', 'en');
    expect(zhErr.output[0].text).toContain('不是一个 git 命令');
    expect(enErr.output[0].text).toContain('is not a git command');

    const zhHelp = executeCommand(w0, 'help', 'zh');
    const enHelp = executeCommand(w0, 'help', 'en');
    expect(zhHelp.output[0].text).toContain('速查');
    expect(enHelp.output[0].text).toContain('Command Reference');
  });

  it('renders both Chinese and English victory stamps cleanly without empty glyphs', () => {
    const zhStamp = stamp('完美通关', 'round', { sub: '最佳 4 步', w: 88, h: 88, ink: 'red' });
    expect(zhStamp.svg).toContain('>完美通关</text>');
    expect(zhStamp.svg).toContain('>最佳 4 步</text>');

    const enStamp = stamp('PERFECT', 'round', { sub: 'PAR 4', w: 88, h: 88, ink: 'red' });
    expect(enStamp.svg).toContain('<path');
    expect(enStamp.svg).not.toContain('<text');
  });
});
