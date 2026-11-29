import { describe, expect, it } from 'vitest';
import { compareWorlds } from '@/engine/comparator';
import { executeCommand } from '@/engine/gitEngine';
import { ALL_CHAPTERS, ALL_LEVELS, buildLevelWorlds, getLevelById, runLevelSteps } from '../registry';

const REMOTE_LEVELS = ALL_CHAPTERS.filter((c) => c.track === 'remote').flatMap((c) => c.levels);

describe('Remote Track — All 16 Levels & Safety Protections Verification', () => {
  it('registers all 16 remote levels', () => {
    expect(REMOTE_LEVELS.length).toBe(16);
    expect(ALL_LEVELS.length).toBeGreaterThanOrEqual(34);
  });

  it('rejects non-fast-forward push on diverged history (remote-7)', () => {
    const level = getLevelById('remote-7')!;
    const { initialWorld } = buildLevelWorlds(level);
    const pushRes = executeCommand(initialWorld, 'git push');
    expect(pushRes.ok).toBe(false);
    expect(pushRes.output.some((l) => l.text.includes('non-fast-forward'))).toBe(true);
  });

  it('rejects direct push to locked main branch (remote-8)', () => {
    const level = getLevelById('remote-8')!;
    const { initialWorld } = buildLevelWorlds(level);
    const pushRes = executeCommand(initialWorld, 'git push');
    expect(pushRes.ok).toBe(false);
    expect(pushRes.output.some((l) => l.text.includes('Protected branch'))).toBe(true);
    expect(pushRes.output.some((l) => l.kind === 'note' && l.text.includes('锁定'))).toBe(true);
  });

  for (const level of REMOTE_LEVELS) {
    it(`[${level.id}] ${level.title}: starts unsolved and passes comparator with solutionSteps`, () => {
      const { initialWorld, goalWorld } = buildLevelWorlds(level);

      const initialCheck = compareWorlds(
        initialWorld,
        goalWorld,
        initialWorld,
        level.compareOptions,
        new Set()
      );
      expect(initialCheck.matched, `${level.id} should not start already solved`).toBe(false);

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
      expect(
        level.solutionSteps.length,
        `${level.id} optimalSteps (${level.optimalSteps}) should cover official solutionSteps (${level.solutionSteps.length})`
      ).toBeLessThanOrEqual(level.optimalSteps);
    });
  }
});
