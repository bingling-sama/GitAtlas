import { create } from 'zustand';

const SPLIT_STORAGE_KEY = 'git-atlas:split-width-pct';
const MOBILE_SPLIT_STORAGE_KEY = 'git-atlas:mobile-dag-height-pct';
const GOAL_PIP_STORAGE_KEY = 'git-atlas:show-goal-pip';
const GOAL_DOCK_MODE_STORAGE_KEY = 'git-atlas:goal-dock-mode';
const GOAL_DOCK_HEIGHT_STORAGE_KEY = 'git-atlas:goal-dock-height';
const WORKSPACE_STORAGE_KEY = 'git-atlas:workspace-v1';
const PROGRESS_STORAGE_KEY = 'git-atlas:progress-v1';
const DEFAULT_SPLIT_PCT = 35;
const DEFAULT_MOBILE_DAG_PCT = 46;
const DEFAULT_GOAL_DOCK_HEIGHT = 300;

export type MobileRemoteView = 'local' | 'origin' | 'split';
export type GoalDockMode = 'float' | 'top' | 'bottom';

function loadSavedSplitPct(): number {
  if (typeof window === 'undefined') return DEFAULT_SPLIT_PCT;
  try {
    const raw = window.localStorage.getItem(SPLIT_STORAGE_KEY);
    if (!raw) return DEFAULT_SPLIT_PCT;
    const num = Number.parseFloat(raw);
    if (Number.isFinite(num) && num >= 20 && num <= 60) {
      return num;
    }
  } catch {
    // Ignore storage quota / privacy errors
  }
  return DEFAULT_SPLIT_PCT;
}

