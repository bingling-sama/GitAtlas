import { create } from 'zustand';
import { compareWorlds } from '@/engine/comparator';
import {
  applyInteractiveRebase,
  cloneWorld,
  createInitialWorld,
} from '@/engine/gitEngine';
import { getHeadCommitId } from '@/engine/refResolver';
import { executeShellLine } from '@/engine/shellEngine';
import type {
  AnimationEvent,
  CommandOutputLine,
  InteractiveRebaseInstruction,
  InteractiveRebaseRequest,
  WorldState,
} from '@/engine/types';
import {
  cloneShellState,
  createInitialShellState,
  ensureParentDirs,
  getHeadTree,
  type ShellState,
} from '@/engine/vfs';
import { getLocalizedLevel, t, useLocaleStore, type Locale } from '@/i18n';
import {
  ALL_LEVELS,
  buildLevelWorlds,
  getLevelById,
  getNextLevel,
  getPrevLevel,
} from '@/levels/registry';
import { useCustomLevelsStore } from './useCustomLevelsStore';
import { useProgressStore } from './useProgressStore';
import { useUIStore } from './useUIStore';

export interface TerminalEntry {
  id: string;
  promptRef: string;
  promptDetached: boolean;
  promptCwd?: string;
  command: string;
  output: CommandOutputLine[];
  ok: boolean;
  interrupted?: boolean;
}

export interface EditorSession {
  filePath: string;
  initialContent: string;
  readOnly: boolean;
}

export interface UndoSnapshot {
  world: WorldState;
  shell: ShellState;
}

interface WorkspaceState {
  mode: 'sandbox' | 'level';
  activeLevelId: string | null;
  world: WorldState;
  initialWorld: WorldState;
  initialShell: ShellState;
  goalWorld: WorldState | null;
  shell: ShellState;
  undoStack: UndoSnapshot[];
  terminalEntries: TerminalEntry[];
  commandHistory: string[];
  stepCount: number;
  executedSubcommands: string[];
  levelCompleted: boolean;
  ledStatus: 'idle' | 'ok' | 'error';
  lastEvents: AnimationEvent[];
  pendingRebase: InteractiveRebaseRequest | null;
  editorSession: EditorSession | null;
  terminalOverlay: 'none' | 'matrix' | 'sl';

  startLevel: (levelId: string, options?: { openIntro?: boolean }) => void;
  enterSandbox: () => void;
  runCommand: (raw: string) => void;
  interruptLine: (partialInput: string) => void;
  confirmInteractiveRebase: (selected: string[] | InteractiveRebaseInstruction[]) => void;
  cancelInteractiveRebase: () => void;
  saveEditorFile: (filePath: string, content: string) => void;
  closeEditor: () => void;
  closeTerminalOverlay: () => void;
  undo: () => void;
  resetWorkspace: () => void;
  clearTerminal: () => void;
}

let entrySeq = 0;
function nextEntryId(): string {
  entrySeq += 1;
  return `term-${entrySeq}`;
}

let victoryModalTimer: ReturnType<typeof setTimeout> | null = null;
function clearPendingVictoryTimer(): void {
  if (victoryModalTimer !== null) {
    clearTimeout(victoryModalTimer);
    victoryModalTimer = null;
  }
}

function getVictoryDelayMs(events: AnimationEvent[]): number {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return 120;
  }
  if (events.some((ev) => ev.type === 'REMOTE_TRANSFER')) {
    return 950;
  }
  if (events.length > 0) {
    return 680;
  }
  return 320;
}

function currentLocale(): Locale {
  return useLocaleStore.getState().locale;
}

export function getPromptDescriptor(world: WorldState): { ref: string; detached: boolean } {
  const { head } = world.local;
  if (head.type === 'branch') {
    return { ref: head.ref, detached: false };
  }
  return { ref: getHeadCommitId(world.local), detached: true };
}

