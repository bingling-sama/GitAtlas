import {
  applyInteractiveRebase,
  cloneWorld,
  createInitialWorld,
  executeCommand,
} from '@/engine/gitEngine';
import { parseCommand } from '@/engine/parser';
import { getHeadCommitId, resolveRef } from '@/engine/refResolver';
import { syncCommitSeq } from '@/engine/remoteEngine';
import { executeShellLine } from '@/engine/shellEngine';
import type { WorldState } from '@/engine/types';
import { cloneShellState, createInitialShellState, getHeadTree, type ShellState } from '@/engine/vfs';
import { useCustomLevelsStore } from '@/store/useCustomLevelsStore';
import { chapter1Intro } from './main/chapter1Intro';
import { chapter2Rampup } from './main/chapter2Rampup';
import { chapter3Move } from './main/chapter3Move';
import { chapter4Mixed } from './main/chapter4Mixed';
import { chapter5Advanced } from './main/chapter5Advanced';
import { chapter8Modern } from './modern/chapter8Modern';
import { chapter9Workspace } from './modern/chapter9Workspace';
import { chapter10Debug } from './modern/chapter10Debug';
import { chapter6PushPull } from './remote/chapter6PushPull';
import { chapter7AdvancedRemote } from './remote/chapter7AdvancedRemote';
import type { BuiltLevelWorlds, ChapterDefinition, LevelDefinition, LevelStep } from './schema';

export const ALL_CHAPTERS: ChapterDefinition[] = [
  chapter1Intro,
  chapter2Rampup,
  chapter3Move,
  chapter4Mixed,
  chapter5Advanced,
  chapter6PushPull,
  chapter7AdvancedRemote,
  chapter8Modern,
  chapter9Workspace,
  chapter10Debug,
];

export const ALL_LEVELS: LevelDefinition[] = ALL_CHAPTERS.flatMap((c) => c.levels);

const levelByIdMap = new Map<string, LevelDefinition>(ALL_LEVELS.map((l) => [l.id, l]));
const chapterByIdMap = new Map<string, ChapterDefinition>(ALL_CHAPTERS.map((c) => [c.id, c]));
const builtWorldsCache = new Map<string, BuiltLevelWorlds>();

export function getLevelById(id: string): LevelDefinition | undefined {
  const builtin = levelByIdMap.get(id);
  if (builtin) return builtin;
  return useCustomLevelsStore.getState().customLevels.find((l) => l.id === id);
}

export function getChapterById(id: string): ChapterDefinition | undefined {
  return chapterByIdMap.get(id);
}

export function getNextLevel(currentLevelId: string): LevelDefinition | undefined {
  const idx = ALL_LEVELS.findIndex((l) => l.id === currentLevelId);
  if (idx !== -1 && idx + 1 < ALL_LEVELS.length) {
    return ALL_LEVELS[idx + 1];
  }
  const customs = useCustomLevelsStore.getState().customLevels;
  const cIdx = customs.findIndex((l) => l.id === currentLevelId);
  if (cIdx !== -1 && cIdx + 1 < customs.length) {
    return customs[cIdx + 1];
  }
  return undefined;
}

export function getPrevLevel(currentLevelId: string): LevelDefinition | undefined {
  const idx = ALL_LEVELS.findIndex((l) => l.id === currentLevelId);
  if (idx > 0) {
    return ALL_LEVELS[idx - 1];
  }
  const customs = useCustomLevelsStore.getState().customLevels;
  const cIdx = customs.findIndex((l) => l.id === currentLevelId);
  if (cIdx > 0) {
    return customs[cIdx - 1];
  }
  return undefined;
}

