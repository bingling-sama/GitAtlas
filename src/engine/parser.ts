import type { AutocompleteResult, ParsedCommand, WorldState } from './types';
import { isDirectory, listDirectory, normalizePath, type ShellState } from './vfs';

export const GIT_SUBCOMMANDS = [
  'commit',
  'branch',
  'checkout',
  'switch',
  'merge',
  'rebase',
  'cherry-pick',
  'reset',
  'revert',
  'tag',
  'describe',
  'status',
  'log',
  'show',
  'diff',
  'add',
  'restore',
  'rm',
  'stash',
  'reflog',
  'blame',
  'shortlog',
  'bisect',
  'remote',
  'rev-parse',
  'config',
  'clone',
  'fetch',
  'pull',
  'push',
  'fakeTeamwork',
] as const;

export const SYSTEM_COMMANDS = [
  'help',
  'clear',
  'undo',
  'reset',
  'goal',
  'levels',
  'next',
  'prev',
  'sandbox',
] as const;

export const UNIX_COMMANDS = [
  'ls',
  'll',
  'cd',
  'pwd',
  'tree',
  'cat',
  'head',
  'tail',
  'touch',
  'mkdir',
  'rm',
  'cp',
  'mv',
  'find',
  'grep',
  'wc',
  'sort',
  'uniq',
  'rev',
  'echo',
  'nano',
  'vim',
  'env',
  'export',
  'alias',
  'unalias',
  'history',
  'which',
  'man',
  'whoami',
  'hostname',
  'uname',
  'date',
  'uptime',
  'cal',
  'calc',
  'ping',
  'curl',
  'sudo',
] as const;

export const FUN_COMMANDS = [
  'neofetch',
  'fastfetch',
  'fortune',
  'cowsay',
  'figlet',
  'banner',
  'sl',
  'matrix',
  'coffee',
] as const;

const FLAGS_WITH_VALUE = new Set(['-m', '--message', '-u', '--set-upstream-to', '-n', '--max-count']);

const SUBCOMMAND_FLAGS: Record<string, string[]> = {
  commit: ['--amend', '-m', '-a', '-am'],
  branch: ['-f', '-d', '-D', '-u', '-m', '-a', '-r', '-v', '-vv'],
  checkout: ['-b'],
  switch: ['-c', '-d', '--detach'],
  merge: ['--no-ff', '--abort'],
  rebase: ['-i', '--continue', '--abort'],
  'cherry-pick': [],
  reset: ['--soft', '--mixed', '--hard'],
  revert: [],
  tag: ['-d'],
  describe: [],
  log: ['--oneline', '--graph', '--all', '-p', '-n'],
  show: [],
  diff: ['--staged', '--cached'],
  add: ['.', '-A', '--all'],
  restore: ['--staged'],
  rm: [],
  stash: ['push', 'list', 'pop', 'apply', 'drop'],
  reflog: [],
  blame: [],
  shortlog: ['-s', '-n', '-sn'],
  bisect: ['start', 'bad', 'good', 'reset'],
  remote: ['-v'],
  'rev-parse': [],
  config: ['--list'],
  pull: ['--rebase'],
  push: ['--force', '-f'],
  fetch: [],
};

/** Splits a shell command line into tokens, respecting single and double quotes */
export function tokenize(raw: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (quote) {
      if (quote === '"' && ch === '\\' && i + 1 < raw.length && (raw[i + 1] === '"' || raw[i + 1] === '\\')) {
        current += raw[i + 1];
        i += 1;
        continue;
      }
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }

    if ((ch === '"' || ch === "'") && current.length === 0) {
      // Only open a quoted string if a matching closing quote exists ahead;
      // otherwise treat as literal (preserves prime commit IDs like C2')
      if (raw.indexOf(ch, i + 1) !== -1) {
        quote = ch;
      } else {
        current += ch;
      }
    } else if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }

  if (current.length > 0) {
    tokens.push(current);
  }

  return tokens;
}

/** Parses raw CLI input into a structured ParsedCommand */
export function parseCommand(raw: string): ParsedCommand | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const tokens = tokenize(trimmed);
  if (tokens.length === 0) return null;

  const program = tokens[0];
  let idx = 1;
  let subcommand: string | undefined;

  if (program === 'git' && tokens.length > 1 && !tokens[1].startsWith('-')) {
    subcommand = tokens[1];
    idx = 2;
  }

  const flags: Record<string, string | boolean> = {};
  const args: string[] = [];

  while (idx < tokens.length) {
    const tok = tokens[idx];
    if (tok.startsWith('--') && tok.length > 2) {
      const eqIdx = tok.indexOf('=');
      if (eqIdx > -1) {
        flags[tok.slice(0, eqIdx)] = tok.slice(eqIdx + 1);
      } else if (FLAGS_WITH_VALUE.has(tok) && idx + 1 < tokens.length) {
        flags[tok] = tokens[idx + 1];
        idx += 1;
      } else {
        flags[tok] = true;
      }
    } else if (tok.startsWith('-') && tok.length > 1) {
      if (FLAGS_WITH_VALUE.has(tok) && idx + 1 < tokens.length) {
        flags[tok] = tokens[idx + 1];
        idx += 1;
      } else {
        // Support combined short flags like -bf or -am "msg"
        for (let j = 1; j < tok.length; j++) {
          const shortFlag = `-${tok[j]}`;
          if (j === tok.length - 1 && FLAGS_WITH_VALUE.has(shortFlag) && idx + 1 < tokens.length) {
            flags[shortFlag] = tokens[idx + 1];
            idx += 1;
          } else {
            flags[shortFlag] = true;
          }
        }
      }
    } else {
      args.push(tok);
    }
    idx += 1;
  }

  return {
    raw: trimmed,
    program,
    subcommand,
    flags,
    args,
  };
}