function makeLevelBannerEntry(levelId: string, locale: Locale): TerminalEntry {
  const rawLevel = getLevelById(levelId);
  const level = rawLevel ? getLocalizedLevel(rawLevel, locale) : undefined;
  return {
    id: nextEntryId(),
    promptRef: 'main',
    promptDetached: false,
    command: '',
    ok: true,
    output: [
      {
        kind: 'info',
        text: level
          ? t(locale, 'term.welcomeLevel', {
              id: level.id,
              title: level.title,
              subtitle: level.subtitle,
            })
          : t(locale, 'term.welcomeLevelFallback'),
      },
      {
        kind: 'hint',
        text: level
          ? t(locale, 'term.welcomeLevelHint', { par: level.optimalSteps })
          : t(locale, 'engine.missingSubcmdHint'),
      },
    ],
  };
}

function makeSandboxBannerEntry(locale: Locale): TerminalEntry {
  return {
    id: nextEntryId(),
    promptRef: 'main',
    promptDetached: false,
    command: '',
    ok: true,
    output: [
      { kind: 'info', text: t(locale, 'term.welcomeSandbox') },
      { kind: 'hint', text: t(locale, 'term.welcomeSandboxHint') },
    ],
  };
}

const WORKSPACE_STORAGE_KEY = 'git-atlas:workspace-v1';
const MAX_SAVED_UNDO = 30;
const MAX_SAVED_ENTRIES = 60;
const MAX_SAVED_HISTORY = 100;

interface PersistedWorkspaceSnapshot {
  version: 1;
  mode: 'sandbox' | 'level';
  activeLevelId: string | null;
  world: WorldState;
  shell?: ShellState;
  undoStack: Array<UndoSnapshot | WorldState>;
  terminalEntries: TerminalEntry[];
  commandHistory: string[];
  stepCount: number;
  executedSubcommands: string[];
  levelCompleted: boolean;
}

function isValidWorldState(value: unknown): value is WorldState {
  if (!value || typeof value !== 'object') return false;
  const w = value as Partial<WorldState>;
  const local = w.local as Partial<WorldState['local']> | undefined;
  if (!local || typeof local !== 'object') return false;
  if (!local.commits || typeof local.commits !== 'object') return false;
  if (!local.branches || typeof local.branches !== 'object') return false;
  if (!local.head || typeof local.head !== 'object') return false;
  return Object.keys(local.commits).length > 0;
}

function normalizeUndoStack(raw: unknown): UndoSnapshot[] {
  if (!Array.isArray(raw)) return [];
  const out: UndoSnapshot[] = [];
  for (const item of raw) {
    if (isValidWorldState(item)) {
      out.push({
        world: item,
        shell: createInitialShellState(getHeadCommitId(item.local)),
      });
    } else if (item && typeof item === 'object' && 'world' in item) {
      const candidate = item as { world?: unknown; shell?: unknown };
      if (isValidWorldState(candidate.world)) {
        const sh = candidate.shell as Partial<ShellState> | undefined;
        out.push({
          world: candidate.world,
          shell:
            sh && typeof sh.cwd === 'string' && sh.files
              ? (sh as ShellState)
              : createInitialShellState(getHeadCommitId(candidate.world.local)),
        });
      }
    }
  }
  return out.slice(-MAX_SAVED_UNDO);
}

function loadSavedWorkspace(): PersistedWorkspaceSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspaceSnapshot>;
    if (
      parsed &&
      parsed.version === 1 &&
      (parsed.mode === 'level' || parsed.mode === 'sandbox') &&
      isValidWorldState(parsed.world)
    ) {
      return {
        version: 1,
        mode: parsed.mode,
        activeLevelId: typeof parsed.activeLevelId === 'string' ? parsed.activeLevelId : null,
        world: parsed.world,
        shell:
          parsed.shell &&
          typeof parsed.shell === 'object' &&
          typeof parsed.shell.cwd === 'string' &&
          parsed.shell.files &&
          typeof parsed.shell.files === 'object'
            ? parsed.shell
            : undefined,
        undoStack: normalizeUndoStack(parsed.undoStack),
        terminalEntries: Array.isArray(parsed.terminalEntries)
          ? parsed.terminalEntries.slice(-MAX_SAVED_ENTRIES)
          : [],
        commandHistory: Array.isArray(parsed.commandHistory)
          ? parsed.commandHistory
              .filter((x): x is string => typeof x === 'string')
              .slice(-MAX_SAVED_HISTORY)
          : [],
        stepCount: typeof parsed.stepCount === 'number' && parsed.stepCount >= 0 ? parsed.stepCount : 0,
        executedSubcommands: Array.isArray(parsed.executedSubcommands)
          ? parsed.executedSubcommands.filter((x): x is string => typeof x === 'string')
          : [],
        levelCompleted: Boolean(parsed.levelCompleted),
      };
    }
  } catch {
    // Ignore malformed or inaccessible localStorage
  }
  return null;
}

