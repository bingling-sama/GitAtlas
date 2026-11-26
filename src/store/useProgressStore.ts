import { create } from 'zustand';

const STORAGE_KEY = 'git-atlas:progress-v1';

export interface LevelProgressRecord {
  completed: boolean;
  bestSteps: number;
  isOptimal: boolean;
}

interface ProgressState {
  records: Record<string, LevelProgressRecord>;
  recordCompletion: (levelId: string, steps: number, optimalSteps: number) => void;
  resetProgress: () => void;
}

function loadRecords(): Record<string, LevelProgressRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, LevelProgressRecord>;
    }
  } catch {
    // Ignore storage read errors
  }
  return {};
}

function saveRecords(records: Record<string, LevelProgressRecord>) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage write errors
  }
}

export const useProgressStore = create<ProgressState>((set) => ({
  records: loadRecords(),

  recordCompletion: (levelId, steps, optimalSteps) =>
    set((state) => {
      const prev = state.records[levelId];
      const isOptimal = steps <= optimalSteps;
      const bestSteps = prev ? Math.min(prev.bestSteps, steps) : steps;
      const nextRecords: Record<string, LevelProgressRecord> = {
        ...state.records,
        [levelId]: {
          completed: true,
          bestSteps,
          isOptimal: Boolean(prev?.isOptimal || isOptimal),
        },
      };
      saveRecords(nextRecords);
      return { records: nextRecords };
    }),

  resetProgress: () => {
    saveRecords({});
    set({ records: {} });
  },
}));
