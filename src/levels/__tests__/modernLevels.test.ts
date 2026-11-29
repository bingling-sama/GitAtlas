import { describe, expect, it } from 'vitest';
import { compareWorlds } from '@/engine/comparator';
import {
  ALL_CHAPTERS,
  CORE_LEVELS,
  buildLevelWorlds,
  runLevelSteps,
  runShellLevelSteps,
} from '../registry';
import type { LevelDefinition } from '../schema';

const MODERN_LEVELS = ALL_CHAPTERS.filter((c) => c.track === 'modern').flatMap((c) => c.levels);

describe('Modern Extensions Track & Custom Level Builder Verification', () => {
  it('registers all 15 modern, workspace & debug levels (49 total core tutorial levels)', () => {
    expect(MODERN_LEVELS.length).toBe(15);
    expect(CORE_LEVELS.length).toBe(49);
  });

  for (const level of MODERN_LEVELS) {
    it(`[${level.id}] ${level.title}: starts unsolved and passes comparator with solutionSteps`, () => {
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
      expect(initialCheck.matched, `${level.id} should not start already solved`).toBe(false);

      const executedSubcommands = new Set<string>();
      const useShell = Boolean(level.setupShellSteps && level.setupShellSteps.length > 0);
      const solved = useShell
        ? runShellLevelSteps(
            initialWorld,
            initialShell,
            level.solutionSteps as string[],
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
    });
  }

  it('supports JSON-serialized custom levels end-to-end', () => {
    const custom: LevelDefinition = {
      id: 'custom-test-1',
      chapterId: 'custom',
      order: 1,
      title: '自定义测试关',
      subtitle: '验证 JSON 导入导出后的自定义关卡构建与通关判定',
      optimalSteps: 2,
      setupSteps: ['git branch dev'],
      goalSteps: ['git switch dev', 'git commit'],
      solutionSteps: ['git switch dev', 'git commit'],
      compareOptions: { compareHead: true },
      introSlides: [{ title: '自定义关卡', body: '切换到 dev 分支并提交一次。' }],
      hints: ['git switch dev && git commit'],
    };

    const roundTripped = JSON.parse(JSON.stringify(custom)) as LevelDefinition;
    const { initialWorld, goalWorld } = buildLevelWorlds(roundTripped, { bypassCache: true });

    const before = compareWorlds(initialWorld, goalWorld, initialWorld, roundTripped.compareOptions);
    expect(before.matched).toBe(false);

    const solved = runLevelSteps(initialWorld, roundTripped.solutionSteps);
    const after = compareWorlds(solved, goalWorld, initialWorld, roundTripped.compareOptions);
    expect(after.matched).toBe(true);
  });
});