function saveWorkspaceSnapshot(state: WorkspaceState): void {
  if (typeof window === 'undefined') return;
  try {
    const snapshot: PersistedWorkspaceSnapshot = {
      version: 1,
      mode: state.mode,
      activeLevelId: state.activeLevelId,
      world: state.world,
      shell: state.shell,
      undoStack: state.undoStack.slice(-MAX_SAVED_UNDO),
      terminalEntries: state.terminalEntries.slice(-MAX_SAVED_ENTRIES),
      commandHistory: state.commandHistory.slice(-MAX_SAVED_HISTORY),
      stepCount: state.stepCount,
      executedSubcommands: state.executedSubcommands,
      levelCompleted: state.levelCompleted,
    };
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore quota / privacy mode errors
  }
}

function syncEntrySeqFromEntries(entries: TerminalEntry[]): void {
  for (const entry of entries) {
    const m = /^term-(\d+)$/.exec(entry.id);
    if (m) {
      const n = Number.parseInt(m[1], 10);
      if (Number.isFinite(n) && n > entrySeq) {
        entrySeq = n;
      }
    }
  }
}

function buildInitialStartupState() {
  const locale = currentLocale();
  const saved = loadSavedWorkspace();

  if (saved) {
    syncEntrySeqFromEntries(saved.terminalEntries);

    if (saved.mode === 'sandbox') {
      const fresh = createInitialWorld({ withC1: true, hasRemote: false });
      const freshShell = createInitialShellState(getHeadCommitId(fresh.local));
      return {
        mode: 'sandbox' as const,
        activeLevelId: null,
        world: cloneWorld(saved.world),
        initialWorld: cloneWorld(fresh),
        initialShell: cloneShellState(freshShell),
        goalWorld: null,
        shell: saved.shell
          ? cloneShellState(saved.shell)
          : createInitialShellState(getHeadCommitId(saved.world.local)),
        undoStack: normalizeUndoStack(saved.undoStack),
        terminalEntries:
          saved.terminalEntries.length > 0
            ? saved.terminalEntries
            : [makeSandboxBannerEntry(locale)],
        commandHistory: saved.commandHistory,
        stepCount: saved.stepCount,
        executedSubcommands: saved.executedSubcommands,
        levelCompleted: false,
      };
    }

    if (saved.mode === 'level' && saved.activeLevelId) {
      const level = getLevelById(saved.activeLevelId);
      if (level) {
        const { initialWorld, goalWorld, initialShell } = buildLevelWorlds(level);
        return {
          mode: 'level' as const,
          activeLevelId: level.id,
          world: cloneWorld(saved.world),
          initialWorld: cloneWorld(initialWorld),
          initialShell: cloneShellState(initialShell),
          goalWorld: cloneWorld(goalWorld),
          shell: saved.shell
            ? cloneShellState(saved.shell)
            : cloneShellState(initialShell),
          undoStack: normalizeUndoStack(saved.undoStack),
          terminalEntries:
            saved.terminalEntries.length > 0
              ? saved.terminalEntries
              : [makeLevelBannerEntry(level.id, locale)],
          commandHistory: saved.commandHistory,
          stepCount: saved.stepCount,
          executedSubcommands: saved.executedSubcommands,
          levelCompleted: saved.levelCompleted,
        };
      }
    }
  }

  // Fallback for returning players with progress records: resume at first uncompleted level
  const records = useProgressStore.getState().records;
  const resumeLevel =
    ALL_LEVELS.find((lvl) => !records[lvl.id]?.completed) ?? ALL_LEVELS[ALL_LEVELS.length - 1];
  const { initialWorld, goalWorld, initialShell } = buildLevelWorlds(resumeLevel);
  return {
    mode: 'level' as const,
    activeLevelId: resumeLevel.id,
    world: cloneWorld(initialWorld),
    initialWorld: cloneWorld(initialWorld),
    initialShell: cloneShellState(initialShell),
    goalWorld: cloneWorld(goalWorld),
    shell: cloneShellState(initialShell),
    undoStack: [] as UndoSnapshot[],
    terminalEntries: [makeLevelBannerEntry(resumeLevel.id, locale)],
    commandHistory: [] as string[],
    stepCount: 0,
    executedSubcommands: [] as string[],
    levelCompleted: false,
  };
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => {
  const startup = buildInitialStartupState();

  function evaluateLevelGoal(
    nextWorld: WorldState,
    nextSteps: number,
    nextExecutedSubcommands: string[],
    appendEntries: TerminalEntry[],
    locale: Locale,
    events: AnimationEvent[] = [],
    nextShell?: ShellState
  ) {
    const state = get();
    if (state.mode !== 'level' || !state.activeLevelId || !state.goalWorld || state.levelCompleted) {
      return { completed: state.levelCompleted, entries: appendEntries };
    }

    const rawLevel = getLevelById(state.activeLevelId);
    if (!rawLevel) return { completed: false, entries: appendEntries };
    const level = getLocalizedLevel(rawLevel, locale);

    const check = compareWorlds(
      nextWorld,
      state.goalWorld,
      state.initialWorld,
      level.compareOptions,
      new Set(nextExecutedSubcommands),
      locale,
      nextShell ?? state.shell
    );

    if (!check.matched) {
      return { completed: false, entries: appendEntries };
    }

    useProgressStore.getState().recordCompletion(level.id, nextSteps, level.optimalSteps);

    // Wait for DAG spring animation, ref glide, and Goal PiP checkmark morph to finish
    clearPendingVictoryTimer();
    const delayMs = getVictoryDelayMs(events);
    const completedLevelId = level.id;
    victoryModalTimer = setTimeout(() => {
      victoryModalTimer = null;
      const curr = get();
      if (curr.mode === 'level' && curr.activeLevelId === completedLevelId && curr.levelCompleted) {
        useUIStore.getState().setVictoryModalOpen(true);
      }
    }, delayMs);

    const isOptimal = nextSteps <= level.optimalSteps;
    const victoryEntry: TerminalEntry = {
      id: nextEntryId(),
      promptRef: getPromptDescriptor(nextWorld).ref,
      promptDetached: getPromptDescriptor(nextWorld).detached,
      command: '',
      ok: true,
      output: [
        {
          kind: 'success',
          text: isOptimal
            ? t(locale, 'term.victoryOptimal', {
                title: level.title,
                steps: nextSteps,
                par: level.optimalSteps,
              })
            : t(locale, 'term.victoryNormal', {
                title: level.title,
                steps: nextSteps,
                par: level.optimalSteps,
              }),
        },
      ],
    };

    return { completed: true, entries: [...appendEntries, victoryEntry] };
  }

  return {
    mode: startup.mode,
    activeLevelId: startup.activeLevelId,
    world: startup.world,
    initialWorld: startup.initialWorld,
    initialShell: startup.initialShell,
    goalWorld: startup.goalWorld,
    shell: startup.shell,
    undoStack: startup.undoStack,
    terminalEntries: startup.terminalEntries,
    commandHistory: startup.commandHistory,
    stepCount: startup.stepCount,
    executedSubcommands: startup.executedSubcommands,
    levelCompleted: startup.levelCompleted,
    ledStatus: 'idle',
    lastEvents: [],
    pendingRebase: null,
    editorSession: null,
    terminalOverlay: 'none',

    startLevel: (levelId, options) => {
      const level = getLevelById(levelId);
      if (!level) return;
      clearPendingVictoryTimer();
      const locale = currentLocale();

      const { initialWorld, goalWorld, initialShell } = buildLevelWorlds(level);
      const ui = useUIStore.getState();
      ui.setSelectedCommitId(null);
      ui.setVictoryModalOpen(false);
      ui.setLevelMapOpen(false);
      ui.setGoalModalOpen(false);
      ui.resetHints();
      ui.setShowGoalPiP(true);
      ui.setIntroModalOpen(options?.openIntro ?? true);

      set({
        mode: 'level',
        activeLevelId: level.id,
        world: cloneWorld(initialWorld),
        initialWorld: cloneWorld(initialWorld),
        initialShell: cloneShellState(initialShell),
        goalWorld: cloneWorld(goalWorld),
        shell: cloneShellState(initialShell),
        undoStack: [],
        terminalEntries: [makeLevelBannerEntry(level.id, locale)],
        stepCount: 0,
        executedSubcommands: [],
        levelCompleted: false,
        ledStatus: 'idle',
        lastEvents: [],
        pendingRebase: null,
        editorSession: null,
        terminalOverlay: 'none',
      });
    },

    enterSandbox: () => {
      clearPendingVictoryTimer();
      const locale = currentLocale();
      const fresh = createInitialWorld({ withC1: true, hasRemote: false });
      const freshShell = createInitialShellState(getHeadCommitId(fresh.local));
      const ui = useUIStore.getState();
      ui.setSelectedCommitId(null);
      ui.setVictoryModalOpen(false);
      ui.setLevelMapOpen(false);
      ui.setIntroModalOpen(false);
      ui.setGoalModalOpen(false);

      set({
        mode: 'sandbox',
        activeLevelId: null,
        world: cloneWorld(fresh),
        initialWorld: cloneWorld(fresh),
        initialShell: cloneShellState(freshShell),
        goalWorld: null,
        shell: cloneShellState(freshShell),
        undoStack: [],
        terminalEntries: [makeSandboxBannerEntry(locale)],
        stepCount: 0,
        executedSubcommands: [],
        levelCompleted: false,
        ledStatus: 'idle',
        lastEvents: [],
        pendingRebase: null,
        editorSession: null,
        terminalOverlay: 'none',
      });
    },

    runCommand: (raw: string) => {
      const state = get();
      const locale = currentLocale();
      const trimmed = raw.trim();
      const prompt = getPromptDescriptor(state.world);

      if (!trimmed) {
        set({
          terminalEntries: [
            ...state.terminalEntries,
            {
              id: nextEntryId(),
              promptRef: prompt.ref,
              promptDetached: prompt.detached,
              promptCwd: state.shell.cwd,
              command: '',
              output: [],
              ok: true,
            },
          ],
        });
        return;
      }

      const nextHistory =
        state.commandHistory[state.commandHistory.length - 1] === trimmed
          ? state.commandHistory
          : [...state.commandHistory, trimmed];

      const records = useProgressStore.getState().records;
      const customLevels = useCustomLevelsStore.getState().customLevels;
      const allLevels = [...ALL_LEVELS, ...customLevels];
      const completedLevels = allLevels.filter((l) => records[l.id]?.completed).length;
      const optimalLevels = allLevels.filter((l) => records[l.id]?.isOptimal).length;
      const rawLevel = state.activeLevelId ? getLevelById(state.activeLevelId) : undefined;
      const localizedLevel = rawLevel ? getLocalizedLevel(rawLevel, locale) : undefined;

      const result = executeShellLine(state.world, state.shell, trimmed, {
        locale,
        commandHistory: state.commandHistory,
        mode: state.mode,
        activeLevelId: state.activeLevelId,
        levelTitle: localizedLevel?.title,
        stepCount: state.stepCount,
        completedLevels,
        totalLevels: allLevels.length,
        optimalLevels,
      });

      let nextEditorSession = state.editorSession;
      let nextOverlay = state.terminalOverlay;

      if (result.systemAction) {
        const ui = useUIStore.getState();
        switch (result.systemAction.type) {
          case 'CLEAR':
            set({
              terminalEntries: [],
              commandHistory: nextHistory,
              shell: result.shell,
              ledStatus: 'ok',
            });
            return;
          case 'UNDO':
            get().undo();
            set({ commandHistory: nextHistory });
            return;
          case 'RESET_LEVEL':
            get().resetWorkspace();
            set({ commandHistory: nextHistory });
            return;
          case 'OPEN_LEVELS':
            ui.setLevelMapOpen(true);
            break;
          case 'NEXT_LEVEL':
          case 'PREV_LEVEL': {
            const isNext = result.systemAction.type === 'NEXT_LEVEL';
            if (state.mode !== 'level' || !state.activeLevelId) {
              set({
                terminalEntries: [
                  ...state.terminalEntries,
                  {
                    id: nextEntryId(),
                    promptRef: prompt.ref,
                    promptDetached: prompt.detached,
                    promptCwd: state.shell.cwd,
                    command: trimmed,
                    output: [{ kind: 'warning', text: t(locale, 'term.levelNavSandbox') }],
                    ok: false,
                  },
                ],
                commandHistory: nextHistory,
                ledStatus: 'error',
              });
              return;
            }
            const targetLevel = isNext
              ? getNextLevel(state.activeLevelId)
              : getPrevLevel(state.activeLevelId);
            if (!targetLevel) {
              set({
                terminalEntries: [
                  ...state.terminalEntries,
                  {
                    id: nextEntryId(),
                    promptRef: prompt.ref,
                    promptDetached: prompt.detached,
                    promptCwd: state.shell.cwd,
                    command: trimmed,
                    output: [
                      {
                        kind: 'warning',
                        text: t(locale, isNext ? 'term.nextNoLevel' : 'term.prevNoLevel'),
                      },
                    ],
                    ok: false,
                  },
                ],
                commandHistory: nextHistory,
                ledStatus: 'error',
              });
              return;
            }
            get().startLevel(targetLevel.id, { openIntro: false });
            set({ commandHistory: nextHistory });
            return;
          }
          case 'ENTER_SANDBOX':
            get().enterSandbox();
            set({ commandHistory: nextHistory });
            return;
          case 'TOGGLE_GOAL':
            if (result.systemAction.mode === 'show') ui.setShowGoalPiP(true);
            else if (result.systemAction.mode === 'hide') ui.setShowGoalPiP(false);
            else ui.toggleGoalPiP();
            break;
          case 'OPEN_EDITOR':
            nextEditorSession = {
              filePath: result.systemAction.filePath,
              initialContent: result.systemAction.initialContent,
              readOnly: Boolean(result.systemAction.readOnly),
            };
            break;
          case 'RUN_MATRIX':
            nextOverlay = 'matrix';
            break;
          case 'RUN_SL':
            nextOverlay = 'sl';
            break;
          default:
            break;
        }
      }

      const newEntry: TerminalEntry = {
        id: nextEntryId(),
        promptRef: prompt.ref,
        promptDetached: prompt.detached,
        promptCwd: state.shell.cwd,
        command: trimmed,
        output: result.output,
        ok: result.ok,
      };

      const nextExecuted =
        result.executedGitSubcommands.length > 0
          ? Array.from(new Set([...state.executedSubcommands, ...result.executedGitSubcommands]))
          : state.executedSubcommands;

      if (result.interactiveRebase) {
        set({
          world: result.world,
          shell: result.shell,
          terminalEntries: [...state.terminalEntries, newEntry],
          commandHistory: nextHistory,
          pendingRebase: result.interactiveRebase,
          executedSubcommands: nextExecuted,
          ledStatus: 'ok',
          editorSession: nextEditorSession,
          terminalOverlay: nextOverlay,
        });
        return;
      }

      if (result.gitMutationCount > 0) {
        const nextStepCount = state.stepCount + result.gitMutationCount;
        const evalRes = evaluateLevelGoal(
          result.world,
          nextStepCount,
          nextExecuted,
          [...state.terminalEntries, newEntry],
          locale,
          result.events,
          result.shell
        );

        set({
          world: result.world,
          shell: result.shell,
          undoStack: [...state.undoStack, { world: state.world, shell: state.shell }],
          terminalEntries: evalRes.entries,
          commandHistory: nextHistory,
          stepCount: nextStepCount,
          executedSubcommands: nextExecuted,
          levelCompleted: evalRes.completed,
          ledStatus: result.ok ? 'ok' : 'error',
          lastEvents: result.events,
          editorSession: nextEditorSession,
          terminalOverlay: nextOverlay,
        });
        return;
      }

      const evalRes = result.ok
        ? evaluateLevelGoal(
            result.world,
            state.stepCount,
            nextExecuted,
            [...state.terminalEntries, newEntry],
            locale,
            result.events,
            result.shell
          )
        : { completed: state.levelCompleted, entries: [...state.terminalEntries, newEntry] };

      set({
        world: result.world,
        shell: result.shell,
        terminalEntries: evalRes.entries,
        commandHistory: nextHistory,
        executedSubcommands: nextExecuted,
        levelCompleted: evalRes.completed,
        ledStatus: result.ok ? 'ok' : 'error',
        lastEvents: result.events,
        editorSession: nextEditorSession,
        terminalOverlay: nextOverlay,
      });
    },

    saveEditorFile: (filePath: string, content: string) => {
      const state = get();
      const locale = currentLocale();
      const nextShell = cloneShellState(state.shell);
      ensureParentDirs(nextShell, filePath);
      nextShell.files[filePath] = content;
      const prompt = getPromptDescriptor(state.world);
      const lineCount = content.split('\n').length;
      set({
        shell: nextShell,
        ledStatus: 'ok',
        terminalEntries: [
          ...state.terminalEntries,
          {
            id: nextEntryId(),
            promptRef: prompt.ref,
            promptDetached: prompt.detached,
            promptCwd: state.shell.cwd,
            command: '',
            output: [
              {
                kind: 'success',
                text:
                  locale === 'zh'
                    ? `[已写入] ${filePath}（${lineCount} 行 · 可运行 git status / git diff 查看改动）`
                    : `[Wrote] ${filePath} (${lineCount} lines · try git status / git diff)`,
              },
            ],
            ok: true,
          },
        ],
      });
    },

    closeEditor: () => {
      set({ editorSession: null });
    },

    closeTerminalOverlay: () => {
      set({ terminalOverlay: 'none' });
    },

    interruptLine: (partialInput: string) => {
      const state = get();
      const prompt = getPromptDescriptor(state.world);
      set({
        terminalEntries: [
          ...state.terminalEntries,
          {
            id: nextEntryId(),
            promptRef: prompt.ref,
            promptDetached: prompt.detached,
            command: partialInput,
            output: [],
            ok: true,
            interrupted: true,
          },
        ],
        ledStatus: 'idle',
      });
    },

    confirmInteractiveRebase: (selected: string[] | InteractiveRebaseInstruction[]) => {
      const state = get();
      const locale = currentLocale();
      if (!state.pendingRebase) return;
      const res = applyInteractiveRebase(
        state.world,
        state.pendingRebase.ontoCommitId,
        selected,
        state.pendingRebase.sourceBranch,
        locale
      );
      const nextShell = cloneShellState(state.shell);
      const nextHeadTree = getHeadTree(res.world);
      if (Object.keys(nextHeadTree).length > 0) {
        nextShell.files = { ...nextHeadTree };
        nextShell.committedFiles = { ...nextHeadTree };
        nextShell.stagedFiles = {};
      }
      const prompt = getPromptDescriptor(state.world);
      const nextSteps = state.stepCount + 1;
      const nextExecuted = Array.from(new Set([...state.executedSubcommands, 'rebase']));
      const rebaseEntry: TerminalEntry = {
        id: nextEntryId(),
        promptRef: prompt.ref,
        promptDetached: prompt.detached,
        command: '',
        output: res.output,
        ok: res.ok,
      };
      const evalRes = evaluateLevelGoal(
        res.world,
        nextSteps,
        nextExecuted,
        [...state.terminalEntries, rebaseEntry],
        locale,
        res.events,
        nextShell
      );

      set({
        world: res.world,
        shell: nextShell,
        undoStack: [...state.undoStack, { world: state.world, shell: state.shell }],
        stepCount: nextSteps,
        executedSubcommands: nextExecuted,
        levelCompleted: evalRes.completed,
        pendingRebase: null,
        lastEvents: res.events,
        ledStatus: res.ok ? 'ok' : 'error',
        terminalEntries: evalRes.entries,
      });
    },

    cancelInteractiveRebase: () => {
      const state = get();
      const locale = currentLocale();
      const prompt = getPromptDescriptor(state.world);
      set({
        pendingRebase: null,
        terminalEntries: [
          ...state.terminalEntries,
          {
            id: nextEntryId(),
            promptRef: prompt.ref,
            promptDetached: prompt.detached,
            command: '',
            output: [{ kind: 'warning', text: t(locale, 'term.rebaseCancelled') }],
            ok: true,
          },
        ],
      });
    },

    undo: () => {
      const state = get();
      const locale = currentLocale();
      if (state.undoStack.length === 0) {
        const prompt = getPromptDescriptor(state.world);
        set({
          terminalEntries: [
            ...state.terminalEntries,
            {
              id: nextEntryId(),
              promptRef: prompt.ref,
              promptDetached: prompt.detached,
              command: 'undo',
              output: [{ kind: 'warning', text: t(locale, 'term.undoEmpty') }],
              ok: false,
            },
          ],
          ledStatus: 'error',
        });
        return;
      }

      clearPendingVictoryTimer();
      useUIStore.getState().setVictoryModalOpen(false);
      const prevSnap = state.undoStack[state.undoStack.length - 1];
      const prompt = getPromptDescriptor(state.world);
      set({
        world: prevSnap.world,
        shell: prevSnap.shell,
        undoStack: state.undoStack.slice(0, -1),
        stepCount: Math.max(0, state.stepCount - 1),
        levelCompleted: false,
        ledStatus: 'ok',
        terminalEntries: [
          ...state.terminalEntries,
          {
            id: nextEntryId(),
            promptRef: prompt.ref,
            promptDetached: prompt.detached,
            command: 'undo',
            output: [{ kind: 'info', text: t(locale, 'term.undoSuccess') }],
            ok: true,
          },
        ],
      });
    },

    resetWorkspace: () => {
      clearPendingVictoryTimer();
      const state = get();
      const locale = currentLocale();
      const fresh = cloneWorld(state.initialWorld);
      useUIStore.getState().setVictoryModalOpen(false);
      useUIStore.getState().setSelectedCommitId(null);

      const banner =
        state.mode === 'level' && state.activeLevelId
          ? makeLevelBannerEntry(state.activeLevelId, locale)
          : makeSandboxBannerEntry(locale);

      set({
        world: fresh,
        shell: cloneShellState(state.initialShell),
        undoStack: [],
        stepCount: 0,
        executedSubcommands: [],
        levelCompleted: false,
        pendingRebase: null,
        editorSession: null,
        terminalOverlay: 'none',
        ledStatus: 'idle',
        terminalEntries: [
          banner,
          {
            id: nextEntryId(),
            promptRef: getPromptDescriptor(fresh).ref,
            promptDetached: getPromptDescriptor(fresh).detached,
            command: 'reset',
            output: [{ kind: 'info', text: t(locale, 'term.resetSuccess') }],
            ok: true,
          },
        ],
      });
    },

    clearTerminal: () => {
      set({ terminalEntries: [] });
    },
  };
});