function loadSavedMobileDagPct(): number {
  if (typeof window === 'undefined') return DEFAULT_MOBILE_DAG_PCT;
  try {
    const raw = window.localStorage.getItem(MOBILE_SPLIT_STORAGE_KEY);
    if (!raw) return DEFAULT_MOBILE_DAG_PCT;
    const num = Number.parseFloat(raw);
    if (Number.isFinite(num) && num >= 24 && num <= 68) {
      return num;
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_MOBILE_DAG_PCT;
}

function loadSavedShowGoalPiP(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(GOAL_PIP_STORAGE_KEY);
    if (raw === '0' || raw === 'false') return false;
  } catch {
    // Ignore storage errors
  }
  return true;
}

function loadSavedGoalDockMode(): GoalDockMode {
  if (typeof window === 'undefined') return 'float';
  try {
    const raw = window.localStorage.getItem(GOAL_DOCK_MODE_STORAGE_KEY);
    if (raw === 'float' || raw === 'top' || raw === 'bottom') {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return 'float';
}

function loadSavedGoalDockHeight(): number {
  if (typeof window === 'undefined') return DEFAULT_GOAL_DOCK_HEIGHT;
  try {
    const raw = window.localStorage.getItem(GOAL_DOCK_HEIGHT_STORAGE_KEY);
    if (!raw) return DEFAULT_GOAL_DOCK_HEIGHT;
    const num = Number.parseFloat(raw);
    if (Number.isFinite(num) && num >= 160 && num <= 480) {
      return num;
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_GOAL_DOCK_HEIGHT;
}

function shouldOpenIntroOnStartup(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    if (window.localStorage.getItem(WORKSPACE_STORAGE_KEY)) return false;
    const rawProgress = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (rawProgress && rawProgress !== '{}') return false;
  } catch {
    // Ignore storage errors
  }
  return true;
}

interface UIState {
  terminalWidthPct: number;
  mobileDagHeightPct: number;
  mobileRemoteView: MobileRemoteView;
  selectedCommitId: string | null;
  showCheatsheet: boolean;
  showGoalPiP: boolean;
  goalDockMode: GoalDockMode;
  goalDockHeight: number;
  goalModalOpen: boolean;
  levelMapOpen: boolean;
  levelBuilderOpen: boolean;
  introModalOpen: boolean;
  victoryModalOpen: boolean;
  revealedHintsCount: number;

  setTerminalWidthPct: (pct: number) => void;
  resetTerminalWidth: () => void;
  setMobileDagHeightPct: (pct: number) => void;
  resetMobileDagHeight: () => void;
  setMobileRemoteView: (view: MobileRemoteView) => void;
  setSelectedCommitId: (id: string | null) => void;
  toggleCheatsheet: () => void;
  setShowGoalPiP: (show: boolean) => void;
  toggleGoalPiP: () => void;
  setGoalDockMode: (mode: GoalDockMode) => void;
  setGoalDockHeight: (height: number) => void;
  resetGoalDockHeight: () => void;
  setGoalModalOpen: (open: boolean) => void;
  setLevelMapOpen: (open: boolean) => void;
  setLevelBuilderOpen: (open: boolean) => void;
  setIntroModalOpen: (open: boolean) => void;
  setVictoryModalOpen: (open: boolean) => void;
  revealNextHint: () => void;
  resetHints: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  terminalWidthPct: loadSavedSplitPct(),
  mobileDagHeightPct: loadSavedMobileDagPct(),
  mobileRemoteView: 'local',
  selectedCommitId: null,
  showCheatsheet: false,
  showGoalPiP: loadSavedShowGoalPiP(),
  goalDockMode: loadSavedGoalDockMode(),
  goalDockHeight: loadSavedGoalDockHeight(),
  goalModalOpen: false,
  levelMapOpen: false,
  levelBuilderOpen: false,
  introModalOpen: shouldOpenIntroOnStartup(),
  victoryModalOpen: false,
  revealedHintsCount: 0,

  setTerminalWidthPct: (pct: number) => {
    const clamped = Math.min(58, Math.max(22, pct));
    try {
      window.localStorage.setItem(SPLIT_STORAGE_KEY, clamped.toFixed(2));
    } catch {
      // Ignore storage errors
    }
    set({ terminalWidthPct: clamped });
  },

  resetTerminalWidth: () => {
    try {
      window.localStorage.setItem(SPLIT_STORAGE_KEY, String(DEFAULT_SPLIT_PCT));
    } catch {
      // Ignore
    }
    set({ terminalWidthPct: DEFAULT_SPLIT_PCT });
  },

  setMobileDagHeightPct: (pct: number) => {
    const clamped = Math.min(68, Math.max(24, pct));
    try {
      window.localStorage.setItem(MOBILE_SPLIT_STORAGE_KEY, clamped.toFixed(2));
    } catch {
      // Ignore storage errors
    }
    set({ mobileDagHeightPct: clamped });
  },

  resetMobileDagHeight: () => {
    try {
      window.localStorage.setItem(MOBILE_SPLIT_STORAGE_KEY, String(DEFAULT_MOBILE_DAG_PCT));
    } catch {
      // Ignore
    }
    set({ mobileDagHeightPct: DEFAULT_MOBILE_DAG_PCT });
  },

  setMobileRemoteView: (view) => set({ mobileRemoteView: view }),

  setSelectedCommitId: (id) => set({ selectedCommitId: id }),
  toggleCheatsheet: () => set((s) => ({ showCheatsheet: !s.showCheatsheet })),
  setShowGoalPiP: (show) => {
    try {
      window.localStorage.setItem(GOAL_PIP_STORAGE_KEY, show ? '1' : '0');
    } catch {
      // Ignore
    }
    set({ showGoalPiP: show });
  },
  toggleGoalPiP: () =>
    set((s) => {
      const next = !s.showGoalPiP;
      try {
        window.localStorage.setItem(GOAL_PIP_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore
      }
      return { showGoalPiP: next };
    }),
  setGoalDockMode: (mode) => {
    try {
      window.localStorage.setItem(GOAL_DOCK_MODE_STORAGE_KEY, mode);
    } catch {
      // Ignore
    }
    set({ goalDockMode: mode });
  },
  setGoalDockHeight: (height) => {
    const clamped = Math.round(Math.min(480, Math.max(160, height)));
    try {
      window.localStorage.setItem(GOAL_DOCK_HEIGHT_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore
    }
    set({ goalDockHeight: clamped });
  },
  resetGoalDockHeight: () => {
    try {
      window.localStorage.setItem(GOAL_DOCK_HEIGHT_STORAGE_KEY, String(DEFAULT_GOAL_DOCK_HEIGHT));
    } catch {
      // Ignore
    }
    set({ goalDockHeight: DEFAULT_GOAL_DOCK_HEIGHT });
  },
  setGoalModalOpen: (open) => set({ goalModalOpen: open }),
  setLevelMapOpen: (open) => set({ levelMapOpen: open }),
  setLevelBuilderOpen: (open) => set({ levelBuilderOpen: open }),
  setIntroModalOpen: (open) => set({ introModalOpen: open }),
  setVictoryModalOpen: (open) => set({ victoryModalOpen: open }),
  revealNextHint: () => set((s) => ({ revealedHintsCount: s.revealedHintsCount + 1 })),
  resetHints: () => set({ revealedHintsCount: 0 }),
}));
