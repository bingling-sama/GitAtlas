import { describe, expect, it } from 'vitest';
import { compareWorlds } from '@/engine/comparator';
import { ALL_CHAPTERS, buildLevelWorlds, runLevelSteps } from '../registry';

const MAIN_LEVELS = ALL_CHAPTERS.filter((c) => c.track === 'main').flatMap((c) => c.levels);

describe('Main Track — All 18 Levels Verification', () => {
  it('registers all 18 levels across 5 chapters', () => {
    expect(MAIN_LEVELS.length).toBe(18);
  });

  for (const level of MAIN_LEVELS) {
    it(`[${level.id}] ${level.title}: starts unsolved and passes comparator with solutionSteps`, () => {
      const { initialWorld, goalWorld } = buildLevelWorlds(level);

      // Verify initial state does NOT prematurely satisfy the goal
      const initialCheck = compareWorlds(
        initialWorld,
        goalWorld,
        initialWorld,
        level.compareOptions,
        new Set()
      );
      expect(initialCheck.matched, `${level.id} should not start already solved`).toBe(false);

      // Run official solution steps
      const executedSubcommands = new Set<string>();
      const solvedWorld = runLevelSteps(initialWorld, level.solutionSteps, executedSubcommands);

      const finalCheck = compareWorlds(
        solvedWorld,
        goalWorld,
        initialWorld,
        level.compareOptions,
        executedSubcommands
      );
      expect(
        finalCheck.matched,
        `${level.id} solution failed comparison: ${finalCheck.reason ?? 'unknown'}`
      ).toBe(true);
    });
  }
});