const PATH_COMPLETING_CMDS = new Set([
  'ls',
  'cd',
  'tree',
  'cat',
  'head',
  'tail',
  'touch',
  'mkdir',
  'rm',
  'cp',
  'mv',
  'nano',
  'vim',
  'vi',
  'wc',
  'find',
  'grep',
]);

const GIT_PATH_SUBCOMMANDS = new Set(['add', 'diff', 'restore', 'rm', 'blame']);

function getPathCandidates(
  currentToken: string,
  world: WorldState,
  shell: ShellState,
  dirsOnly = false
): string[] {
  const lastSlash = currentToken.lastIndexOf('/');
  const dirPart = lastSlash >= 0 ? currentToken.slice(0, lastSlash + 1) : '';
  const namePrefix = lastSlash >= 0 ? currentToken.slice(lastSlash + 1) : currentToken;
  const searchAbs = dirPart ? normalizePath(shell.cwd, dirPart) : shell.cwd;
  if (!isDirectory(shell, world, searchAbs)) return [];

  const includeHidden = namePrefix.startsWith('.');
  const entries = listDirectory(shell, world, searchAbs, includeHidden);
  return entries
    .filter((e) => (!dirsOnly || e.isDir) && e.name.toLowerCase().startsWith(namePrefix.toLowerCase()))
    .map((e) => `${dirPart}${e.name}${e.isDir ? '/' : ''}`);
}

/** Provides real-time inline ghost completion and zsh-style Tab candidates */
export function getAutocomplete(
  input: string,
  world: WorldState,
  shell?: ShellState
): AutocompleteResult {
  const empty: AutocompleteResult = { ghostSuffix: '', candidates: [], replaceStart: input.length };
  if (!input) return empty;

  // Support autocompleting the active segment after the last &&, ;, or |
  let segStart = 0;
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '|' || ch === ';') {
      segStart = i + 1;
    } else if (ch === '&' && input[i + 1] === '&') {
      segStart = i + 2;
      i += 1;
    }
  }

  const segRaw = input.slice(segStart);
  const leadingSpaces = segRaw.length - segRaw.trimStart().length;
  const seg = segRaw.slice(leadingSpaces);
  const baseOffset = segStart + leadingSpaces;
  if (!seg) return empty;

  const trailingSpace = /\s$/.test(seg);
  const tokens = tokenize(seg);
  if (tokens.length === 0) return empty;

  const currentToken = trailingSpace ? '' : tokens[tokens.length - 1];
  const replaceStart = trailingSpace
    ? input.length
    : baseOffset + seg.lastIndexOf(currentToken);

  let pool: string[] = [];

  if (tokens.length === 1 && !trailingSpace) {
    const aliasNames = shell ? Object.keys(shell.aliases) : [];
    pool = [
      'git',
      ...SYSTEM_COMMANDS,
      ...UNIX_COMMANDS,
      ...FUN_COMMANDS,
      ...aliasNames,
    ];
    pool = [...new Set(pool)];
  } else if (tokens[0] === 'git') {
    if ((tokens.length === 1 && trailingSpace) || (tokens.length === 2 && !trailingSpace)) {
      pool = [...GIT_SUBCOMMANDS];
    } else {
      const sub = tokens[1];
      const subFlags = SUBCOMMAND_FLAGS[sub] ?? [];
      if (shell && GIT_PATH_SUBCOMMANDS.has(sub) && !currentToken.startsWith('-')) {
        pool = [...getPathCandidates(currentToken, world, shell), ...subFlags];
      } else if (sub === 'stash' && !currentToken.startsWith('-')) {
        pool = ['push', 'list', 'pop', 'apply', 'drop'];
      } else if (sub === 'bisect' && !currentToken.startsWith('-')) {
        pool = ['start', 'bad', 'good', 'reset'];
      } else {
        const localBranches = Object.keys(world.local.branches);
        const remoteBranches = Object.keys(world.local.remoteBranches);
        const tags = Object.keys(world.local.tags);
        const commits = Object.keys(world.local.commits);

        if (currentToken.startsWith('-')) {
          pool = subFlags;
        } else {
          const baseRefs = [...localBranches, 'HEAD', ...remoteBranches, ...tags, ...commits];
          pool = [...new Set([...baseRefs, ...subFlags])];
        }
      }
    }
  } else if (tokens[0] === 'show' || tokens[0] === 'hide') {
    pool = ['goal'];
  } else if (tokens[0] === 'man' || tokens[0] === 'which') {
    pool = ['git', ...SYSTEM_COMMANDS, ...UNIX_COMMANDS, ...FUN_COMMANDS];
  } else if (shell && PATH_COMPLETING_CMDS.has(tokens[0]) && !currentToken.startsWith('-')) {
    pool = getPathCandidates(currentToken, world, shell, tokens[0] === 'cd');
  }

  const candidates = pool.filter((item) =>
    currentToken === ''
      ? true
      : item.toLowerCase().startsWith(currentToken.toLowerCase()) && item !== currentToken
  );

  let ghostSuffix = '';
  if (currentToken.length > 0 && candidates.length > 0) {
    const first = candidates[0];
    if (first.toLowerCase().startsWith(currentToken.toLowerCase())) {
      ghostSuffix = first.slice(currentToken.length);
    }
  }

  return {
    ghostSuffix,
    candidates,
    replaceStart,
  };
}
