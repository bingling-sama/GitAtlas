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
import { CHALLENGE_CHAPTERS } from './challenges';
import type { BuiltLevelWorlds, ChapterDefinition, LevelDefinition, LevelStep } from './schema';

export const CORE_CHAPTERS: ChapterDefinition[] = [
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

export const ALL_CHAPTERS: ChapterDefinition[] = [
  ...CORE_CHAPTERS,
  ...CHALLENGE_CHAPTERS,
];

export const CORE_LEVELS: LevelDefinition[] = CORE_CHAPTERS.flatMap((c) => c.levels);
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

/** Runs a sequence of shell/git/structured LevelSteps against a (WorldState, ShellState) pair */
export function runShellLevelSteps(
  startWorld: WorldState,
  startShell: ShellState,
  steps: LevelStep[],
  executedSubcommands?: Set<string>
): { world: WorldState; shell: ShellState } {
  let currWorld = cloneWorld(startWorld);
  let currShell = cloneShellState(startShell);
  const originShellByBranch: { shell: ShellState | null } = { shell: null };

  const makeCtx = () => ({
    locale: 'zh' as const,
    commandHistory: [] as string[],
    mode: 'level' as const,
    activeLevelId: null,
    stepCount: 0,
    completedLevels: 0,
    totalLevels: 0,
    optimalLevels: 0,
  });

  for (const step of steps) {
    if (typeof step === 'string') {
      const trimmed = step.trim();
      if (!trimmed) continue;
      const res = executeShellLine(currWorld, currShell, trimmed, makeCtx());
      for (const sub of res.executedGitSubcommands) {
        executedSubcommands?.add(sub);
      }
      // Note: `git merge` / `git rebase` intentionally return ok=false when entering a conflict state; allow it when pendingOp is set!
      if (!res.ok && !res.shell.pendingOp) {
        throw new Error(
          `Shell level step "${trimmed}" failed: ${res.output.map((o) => o.text).join(' | ')}`
        );
      }
      currWorld = res.world;
      currShell = res.shell;
    } else if (step.type === 'interactive-rebase') {
      executedSubcommands?.add('rebase');
      const resolved = resolveRef(currWorld.local, step.onto);
      if (!resolved.ok) {
        throw new Error(`Interactive rebase onto "${step.onto}" failed: ${resolved.error}`);
      }
      const res = applyInteractiveRebase(
        currWorld,
        resolved.commitId,
        step.instructions ?? step.picks ?? [],
        step.sourceBranch ?? null
      );
      if (!res.ok) {
        throw new Error(`Interactive rebase step failed`);
      }
      currWorld = res.world;
      const headTree = getHeadTree(currWorld);
      currShell = {
        ...currShell,
        files: { ...headTree },
        committedFiles: { ...headTree },
        stagedFiles: {},
      };
    } else if (step.type === 'origin-cmd') {
      if (!currWorld.origin) {
        throw new Error(`origin-cmd "${step.cmd}" requires origin repo to exist`);
      }
      syncCommitSeq(currWorld);
      const tempWorld: WorldState = { local: currWorld.origin, origin: null };
      const res = executeCommand(tempWorld, step.cmd);
      if (!res.ok) {
        throw new Error(
          `origin-cmd "${step.cmd}" failed: ${res.output.map((o) => o.text).join(' | ')}`
        );
      }
      currWorld.origin = res.world.local;
      syncCommitSeq(currWorld);
      originShellByBranch.shell = null;
    } else if (step.type === 'origin-shell') {
      if (!currWorld.origin) {
        throw new Error(`origin-shell "${step.cmd}" requires origin repo to exist`);
      }
      syncCommitSeq(currWorld);
      const tempWorld: WorldState = { local: currWorld.origin, origin: null };
      if (!originShellByBranch.shell) {
        originShellByBranch.shell = createInitialShellState(
          getHeadCommitId(tempWorld.local),
          getHeadTree(tempWorld)
        );
      }
      const res = executeShellLine(tempWorld, originShellByBranch.shell, step.cmd, makeCtx());
      if (!res.ok && !res.shell.pendingOp) {
        throw new Error(
          `origin-shell "${step.cmd}" failed: ${res.output.map((o) => o.text).join(' | ')}`
        );
      }
      currWorld.origin = res.world.local;
      originShellByBranch.shell = res.shell;
      syncCommitSeq(currWorld);
    } else if (step.type === 'lock-origin-branch') {
      if (!currWorld.origin) {
        throw new Error(`lock-origin-branch requires origin repo to exist`);
      }
      currWorld.origin.lockedBranches = Array.from(
        new Set([...(currWorld.origin.lockedBranches ?? []), step.branch])
      );
    }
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

  const usesShellMode = Boolean(level.setupShellSteps && level.setupShellSteps.length > 0);
  if (usesShellMode && level.setupShellSteps) {
    const seeded = runShellLevelSteps(initialWorld, initialShell, level.setupShellSteps);
    initialWorld = seeded.world;
    initialShell = seeded.shell;
  }

  const goalWorld = usesShellMode
    ? runShellLevelSteps(initialWorld, initialShell, level.goalSteps).world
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
