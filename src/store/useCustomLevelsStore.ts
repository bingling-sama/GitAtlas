import { create } from 'zustand';
import type { LevelDefinition } from '@/levels/schema';

const STORAGE_KEY = 'git-atlas:custom-levels-v1';

interface CustomLevelsState {
  customLevels: LevelDefinition[];
  addOrUpdateCustomLevel: (level: LevelDefinition) => void;
  deleteCustomLevel: (id: string) => void;
}

function loadCustomLevels(): LevelDefinition[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as LevelDefinition[];
    }
  } catch {
    // Ignore invalid storage data
  }
  return [];
}

function saveCustomLevels(levels: LevelDefinition[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(levels));
  } catch {
    // Ignore storage errors
  }
}

export const useCustomLevelsStore = create<CustomLevelsState>((set) => ({
  customLevels: loadCustomLevels(),

  addOrUpdateCustomLevel: (level) =>
    set((state) => {
      const idx = state.customLevels.findIndex((l) => l.id === level.id);
      const next =
        idx >= 0
          ? state.customLevels.map((l, i) => (i === idx ? level : l))
          : [...state.customLevels, level];
      saveCustomLevels(next);
      return { customLevels: next };
    }),

  deleteCustomLevel: (id) =>
    set((state) => {
      const next = state.customLevels.filter((l) => l.id !== id);
      saveCustomLevels(next);
      return { customLevels: next };
    }),
}));
