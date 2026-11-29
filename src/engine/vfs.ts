import { formatUnifiedDiff } from './diffEngine';
import { getHeadCommitId } from './refResolver';
import type { CommandOutputLine, WorldState } from './types';

export interface StashEntry {
  id: number;
  message: string;
  branch: string;
  files: Record<string, string>;
  /** Committed baseline when the stash was created so pop/apply only replays changed files */
  baseFiles?: Record<string, string>;
  stagedFiles: Record<string, string | null>;
}

export interface ReflogEntry {
  commitId: string;
  action: string;
  detail: string;
}

export interface PendingGitOp {
  kind: 'merge' | 'rebase' | 'cherry-pick';
  targetRef: string;
  targetCommitId: string;
  conflictFiles: string[];
  /** Snapshot before the conflicting operation for `--abort` */
  abortWorld: WorldState;
  abortFiles: Record<string, string>;
  abortStaged: Record<string, string | null>;
  /** Remaining commit IDs to replay when kind === 'rebase' */
  remainingRebaseCommits?: string[];
  rebaseSourceBranch?: string | null;
}

export interface BisectState {
  active: boolean;
  badCommitId?: string;
  goodCommitIds: string[];
  origHead: WorldState['local']['head'];
  candidates: string[];
  stepsRemaining: number;
}

export interface ShellState {
  /** Normalized directory path relative to repo root, e.g. "/" or "/src" */
  cwd: string;
  /** Working directory files (keyed by repo-relative path without leading slash, e.g. "src/app.ts") */
  files: Record<string, string>;
  /** Explicit directories (repo-relative without leading slash, e.g. "src", "docs") */
  dirs: string[];
  /** Baseline committed snapshot (kept synced with HEAD commit tree) */
  committedFiles: Record<string, string>;
  /** Staged overrides: string = staged content, null = staged deletion */
  stagedFiles: Record<string, string | null>;
  stashes: StashEntry[];
  /** Active unresolved merge / rebase / cherry-pick conflict state */
  pendingOp?: PendingGitOp | null;
  /** Active git bisect session */
  bisect?: BisectState | null;
  env: Record<string, string>;
  aliases: Record<string, string>;
  gitConfig: Record<string, string>;
  reflog: ReflogEntry[];
  lastExitCode: number;
  bootTime: number;
}

export const DEFAULT_ALIASES: Record<string, string> = {
  ll: 'ls -la',
  la: 'ls -a',
  gst: 'git status',
  gco: 'git checkout',
  gsw: 'git switch',
  gbr: 'git branch',
  glg: 'git log --graph --oneline --all',
  gcm: 'git commit',
};

export function createStarterFiles(): Record<string, string> {
  return {
    'README.md': [
      '# GitAtlas Playground',
      '',
      'Welcome to the interactive Git + Unix virtual terminal!',
      'Try editing files with `nano README.md` or `echo "hi" >> notes.txt`,',
      'then inspect changes with `git status`, `git diff`, `git add .`, and `git commit`.',
      '',
      'Fun commands to try: neofetch, fortune | cowsay, tree, sl, matrix, figlet GIT',
    ].join('\n'),
    'package.json': JSON.stringify(
      {
        name: 'git-atlas-repo',
        version: '1.0.0',
        private: true,
        scripts: {
          dev: 'vite',
          test: 'vitest run',
        },
      },
      null,
      2
    ),
    '.gitignore': 'node_modules/\ndist/\n.DS_Store\n*.log\n',
    'src/app.ts': [
      'export function greet(branch: string): string {',
      '  return `Hello from ${branch} on GitAtlas!`;',
      '}',
      '',
      'console.log(greet("main"));',
    ].join('\n'),
    'src/dag.ts': [
      'export interface Commit {',
      '  id: string;',
      '  parents: string[];',
      '}',
      '',
      'export function isMergeCommit(c: Commit): boolean {',
      '  return c.parents.length > 1;',
      '}',
    ].join('\n'),
    'docs/cheatsheet.txt': [
      'Quick Shell & Git Tips:',
      '  1. Chain commands:  git switch -c feat && git commit',
      '  2. Pipe output:     git log --all | grep C1',
      '  3. Redirect output: echo "todo" > todo.txt',
      '  4. Inspect .git:    cat .git/HEAD',
      '  5. Edit files:      nano README.md',
    ].join('\n'),
  };
}