/** Runs a sequence of LevelSteps against a WorldState */
export function runLevelSteps(
  startWorld: WorldState,
  steps: LevelStep[],
  executedSubcommands?: Set<string>
): WorldState {
  let curr = cloneWorld(startWorld);

  for (const step of steps) {
    if (typeof step === 'string') {
      const trimmed = step.trim();
      if (!trimmed) continue;
      const parsed = parseCommand(trimmed);
      if (parsed?.program === 'git' && parsed.subcommand && executedSubcommands) {
        executedSubcommands.add(parsed.subcommand);
      }
      const res = executeCommand(curr, trimmed);
      if (!res.ok) {
        throw new Error(
          `Level step "${trimmed}" failed: ${res.output.map((o) => o.text).join(' | ')}`
        );
      }
      curr = res.world;
    } else if (step.type === 'interactive-rebase') {
      if (executedSubcommands) executedSubcommands.add('rebase');
      const resolved = resolveRef(curr.local, step.onto);
      if (!resolved.ok) {
        throw new Error(`Interactive rebase onto "${step.onto}" failed: ${resolved.error}`);
      }
      const res = applyInteractiveRebase(
        curr,
        resolved.commitId,
        step.instructions ?? step.picks ?? [],
        step.sourceBranch ?? null
      );
      if (!res.ok) {
        throw new Error(`Interactive rebase step failed`);
      }
      curr = res.world;
    } else if (step.type === 'origin-cmd') {
      if (!curr.origin) {
        throw new Error(`origin-cmd "${step.cmd}" requires origin repo to exist`);
      }
      syncCommitSeq(curr);
      const tempWorld: WorldState = { local: curr.origin, origin: null };
      const res = executeCommand(tempWorld, step.cmd);
      if (!res.ok) {
        throw new Error(
          `origin-cmd "${step.cmd}" failed: ${res.output.map((o) => o.text).join(' | ')}`
        );
      }
      curr.origin = res.world.local;
      syncCommitSeq(curr);
    } else if (step.type === 'lock-origin-branch') {
      if (!curr.origin) {
        throw new Error(`lock-origin-branch requires origin repo to exist`);
      }
      curr.origin.lockedBranches = Array.from(
        new Set([...(curr.origin.lockedBranches ?? []), step.branch])
      );
    }
  }

  return curr;
}

/** Runs a sequence of shell/git commands against a (WorldState, ShellState) pair */
export function runShellLevelSteps(
  startWorld: WorldState,
  startShell: ShellState,
  steps: string[],
  executedSubcommands?: Set<string>
): { world: WorldState; shell: ShellState } {
  let currWorld = cloneWorld(startWorld);
  let currShell = cloneShellState(startShell);

  for (const raw of steps) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const res = executeShellLine(currWorld, currShell, trimmed, {
      locale: 'zh',
      commandHistory: [],
      mode: 'level',
      activeLevelId: null,
      stepCount: 0,
      completedLevels: 0,
      totalLevels: 0,
      optimalLevels: 0,
    });
    for (const sub of res.executedGitSubcommands) {
      executedSubcommands?.add(sub);
    }
    // Note: `git merge` intentionally returns ok=false when entering a conflict state; allow it when pendingOp is set!
    if (!res.ok && !res.shell.pendingOp) {
      throw new Error(
        `Shell level step "${trimmed}" failed: ${res.output.map((o) => o.text).join(' | ')}`
      );
    }
    currWorld = res.world;
    currShell = res.shell;
  }

  return { world: currWorld, shell: currShell };
}

/** Builds and optionally caches the initialWorld, goalWorld, and initialShell for a LevelDefinition */
export function buildLevelWorlds(
  level: LevelDefinition,
  options?: { bypassCache?: boolean }
): BuiltLevelWorlds {
  const isCustom = !levelByIdMap.has(level.id);
  const useCache = !isCustom && !options?.bypassCache;

  if (useCache) {
    const cached = builtWorldsCache.get(level.id);
    if (cached) {
      return {
        initialWorld: cloneWorld(cached.initialWorld),
        goalWorld: cloneWorld(cached.goalWorld),
        initialShell: cloneShellState(cached.initialShell),
      };
    }
  }

  const base = createInitialWorld({
    withC1: level.withInitialC1 ?? true,
    hasRemote: level.hasRemote ?? false,
  });

  let initialWorld = runLevelSteps(base, level.setupSteps);
  let initialShell = createInitialShellState(
    getHeadCommitId(initialWorld.local),
    getHeadTree(initialWorld)
  );

  if (level.setupShellSteps && level.setupShellSteps.length > 0) {
    const seeded = runShellLevelSteps(initialWorld, initialShell, level.setupShellSteps);
    initialWorld = seeded.world;
    initialShell = seeded.shell;
  }

  const goalWorld =
    level.setupShellSteps && level.setupShellSteps.length > 0 && level.goalSteps.every((s) => typeof s === 'string')
      ? runShellLevelSteps(initialWorld, initialShell, level.goalSteps as string[]).world
      : runLevelSteps(initialWorld, level.goalSteps);

  const built = { initialWorld, goalWorld, initialShell };
  if (useCache) {
    builtWorldsCache.set(level.id, built);
  }

  return {
    initialWorld: cloneWorld(initialWorld),
    goalWorld: cloneWorld(goalWorld),
    initialShell: cloneShellState(initialShell),
  };
}
