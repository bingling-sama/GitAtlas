import type { CompareOptions } from '@/engine/comparator';
import type { InteractiveRebaseInstruction, WorldState } from '@/engine/types';
import type { ShellState } from '@/engine/vfs';

export type LevelStep =
  | string
  | {
      type: 'interactive-rebase';
      onto: string;
      picks?: string[];
      instructions?: InteractiveRebaseInstruction[];
      sourceBranch?: string | null;
    }
  | {
      type: 'origin-cmd';
      cmd: string;
    }
  | {
      type: 'lock-origin-branch';
      branch: string;
    };

export interface IntroSlide {
  title: string;
  body: string;
  commandExample?: string;
  note?: string;
  /** Highlights where GitAtlas simulation differs from real-world Git and how real Git behaves */
  realGitNote?: string;
}

export interface LevelDefinition {
  id: string;
  chapterId: string;
  order: number;
  title: string;
  subtitle: string;
  optimalSteps: number;
  withInitialC1?: boolean;
  hasRemote?: boolean;
  /** Commands executed from fresh world to construct the starting state of the level */
  setupSteps: LevelStep[];
  /** Optional shell commands (file edits, staged changes, conflicts, reflog) run via shellEngine to seed starting state */
  setupShellSteps?: string[];
  /** Commands executed from the starting state to construct the visual goal tree */
  goalSteps: LevelStep[];
  /** Verified optimal solution steps (tested automatically in Vitest!) */
  solutionSteps: LevelStep[];
  compareOptions?: CompareOptions;
  introSlides: IntroSlide[];
  hints: string[];
}

export interface ChapterDefinition {
  id: string;
  track: 'main' | 'remote' | 'modern';
  order: number;
  title: string;
  subtitle: string;
  badge: string;
  levels: LevelDefinition[];
}

export interface BuiltLevelWorlds {
  initialWorld: WorldState;
  goalWorld: WorldState;
  initialShell: ShellState;
}
