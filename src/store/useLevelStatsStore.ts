import { create } from 'zustand';
import type { LevelStats } from '@/lib/counter';

interface LevelStatsState {
  /** 当前统计所属的关卡 id；浮层只在它等于 activeLevelId 时显示 */
  levelId: string | null;
  stats: LevelStats | null;
  setLevelStats: (levelId: string, stats: LevelStats) => void;
}

export const useLevelStatsStore = create<LevelStatsState>((set) => ({
  levelId: null,
  stats: null,
  setLevelStats: (levelId, stats) => set({ levelId, stats }),
}));