/** Returns the committed file tree for the current HEAD commit (falling back to starter files) */
export function getHeadTree(world: WorldState): Record<string, string> {
  const headId = getHeadCommitId(world.local);
  const headCommit = world.local.commits[headId];
  return headCommit?.tree ? { ...headCommit.tree } : createStarterFiles();
}

export function createInitialShellState(
  initialCommitId = 'C1',
  initialTree?: Record<string, string>
): ShellState {
  const starterFiles = initialTree ? { ...initialTree } : createStarterFiles();
  const dirSet = new Set<string>(['src', 'docs']);
  for (const key of Object.keys(starterFiles)) {
    const parts = key.split('/');
    for (let i = 1; i < parts.length; i++) {
      dirSet.add(parts.slice(0, i).join('/'));
    }
  }

  return {
    cwd: '/',
    files: { ...starterFiles },
    dirs: Array.from(dirSet),
    committedFiles: { ...starterFiles },
    stagedFiles: {},
    stashes: [],
    pendingOp: null,
    bisect: null,
    env: {
      USER: 'git-explorer',
      HOME: '/home/git-explorer',
      SHELL: '/bin/zsh',
      TERM: 'xterm-256color',
      EDITOR: 'nano',
      LANG: 'zh_CN.UTF-8',
    },
    aliases: { ...DEFAULT_ALIASES },
    gitConfig: {
      'user.name': 'Git Explorer',
      'user.email': 'explorer@gitatlas.dev',
      'init.defaultBranch': 'main',
      'core.editor': 'nano',
      'color.ui': 'auto',
    },
    reflog: [
      {
        commitId: initialCommitId,
        action: 'checkout',
        detail: 'initial repository state',
      },
    ],
    lastExitCode: 0,
    bootTime: Date.now(),
  };
}

export function cloneShellState(shell: ShellState): ShellState {
  return structuredClone(shell);
}

/**
 * Resolves a user-supplied path against cwd into a normalized repo-relative path:
 * - "/" represents repo root
 * - "/src/app.ts" -> key "src/app.ts"
 */
export function normalizePath(cwd: string, rawPath: string): string {
  const input = rawPath.trim();
  if (!input || input === '.') return cwd;
  if (input === '~' || input === '~/repo' || input === '~/local') return '/';
  let expanded = input;
  if (expanded.startsWith('~/repo/')) {
    expanded = '/' + expanded.slice('~/repo/'.length);
  } else if (expanded.startsWith('~/local/')) {
    expanded = '/' + expanded.slice('~/local/'.length);
  } else if (expanded.startsWith('~/')) {
    expanded = '/' + expanded.slice(2);
  }

  const baseParts = expanded.startsWith('/') ? [] : cwd.split('/').filter(Boolean);
  const segs = expanded.split('/').filter(Boolean);

  for (const seg of segs) {
    if (seg === '.') continue;
    if (seg === '..') {
      baseParts.pop();
    } else {
      baseParts.push(seg);
    }
  }

  return baseParts.length === 0 ? '/' : `/${baseParts.join('/')}`;
}

export function pathToKey(absPath: string): string {
  return absPath.replace(/^\/+/, '').replace(/\/+$/, '');
}

