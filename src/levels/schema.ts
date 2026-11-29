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
      type: 'origin-shell';
      cmd: string;
    }
  | {
      type: 'lock-origin-branch';
      branch: string;
    };

export type ChallengeDifficulty = 'intermediate' | 'hard' | 'expert';

export type ChallengeTag =
  | 'workspace'
  | 'remote'
  | 'conflict'
  | 'history'
  | 'rescue';

export interface ChallengeAuthor {
  name: string;
  github?: string;
}

export interface ChallengeMeta {
  difficulty: ChallengeDifficulty;
  tags: ChallengeTag[];
  source: 'builtin' | 'community';
  author?: ChallengeAuthor;
  /** Optional human-readable acceptance checklist shown in GoalPiP & Goal modal */
  acceptanceCriteria?: string[];
}

export interface LevelInlineEnTranslation {
  title: string;
  subtitle: string;
  introSlides: IntroSlide[];
  hints: string[];
  acceptanceCriteria?: string[];
}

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
  setupShellSteps?: LevelStep[];
  /** Commands executed from the starting state to construct the visual goal tree */
  goalSteps: LevelStep[];
  /** Verified optimal solution steps (tested automatically in Vitest!) */
  solutionSteps: LevelStep[];
  compareOptions?: CompareOptions;
  introSlides: IntroSlide[];
  hints: string[];
  /** Challenge track metadata (difficulty, tags, author, acceptance checklist) */
  challenge?: ChallengeMeta;
  /** Co-located English translation so community PRs stay single-file and conflict-free */
  i18n?: {
    en: LevelInlineEnTranslation;
  };
}

export interface ChapterDefinition {
  id: string;
  track: 'main' | 'remote' | 'modern' | 'challenge';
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
