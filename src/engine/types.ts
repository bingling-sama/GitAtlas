export interface CommitFileChange {
  path: string;
  status: 'added' | 'modified' | 'deleted';
  additions: number;
  deletions: number;
}

export interface CommitNode {
  id: string;
  parents: string[];
  message?: string;
  /** File-tree snapshot at this commit (repo-relative path -> file content) */
  tree?: Record<string, string>;
  /** Original commit ID if this commit was copied via rebase or cherry-pick */
  originId?: string;
  /** Commit ID that this commit reverts (if created via git revert) */
  revertsId?: string;
  /** Monotonically increasing sequence number for deterministic ordering */
  createdAtSeq: number;
}

export type HeadState =
  | { type: 'branch'; ref: string }
  | { type: 'detached'; commitId: string };

export interface BranchRef {
  name: string;
  target: string;
  upstream?: string;
}

export interface TagRef {
  name: string;
  target: string;
}

export interface RepoState {
  commits: Record<string, CommitNode>;
  branches: Record<string, BranchRef>;
  tags: Record<string, TagRef>;
  remoteBranches: Record<string, BranchRef>;
  head: HeadState;
  commitSeq: number;
  /** Optional list of protected branch names that reject direct pushes (e.g. Locked Main level) */
  lockedBranches?: string[];
}

export interface WorldState {
  local: RepoState;
  origin: RepoState | null;
}

export type AnimationEvent =
  | { type: 'COMMIT_CREATED'; repo: 'local' | 'origin'; commitId: string; parentIds: string[] }
  | { type: 'COMMIT_COPIED'; repo: 'local' | 'origin'; fromCommitId: string; newCommitId: string }
  | { type: 'REF_MOVED'; repo: 'local' | 'origin'; refType: 'head' | 'branch' | 'remoteBranch'; name: string; fromCommitId?: string; toCommitId: string }
  | { type: 'BRANCH_CREATED'; repo: 'local' | 'origin'; name: string; commitId: string }
  | { type: 'BRANCH_DELETED'; repo: 'local' | 'origin'; name: string }
  | { type: 'TAG_CREATED'; repo: 'local' | 'origin'; name: string; commitId: string }
  | { type: 'REMOTE_TRANSFER'; direction: 'fetch' | 'push'; commitIds: string[] };

export type OutputLineKind = 'git' | 'success' | 'info' | 'warning' | 'error' | 'hint' | 'note';

export interface CommandOutputLine {
  kind: OutputLineKind;
  text: string;
}

export type SystemAction =
  | { type: 'CLEAR' }
  | { type: 'UNDO' }
  | { type: 'RESET_LEVEL' }
  | { type: 'TOGGLE_GOAL'; mode: 'toggle' | 'show' | 'hide' }
  | { type: 'OPEN_LEVELS' }
  | { type: 'NEXT_LEVEL' }
  | { type: 'PREV_LEVEL' }
  | { type: 'ENTER_SANDBOX' }
  | { type: 'SHOW_HELP' }
  | { type: 'OPEN_EDITOR'; filePath: string; initialContent: string; readOnly?: boolean }
  | { type: 'RUN_MATRIX' }
  | { type: 'RUN_SL' };

export type InteractiveRebaseAction = 'pick' | 'reword' | 'squash' | 'fixup' | 'drop';

export interface InteractiveRebaseInstruction {
  commitId: string;
  action: InteractiveRebaseAction;
  /** Custom commit message when action is 'reword' or 'squash' */
  message?: string;
}

export interface InteractiveRebaseEntry {
  commitId: string;
  message?: string;
  originId?: string;
}

export interface InteractiveRebaseRequest {
  ontoCommitId: string;
  ontoLabel: string;
  sourceBranch: string | null;
  entries: InteractiveRebaseEntry[];
}

export interface ExecutionResult {
  ok: boolean;
  world: WorldState;
  events: AnimationEvent[];
  output: CommandOutputLine[];
  /** True when the command actually mutated repository state (counts toward level step count) */
  isGitMutation: boolean;
  systemAction?: SystemAction;
  interactiveRebase?: InteractiveRebaseRequest;
}

export interface ParsedCommand {
  raw: string;
  program: string;
  subcommand?: string;
  flags: Record<string, string | boolean>;
  args: string[];
}

export interface AutocompleteResult {
  ghostSuffix: string;
  candidates: string[];
  replaceStart: number;
}
