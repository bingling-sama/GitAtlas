import { describe, expect, it } from 'vitest';
import { compareWorlds, evaluateCompareChecks } from '@/engine/comparator';
import { getLocalizedLevel } from '@/i18n';
import { ALL_CHALLENGE_LEVELS, BUILTIN_CHALLENGES } from '../challenges';
import {
  ALL_LEVELS,
  buildLevelWorlds,
  runLevelSteps,
  runShellLevelSteps,
} from '../registry';

const VALID_DIFFICULTIES = new Set(['intermediate', 'hard', 'expert']);
const VALID_TAGS = new Set(['workspace', 'remote', 'conflict', 'history', 'rescue']);

describe('Challenge Track — Built-in & Community PR Gate Verification', () => {
  it('auto-discovers built-in challenges with unique ch-* IDs across all levels', () => {
    expect(BUILTIN_CHALLENGES.length).toBeGreaterThanOrEqual(5);
    const seen = new Set<string>();
    for (const lvl of ALL_LEVELS) {
      expect(seen.has(lvl.id), `Duplicate level id "${lvl.id}"`).toBe(false);
      seen.add(lvl.id);
    }
    for (const ch of ALL_CHALLENGE_LEVELS) {
      expect(ch.id, `Challenge id "${ch.id}" must start with "ch-"`).toMatch(/^ch-[a-z0-9-]+$/);
    }
  });

  for (const level of ALL_CHALLENGE_LEVELS) {
    describe(`[${level.id}] ${level.title}`, () => {
      it('has valid challenge metadata and complete zh/en bilingual fields', () => {
        expect(level.challenge, `${level.id} must define challenge metadata`).toBeDefined();
        expect(VALID_DIFFICULTIES.has(level.challenge!.difficulty)).toBe(true);
        expect(level.challenge!.tags.length).toBeGreaterThanOrEqual(1);
        expect(level.challenge!.tags.length).toBeLessThanOrEqual(3);
        for (const tag of level.challenge!.tags) {
          expect(VALID_TAGS.has(tag), `Unknown challenge tag "${tag}" in ${level.id}`).toBe(true);
        }
        expect(level.optimalSteps).toBeGreaterThan(0);
        expect(level.introSlides.length).toBeGreaterThan(0);
        expect(level.hints.length).toBeGreaterThan(0);

        // Co-located English translation gate (required for single-file PRs)
        expect(level.i18n?.en, `${level.id} must provide inline i18n.en translation`).toBeDefined();
        const enLevel = getLocalizedLevel(level, 'en');
        expect(enLevel.title.trim().length).toBeGreaterThan(0);
        expect(enLevel.title).not.toBe(level.title);
        expect(enLevel.subtitle.trim().length).toBeGreaterThan(0);
        expect(enLevel.introSlides.length).toBe(level.introSlides.length);
        expect(enLevel.hints.length).toBeGreaterThan(0);
      });

      it('starts unsolved, passes all checks with solutionSteps, and produces live checklist items', () => {
        const { initialWorld, goalWorld, initialShell } = buildLevelWorlds(level);

        const initialCheck = compareWorlds(
          initialWorld,
          goalWorld,
          initialWorld,
          level.compareOptions,
          new Set(),
          'zh',
          initialShell
        );
        expect(initialCheck.matched, `${level.id} must not start already solved`).toBe(false);

        const initialChecklist = evaluateCompareChecks(
          initialWorld,
          goalWorld,
          initialWorld,
          level.compareOptions,
          new Set(),
          'zh',
          initialShell
        );
        expect(initialChecklist.length).toBeGreaterThan(0);
        expect(initialChecklist.some((item) => !item.passed)).toBe(true);

        const executedSubcommands = new Set<string>();
        const useShell = Boolean(level.setupShellSteps && level.setupShellSteps.length > 0);
        const solved = useShell
          ? runShellLevelSteps(
              initialWorld,
              initialShell,
              level.solutionSteps,
              executedSubcommands
            )
          : {
              world: runLevelSteps(initialWorld, level.solutionSteps, executedSubcommands),
              shell: initialShell,
            };

        const finalCheck = compareWorlds(
          solved.world,
          goalWorld,
          initialWorld,
          level.compareOptions,
          executedSubcommands,
          'zh',
          solved.shell
        );
        expect(
          finalCheck.matched,
          `${level.id} solution failed comparison: ${finalCheck.reason ?? 'unknown'}`
        ).toBe(true);

        const finalChecklist = evaluateCompareChecks(
          solved.world,
          goalWorld,
          initialWorld,
          level.compareOptions,
          executedSubcommands,
          'en',
          solved.shell
        );
        expect(finalChecklist.every((item) => item.passed)).toBe(true);
      });
    });
  }
});