/** Synthesizes live read-only `.git/*` files directly from WorldState */
export function getVirtualGitFiles(world: WorldState, shell: ShellState): Record<string, string> {
  const repo = world.local;
  const out: Record<string, string> = {};

  out['.git/HEAD'] =
    repo.head.type === 'branch'
      ? `ref: refs/heads/${repo.head.ref}\n`
      : `${repo.head.commitId}\n`;

  const configLines = [
    '[core]',
    '\trepositoryformatversion = 0',
    '\tfilemode = true',
    `\teditor = ${shell.gitConfig['core.editor'] ?? 'nano'}`,
    '[user]',
    `\tname = ${shell.gitConfig['user.name'] ?? 'Git Explorer'}`,
    `\temail = ${shell.gitConfig['user.email'] ?? 'explorer@gitatlas.dev'}`,
  ];
  if (world.origin) {
    configLines.push(
      '[remote "origin"]',
      '\turl = https://gitatlas.dev/virtual/origin.git',
      '\tfetch = +refs/heads/*:refs/remotes/origin/*'
    );
  }
  for (const b of Object.values(repo.branches)) {
    if (b.upstream) {
      configLines.push(
        `[branch "${b.name}"]`,
        '\tremote = origin',
        `\tmerge = refs/heads/${b.upstream.replace(/^o\//, '')}`
      );
    }
  }
  out['.git/config'] = configLines.join('\n') + '\n';
  out['.git/description'] = 'GitAtlas interactive visual Git repository\n';

  for (const b of Object.values(repo.branches)) {
    out[`.git/refs/heads/${b.name}`] = `${b.target}\n`;
  }
  for (const tg of Object.values(repo.tags)) {
    out[`.git/refs/tags/${tg.name}`] = `${tg.target}\n`;
  }
  for (const rb of Object.values(repo.remoteBranches)) {
    const clean = rb.name.replace(/^o\//, '');
    out[`.git/refs/remotes/origin/${clean}`] = `${rb.target}\n`;
  }

  return out;
}

/** Returns merged map of user files + dynamic read-only `.git/*` files */
export function getAllReadableFiles(
  shell: ShellState,
  world: WorldState
): Record<string, string> {
  return {
    ...shell.files,
    ...getVirtualGitFiles(world, shell),
  };
}

/** Collects all known directories (explicit + parent dirs of all files + .git) */
export function getAllDirs(shell: ShellState, world: WorldState): Set<string> {
  const dirSet = new Set<string>(shell.dirs);
  const allFiles = getAllReadableFiles(shell, world);
  for (const fileKey of Object.keys(allFiles)) {
    const parts = fileKey.split('/');
    for (let i = 1; i < parts.length; i++) {
      dirSet.add(parts.slice(0, i).join('/'));
    }
  }
  return dirSet;
}

export function isDirectory(shell: ShellState, world: WorldState, absPath: string): boolean {
  if (absPath === '/') return true;
  const key = pathToKey(absPath);
  return getAllDirs(shell, world).has(key);
}

export function fileExists(shell: ShellState, world: WorldState, absPath: string): boolean {
  const key = pathToKey(absPath);
  const allFiles = getAllReadableFiles(shell, world);
  return key in allFiles;
}

export function readFile(shell: ShellState, world: WorldState, absPath: string): string | null {
  const key = pathToKey(absPath);
  const allFiles = getAllReadableFiles(shell, world);
  return key in allFiles ? allFiles[key] : null;
}

export function ensureParentDirs(shell: ShellState, fileKey: string): void {
  const parts = fileKey.split('/');
  for (let i = 1; i < parts.length; i++) {
    const dir = parts.slice(0, i).join('/');
    if (!shell.dirs.includes(dir)) {
      shell.dirs.push(dir);
    }
  }
}

export interface DirEntry {
  name: string;
  isDir: boolean;
  size: number;
  hidden: boolean;
}

export function listDirectory(
  shell: ShellState,
  world: WorldState,
  absDirPath: string,
  includeHidden = false
): DirEntry[] {
  const prefix = absDirPath === '/' ? '' : `${pathToKey(absDirPath)}/`;
  const allFiles = getAllReadableFiles(shell, world);
  const allDirs = getAllDirs(shell, world);

  const seen = new Map<string, DirEntry>();

  for (const dirKey of allDirs) {
    if (!dirKey.startsWith(prefix)) continue;
    const rest = dirKey.slice(prefix.length);
    if (!rest || rest.includes('/')) continue;
    const hidden = rest.startsWith('.');
    if (hidden && !includeHidden) continue;
    seen.set(rest, { name: rest, isDir: true, size: 4096, hidden });
  }

  for (const [fileKey, content] of Object.entries(allFiles)) {
    if (!fileKey.startsWith(prefix)) continue;
    const rest = fileKey.slice(prefix.length);
    if (!rest || rest.includes('/')) continue;
    const hidden = rest.startsWith('.');
    if (hidden && !includeHidden) continue;
    seen.set(rest, { name: rest, isDir: false, size: content.length, hidden });
  }

  return Array.from(seen.values()).sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export function buildTreeLines(
  shell: ShellState,
  world: WorldState,
  absDirPath: string,
  includeHidden = false
): { lines: string[]; dirCount: number; fileCount: number } {
  const rootLabel = absDirPath === '/' ? '.' : absDirPath.replace(/^\//, '');
  const lines: string[] = [rootLabel];
  let dirCount = 0;
  let fileCount = 0;

  function walk(dirPath: string, prefix: string, depth: number) {
    if (depth > 5) return;
    const entries = listDirectory(shell, world, dirPath, includeHidden);
    entries.forEach((entry, idx) => {
      const isLast = idx === entries.length - 1;
      const connector = isLast ? '└── ' : '├── ';
      lines.push(`${prefix}${connector}${entry.name}${entry.isDir ? '/' : ''}`);
      if (entry.isDir) {
        dirCount += 1;
        const childPath = dirPath === '/' ? `/${entry.name}` : `${dirPath}/${entry.name}`;
        walk(childPath, `${prefix}${isLast ? '    ' : '│   '}`, depth + 1);
      } else {
        fileCount += 1;
      }
    });
  }

  walk(absDirPath, '', 0);
  return { lines, dirCount, fileCount };
}

export interface WorkingTreeSummary {
  stagedAdded: string[];
  stagedModified: string[];
  stagedDeleted: string[];
  unstagedModified: string[];
  unstagedDeleted: string[];
  untracked: string[];
  hasStaged: boolean;
  hasUnstaged: boolean;
  isDirty: boolean;
}

export function getWorkingTreeSummary(shell: ShellState): WorkingTreeSummary {
  const stagedAdded: string[] = [];
  const stagedModified: string[] = [];
  const stagedDeleted: string[] = [];
  const unstagedModified: string[] = [];
  const unstagedDeleted: string[] = [];
  const untracked: string[] = [];

  const allKeys = new Set<string>([
    ...Object.keys(shell.committedFiles),
    ...Object.keys(shell.stagedFiles),
    ...Object.keys(shell.files),
  ]);

  for (const key of Array.from(allKeys).sort()) {
    const inCommitted = key in shell.committedFiles;
    const committedVal = shell.committedFiles[key];
    const hasStagedOverride = key in shell.stagedFiles;
    const stagedVal = shell.stagedFiles[key];
    const inWork = key in shell.files;
    const workVal = shell.files[key];

    // Index vs HEAD
    if (hasStagedOverride) {
      if (stagedVal === null) {
        if (inCommitted) stagedDeleted.push(key);
      } else if (!inCommitted) {
        stagedAdded.push(key);
      } else if (stagedVal !== committedVal) {
        stagedModified.push(key);
      }
    }

    // Working tree vs Index
    const indexHas = hasStagedOverride ? stagedVal !== null : inCommitted;
    const indexVal = hasStagedOverride ? stagedVal : committedVal;

    if (indexHas && !inWork) {
      unstagedDeleted.push(key);
    } else if (indexHas && inWork && workVal !== indexVal) {
      unstagedModified.push(key);
    } else if (!indexHas && inWork) {
      untracked.push(key);
    }
  }

  const hasStaged = stagedAdded.length + stagedModified.length + stagedDeleted.length > 0;
  const hasUnstaged = unstagedModified.length + unstagedDeleted.length + untracked.length > 0;

  return {
    stagedAdded,
    stagedModified,
    stagedDeleted,
    unstagedModified,
    unstagedDeleted,
    untracked,
    hasStaged,
    hasUnstaged,
    isDirty: hasStaged || hasUnstaged,
  };
}

/** Produces a real LCS-based unified diff between two text snapshots */
export function buildUnifiedDiff(
  filePath: string,
  oldText: string | undefined,
  newText: string | undefined
): CommandOutputLine[] {
  return formatUnifiedDiff(filePath, oldText, newText);
}