// Persist active workspace session (mode, level, DAG state, undo stack, terminal history) to localStorage
useWorkspaceStore.subscribe((state, prevState) => {
  if (
    state.mode !== prevState.mode ||
    state.activeLevelId !== prevState.activeLevelId ||
    state.world !== prevState.world ||
    state.shell !== prevState.shell ||
    state.undoStack !== prevState.undoStack ||
    state.terminalEntries !== prevState.terminalEntries ||
    state.commandHistory !== prevState.commandHistory ||
    state.stepCount !== prevState.stepCount ||
    state.executedSubcommands !== prevState.executedSubcommands ||
    state.levelCompleted !== prevState.levelCompleted
  ) {
    saveWorkspaceSnapshot(state);
  }
});

// Keep the untouched welcome banner synchronized when the user switches UI language
useLocaleStore.subscribe((localeState, prevLocaleState) => {
  if (localeState.locale === prevLocaleState.locale) return;
  const ws = useWorkspaceStore.getState();
  if (ws.terminalEntries.length === 1 && ws.terminalEntries[0].command === '') {
    const refreshedBanner =
      ws.mode === 'level' && ws.activeLevelId
        ? makeLevelBannerEntry(ws.activeLevelId, localeState.locale)
        : makeSandboxBannerEntry(localeState.locale);
    useWorkspaceStore.setState({ terminalEntries: [refreshedBanner] });
  }
});
