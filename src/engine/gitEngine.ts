import { t, type Locale } from '@/i18n';
import { computeTreeDiffSummary, formatUnifiedDiff, merge3WayTrees } from './diffEngine';
import { parseCommand } from './parser';
import { createStarterFiles } from './vfs';
import {
  findMergeBase,
  getAncestorDistances,
  getCommitsToReplay,
  getHeadCommitId,
  isAncestor,
  nextCopiedCommitId,
  resolveRef,
} from './refResolver';
import {
  handleClone,
  handleFakeTeamwork,
  handleFetch,
  handlePush,
  performFetch,
  syncCommitSeq,
} from './remoteEngine';
import type {
  AnimationEvent,
  CommandOutputLine,
  ExecutionResult,
  ParsedCommand,
  RepoState,
  WorldState,
} from './types';

/** Creates a fresh initial repository containing C0 -> C1 with HEAD -> main */
export function createInitialRepo(withC1 = true): RepoState {
  const starterTree = createStarterFiles();
  const commits: RepoState['commits'] = {
    C0: {
      id: 'C0',
      parents: [],
      message: 'Initial commit',
      tree: { ...starterTree },
      createdAtSeq: 0,
    },
  };
  let headTarget = 'C0';
  let commitSeq = 1;

  if (withC1) {
    commits.C1 = {
      id: 'C1',
      parents: ['C0'],
      message: 'Setup project',
      tree: { ...starterTree },
      createdAtSeq: 1,
    };
    headTarget = 'C1';
    commitSeq = 2;
  }

  return {
    commits,
    branches: {
      main: { name: 'main', target: headTarget },
    },
    tags: {},
    remoteBranches: {},
    head: { type: 'branch', ref: 'main' },
    commitSeq,
  };
}

export function createInitialWorld(options?: { withC1?: boolean; hasRemote?: boolean }): WorldState {
  const local = createInitialRepo(options?.withC1 ?? true);
  if (!options?.hasRemote) {
    return { local, origin: null };
  }

  const origin = cloneWorld({ local, origin: null }).local;
  local.remoteBranches['o/main'] = { name: 'o/main', target: local.branches.main.target };
  local.branches.main.upstream = 'o/main';

  return { local, origin };
}

export function cloneWorld(world: WorldState): WorldState {
  return structuredClone(world);
}

function fail(world: WorldState, error: string, note?: string): ExecutionResult {
  const hasPrefix = /^(fatal:|error:|git:|git：|usage:|用法：|zsh:)/.test(error);
  const output: CommandOutputLine[] = [
    { kind: 'error', text: hasPrefix ? error : `fatal: ${error}` },
  ];
  if (note) {
    output.push({ kind: 'note', text: note });
  }
  return {
    ok: false,
    world,
    events: [],
    output,
    isGitMutation: false,
  };
}

/** Formats a deterministic git-style timestamp for virtual commits */
export function formatVirtualCommitDate(createdAtSeq: number): string {
  // Base deterministic date so tests and snapshots stay stable
  const base = new Date('2026-11-29T09:00:00+08:00');
  const dt = new Date(base.getTime() + createdAtSeq * 15 * 60 * 1000);
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const pad2 = (n: number) => String(n).padStart(2, '0');
  return `${days[dt.getDay()]} ${months[dt.getMonth()]} ${dt.getDate()} ${pad2(dt.getHours())}:${pad2(dt.getMinutes())}:${pad2(dt.getSeconds())} ${dt.getFullYear()} +0800`;
}

/** Formats authentic git commit/merge diffstat summary line */
export function formatDiffStatLine(
  parentTree: Record<string, string> | undefined,
  commitTree: Record<string, string> | undefined,
  locale: Locale
): string | null {
  const summary = computeTreeDiffSummary(parentTree, commitTree);
  if (summary.length === 0) return null;
  const files = summary.length;
  const ins = summary.reduce((acc, s) => acc + s.additions, 0);
  const del = summary.reduce((acc, s) => acc + s.deletions, 0);
  if (locale === 'zh') {
    const parts = [` ${files} 个文件被修改`];
    if (ins > 0) parts.push(`插入 ${ins} 行(+)`);
    if (del > 0) parts.push(`删除 ${del} 行(-)`);
    return parts.join('，');
  }
  const parts = [` ${files} ${files === 1 ? 'file' : 'files'} changed`];
  if (ins > 0) parts.push(`${ins} ${ins === 1 ? 'insertion' : 'insertions'}(+)`);
  if (del > 0) parts.push(`${del} ${del === 1 ? 'deletion' : 'deletions'}(-)`);
  return parts.join(', ');
}

function countCommitsExclusive(repo: RepoState, fromId: string, excludeId: string): number {
  const excluded = new Set<string>();
  const q1 = [excludeId];
  while (q1.length > 0) {
    const id = q1.shift()!;
    if (excluded.has(id)) continue;
    excluded.add(id);
    for (const p of repo.commits[id]?.parents ?? []) q1.push(p);
  }
  const visited = new Set<string>();
  const q2 = [fromId];
  let count = 0;
  while (q2.length > 0) {
    const id = q2.shift()!;
    if (visited.has(id) || excluded.has(id)) continue;
    visited.add(id);
    if (repo.commits[id]) count += 1;
    for (const p of repo.commits[id]?.parents ?? []) q2.push(p);
  }
  return count;
}

function createCommitOnRepo(
  repo: RepoState,
  parents: string[],
  options?: {
    message?: string;
    idOverride?: string;
    originId?: string;
    revertsId?: string;
    tree?: Record<string, string>;
  }
): string {
  const id = options?.idOverride ?? `C${repo.commitSeq}`;
  if (!options?.idOverride) {
    repo.commitSeq += 1;
  }
  const maxSeq = Object.values(repo.commits).reduce((acc, c) => Math.max(acc, c.createdAtSeq), 0);
  const inheritedTree =
    options?.tree !== undefined
      ? { ...options.tree }
      : parents[0] && repo.commits[parents[0]]?.tree
        ? { ...repo.commits[parents[0]].tree! }
        : undefined;
  repo.commits[id] = {
    id,
    parents,
    message: options?.message,
    tree: inheritedTree,
    originId: options?.originId,
    revertsId: options?.revertsId,
    createdAtSeq: maxSeq + 1,
  };
  return id;
}

function advanceHeadTo(
  repo: RepoState,
  newCommitId: string,
  events: AnimationEvent[],
  repoKind: 'local' | 'origin' = 'local'
) {
  const prevCommit = getHeadCommitId(repo);
  if (repo.head.type === 'branch') {
    const branchName = repo.head.ref;
    repo.branches[branchName].target = newCommitId;
    events.push({
      type: 'REF_MOVED',
      repo: repoKind,
      refType: 'branch',
      name: branchName,
      fromCommitId: prevCommit,
      toCommitId: newCommitId,
    });
  } else {
    repo.head = { type: 'detached', commitId: newCommitId };
    events.push({
      type: 'REF_MOVED',
      repo: repoKind,
      refType: 'head',
      name: 'HEAD',
      fromCommitId: prevCommit,
      toCommitId: newCommitId,
    });
  }
}

/** Main entry point: parses and executes a raw CLI command against WorldState */
export function executeCommand(
  world: WorldState,
  rawInput: string,
  locale: Locale = 'zh'
): ExecutionResult {
  const parsed = parseCommand(rawInput);
  if (!parsed) {
    return { ok: true, world, events: [], output: [], isGitMutation: false };
  }

  if (parsed.program !== 'git') {
    return handleSystemCommand(world, parsed, locale);
  }

  if (!parsed.subcommand) {
    if (parsed.flags['--version'] || parsed.flags['-v']) {
      return {
        ok: true,
        world,
        events: [],
        output: [
          { kind: 'git', text: 'git version 2.47.0' },
          { kind: 'note', text: 'GitAtlas virtual core' },
        ],
        isGitMutation: false,
      };
    }
    return fail(world, t(locale, 'engine.missingSubcmd'), t(locale, 'engine.missingSubcmdHint'));
  }

  switch (parsed.subcommand) {
    case 'commit':
      return handleCommit(world, parsed, locale);
    case 'branch':
      return handleBranch(world, parsed, locale);
    case 'checkout':
      return handleCheckout(world, parsed, locale);
    case 'switch':
      return handleSwitch(world, parsed, locale);
    case 'merge':
      return handleMerge(world, parsed, locale);
    case 'rebase':
      return handleRebase(world, parsed, locale);
    case 'cherry-pick':
      return handleCherryPick(world, parsed, locale);
    case 'reset':
      return handleReset(world, parsed, locale);
    case 'revert':
      return handleRevert(world, parsed, locale);
    case 'tag':
      return handleTag(world, parsed, locale);
    case 'describe':
      return handleDescribe(world, parsed, locale);
    case 'status':
      return handleStatus(world, locale);
    case 'log':
      return handleLog(world, parsed);
    case 'show':
      return handleShow(world, parsed, locale);
    case 'rev-parse':
      return handleRevParse(world, parsed, locale);
    case 'remote':
      return handleRemote(world, parsed, locale);
    case 'clone':
      return handleClone(world, locale);
    case 'fakeTeamwork':
      return handleFakeTeamwork(world, parsed, locale);
    case 'fetch':
      return handleFetch(world, parsed, locale);
    case 'pull':
      return handlePull(world, parsed, locale);
    case 'push':
      return handlePush(world, parsed, locale);
    default:
      return fail(
        world,
        t(locale, 'engine.unsupportedSubcmd', { cmd: parsed.subcommand }),
        t(locale, 'engine.unsupportedSubcmdHint')
      );
  }
}

function handleSystemCommand(
  world: WorldState,
  parsed: ParsedCommand,
  locale: Locale
): ExecutionResult {
  switch (parsed.program) {
    case 'clear':
      return {
        ok: true,
        world,
        events: [],
        output: [],
        isGitMutation: false,
        systemAction: { type: 'CLEAR' },
      };
    case 'undo':
      return {
        ok: true,
        world,
        events: [],
        output: [{ kind: 'info', text: t(locale, 'engine.sysUndo') }],
        isGitMutation: false,
        systemAction: { type: 'UNDO' },
      };
    case 'reset':
      return {
        ok: true,
        world,
        events: [],
        output: [{ kind: 'info', text: t(locale, 'engine.sysReset') }],
        isGitMutation: false,
        systemAction: { type: 'RESET_LEVEL' },
      };
    case 'goal':
      return {
        ok: true,
        world,
        events: [],
        output: [{ kind: 'info', text: t(locale, 'engine.sysGoalToggle') }],
        isGitMutation: false,
        systemAction: { type: 'TOGGLE_GOAL', mode: 'toggle' },
      };
    case 'show':
      if (parsed.args[0] === 'goal') {
        return {
          ok: true,
          world,
          events: [],
          output: [{ kind: 'info', text: t(locale, 'engine.sysGoalShow') }],
          isGitMutation: false,
          systemAction: { type: 'TOGGLE_GOAL', mode: 'show' },
        };
      }
      return fail(world, t(locale, 'engine.unknownRaw', { raw: parsed.raw }), t(locale, 'engine.tryShowGoal'));
    case 'hide':
      if (parsed.args[0] === 'goal') {
        return {
          ok: true,
          world,
          events: [],
          output: [{ kind: 'info', text: t(locale, 'engine.sysGoalHide') }],
          isGitMutation: false,
          systemAction: { type: 'TOGGLE_GOAL', mode: 'hide' },
        };
      }
      return fail(world, t(locale, 'engine.unknownRaw', { raw: parsed.raw }), t(locale, 'engine.tryHideGoal'));
    case 'levels':
      return {
        ok: true,
        world,
        events: [],
        output: [{ kind: 'info', text: t(locale, 'engine.sysLevels') }],
        isGitMutation: false,
        systemAction: { type: 'OPEN_LEVELS' },
      };
    case 'next':
      return {
        ok: true,
        world,
        events: [],
        output: [{ kind: 'info', text: t(locale, 'engine.sysNext') }],
        isGitMutation: false,
        systemAction: { type: 'NEXT_LEVEL' },
      };
    case 'prev':
      return {
        ok: true,
        world,
        events: [],
        output: [{ kind: 'info', text: t(locale, 'engine.sysPrev') }],
        isGitMutation: false,
        systemAction: { type: 'PREV_LEVEL' },
      };
    case 'sandbox':
      return {
        ok: true,
        world,
        events: [],
        output: [{ kind: 'info', text: t(locale, 'engine.sysSandbox') }],
        isGitMutation: false,
        systemAction: { type: 'ENTER_SANDBOX' },
      };
    case 'help':
      return {
        ok: true,
        world,
        events: [],
        output: [
          { kind: 'info', text: t(locale, 'engine.helpTitle') },
          { kind: 'git', text: t(locale, 'engine.helpCommit') },
          { kind: 'git', text: t(locale, 'engine.helpBranch') },
          { kind: 'git', text: t(locale, 'engine.helpCheckout') },
          { kind: 'git', text: t(locale, 'engine.helpSwitch') },
          { kind: 'git', text: t(locale, 'engine.helpMerge') },
          { kind: 'git', text: t(locale, 'engine.helpRebase') },
          { kind: 'git', text: t(locale, 'engine.helpCherry') },
          { kind: 'git', text: t(locale, 'engine.helpResetRevert') },
          { kind: 'git', text: t(locale, 'engine.helpTag') },
          { kind: 'git', text: t(locale, 'engine.helpRemote') },
          { kind: 'git', text: t(locale, 'engine.helpWorkbench') },
        ],
        isGitMutation: false,
        systemAction: { type: 'SHOW_HELP' },
      };
    default:
      return fail(
        world,
        t(locale, 'engine.unknownCmd', { cmd: parsed.program }),
        t(locale, 'engine.unknownCmdHint')
      );
  }
}

function handleCommit(world: WorldState, parsed: ParsedCommand, locale: Locale): ExecutionResult {
  const next = cloneWorld(world);
  const repo = next.local;
  const events: AnimationEvent[] = [];
  const headCommitId = getHeadCommitId(repo);
  const message = typeof parsed.flags['-m'] === 'string'
    ? parsed.flags['-m']
    : typeof parsed.flags['--message'] === 'string'
      ? parsed.flags['--message']
      : undefined;

  if (parsed.flags['--amend']) {
    const currentCommit = repo.commits[headCommitId];
    if (!currentCommit || currentCommit.parents.length === 0) {
      return fail(world, t(locale, 'engine.amendRootErr'));
    }
    const newId = nextCopiedCommitId(repo, headCommitId);
    const finalMsg = message ?? currentCommit.message ?? `commit ${newId}`;
    createCommitOnRepo(repo, [...currentCommit.parents], {
      idOverride: newId,
      message: message ?? currentCommit.message,
      originId: currentCommit.originId ?? headCommitId,
    });
    advanceHeadTo(repo, newId, events);
    events.push({ type: 'COMMIT_COPIED', repo: 'local', fromCommitId: headCommitId, newCommitId: newId });

    const refLabel =
      repo.head.type === 'branch' ? repo.head.ref : t(locale, 'engine.detachedHeadLabel');
    return {
      ok: true,
      world: next,
      events,
      output: [
        {
          kind: 'git',
          text: t(locale, 'engine.amended', { ref: refLabel, newId, msg: finalMsg }),
        },
        {
          kind: 'note',
          text: t(locale, 'engine.amendedNote', { oldId: headCommitId, newId }),
        },
      ],
      isGitMutation: true,
    };
  }

  syncCommitSeq(next);
  const newId = createCommitOnRepo(repo, [headCommitId], { message });
  syncCommitSeq(next);
  events.push({ type: 'COMMIT_CREATED', repo: 'local', commitId: newId, parentIds: [headCommitId] });
  advanceHeadTo(repo, newId, events);

  const refLabel =
    repo.head.type === 'branch' ? repo.head.ref : t(locale, 'engine.detachedHeadLabel');
  const displayMsg = message ?? (locale === 'zh' ? `提交 ${newId}` : `commit ${newId}`);
  const out: CommandOutputLine[] = [
    {
      kind: 'git',
      text: t(locale, 'engine.committed', {
        ref: refLabel,
        newId,
        msg: displayMsg,
      }),
    },
  ];
  const parentTree = repo.commits[headCommitId]?.tree;
  const statLine = formatDiffStatLine(parentTree, repo.commits[newId]?.tree, locale);
  if (statLine) {
    out.push({ kind: 'git', text: statLine });
  }
  return {
    ok: true,
    world: next,
    events,
    output: out,
    isGitMutation: true,
  };
}

function handleBranch(world: WorldState, parsed: ParsedCommand, locale: Locale): ExecutionResult {
  const repo = world.local;
  const verbose = Boolean(parsed.flags['-v'] || parsed.flags['--verbose']);
  const veryVerbose = /(?:^|\s)-vv(?:\s|$)/.test(parsed.raw);

  if (parsed.flags['-r'] || parsed.flags['--remotes']) {
    const remotes = Object.values(repo.remoteBranches).sort((a, b) => a.name.localeCompare(b.name));
    if (remotes.length === 0) {
      return {
        ok: true,
        world,
        events: [],
        output: [
          {
            kind: 'note',
            text:
              locale === 'zh'
                ? '当前没有远程追踪分支（真实 git branch -r 无输出）'
                : 'No remote-tracking branches (real git branch -r produces no output)',
          },
        ],
        isGitMutation: false,
      };
    }
    const maxLen = Math.max(...remotes.map((r) => r.name.length), 8);
    return {
      ok: true,
      world,
      events: [],
      output: remotes.map((rb) => {
        if (verbose || veryVerbose) {
          const msg = repo.commits[rb.target]?.message ?? '';
          return {
            kind: 'info',
            text: `  ${rb.name.padEnd(maxLen)} ${rb.target}${msg ? ` ${msg}` : ''}`,
          };
        }
        return { kind: 'info', text: `  ${rb.name}` };
      }),
      isGitMutation: false,
    };
  }

  if (
    parsed.args.length === 0 &&
    !parsed.flags['-f'] &&
    !parsed.flags['-d'] &&
    !parsed.flags['-D'] &&
    !parsed.flags['-u'] &&
    !parsed.flags['-m'] &&
    !parsed.flags['-M']
  ) {
    const currentBranch = repo.head.type === 'branch' ? repo.head.ref : null;
    const sortedBranches = Object.values(repo.branches).sort((a, b) => a.name.localeCompare(b.name));
    const maxLen = Math.max(...sortedBranches.map((b) => b.name.length), 8);
    const lines: CommandOutputLine[] = [];

    if (repo.head.type === 'detached') {
      const detachedText =
        locale === 'zh'
          ? `* (头指针在 ${repo.head.commitId} 分离)`
          : `* (HEAD detached at ${repo.head.commitId})`;
      lines.push({ kind: 'success', text: detachedText });
    }

    for (const b of sortedBranches) {
      const isCur = b.name === currentBranch;
      const prefix = isCur ? '* ' : '  ';
      if (verbose || veryVerbose) {
        const msg = repo.commits[b.target]?.message ?? '';
        const up = veryVerbose && b.upstream ? ` [${b.upstream}]` : '';
        lines.push({
          kind: isCur ? 'success' : 'git',
          text: `${prefix}${b.name.padEnd(maxLen)} ${b.target}${up}${msg ? ` ${msg}` : ''}`,
        });
      } else {
        lines.push({
          kind: isCur ? 'success' : 'git',
          text: `${prefix}${b.name}`,
        });
      }
    }

    if (parsed.flags['-a'] || parsed.flags['--all']) {
      const remotes = Object.values(repo.remoteBranches).sort((a, b) => a.name.localeCompare(b.name));
      for (const rb of remotes) {
        if (verbose || veryVerbose) {
          const msg = repo.commits[rb.target]?.message ?? '';
          lines.push({
            kind: 'info',
            text: `  remotes/${rb.name.padEnd(maxLen)} ${rb.target}${msg ? ` ${msg}` : ''}`,
          });
        } else {
          lines.push({ kind: 'info', text: `  remotes/${rb.name}` });
        }
      }
    }
    return { ok: true, world, events: [], output: lines, isGitMutation: false };
  }

  const next = cloneWorld(world);
  const nextRepo = next.local;
  const events: AnimationEvent[] = [];

  if (parsed.flags['-m'] || parsed.flags['-M']) {
    const renameArg1 = typeof parsed.flags['-m'] === 'string' ? parsed.flags['-m'] : parsed.args[0];
    const renameArg2 = typeof parsed.flags['-m'] === 'string' ? parsed.args[0] : parsed.args[1];
    const oldName = renameArg2
      ? renameArg1
      : nextRepo.head.type === 'branch'
        ? nextRepo.head.ref
        : null;
    const newName = renameArg2 ?? renameArg1;

    if (!oldName || !newName) {
      return fail(
        world,
        locale === 'zh' ? '需要指定重命名的目标分支名' : 'branch name required',
        'git branch -m <old> <new>'
      );
    }
    if (!nextRepo.branches[oldName]) {
      return fail(world, t(locale, 'engine.branchMissing', { name: oldName }));
    }
    if (nextRepo.branches[newName] && !parsed.flags['-M']) {
      return fail(world, t(locale, 'engine.branchExists', { name: newName }));
    }
    const existing = nextRepo.branches[oldName];
    delete nextRepo.branches[oldName];
    nextRepo.branches[newName] = { ...existing, name: newName };
    if (nextRepo.head.type === 'branch' && nextRepo.head.ref === oldName) {
      nextRepo.head = { type: 'branch', ref: newName };
    }
    events.push({ type: 'BRANCH_DELETED', repo: 'local', name: oldName });
    events.push({ type: 'BRANCH_CREATED', repo: 'local', name: newName, commitId: existing.target });
    return {
      ok: true,
      world: next,
      events,
      output: [
        {
          kind: 'note',
          text:
            locale === 'zh'
              ? `已将分支 '${oldName}' 重命名为 '${newName}' (${existing.target})（真实 git 此操作无输出）`
              : `Renamed branch '${oldName}' to '${newName}' (${existing.target}) (real git produces no output)`,
        },
      ],
      isGitMutation: true,
    };
  }

  if (parsed.flags['-d'] || parsed.flags['-D']) {
    const branchName = parsed.args[0];
    if (!branchName) {
      return fail(world, t(locale, 'engine.branchDelNeedName'), t(locale, 'engine.branchDelHint'));
    }
    if (!nextRepo.branches[branchName]) {
      return fail(world, `error: ${t(locale, 'engine.branchMissing', { name: branchName })}`);
    }
    if (nextRepo.head.type === 'branch' && nextRepo.head.ref === branchName) {
      return fail(
        world,
        `error: ${t(locale, 'engine.branchDelCheckedOut', { name: branchName })}`,
        t(locale, 'engine.branchDelCheckedOutHint')
      );
    }
    const target = nextRepo.branches[branchName].target;
    delete nextRepo.branches[branchName];
    events.push({ type: 'BRANCH_DELETED', repo: 'local', name: branchName });
    return {
      ok: true,
      world: next,
      events,
      output: [{ kind: 'git', text: t(locale, 'engine.branchDeleted', { name: branchName, target }) }],
      isGitMutation: true,
    };
  }

  if (parsed.flags['-u'] || parsed.flags['--set-upstream-to']) {
    const upstreamRaw =
      typeof parsed.flags['-u'] === 'string'
        ? parsed.flags['-u']
        : typeof parsed.flags['--set-upstream-to'] === 'string'
          ? parsed.flags['--set-upstream-to']
          : parsed.args[0];
    if (!upstreamRaw) {
      return fail(world, t(locale, 'engine.upstreamNeedRef'), t(locale, 'engine.upstreamHint'));
    }
    const normalizedUpstream = upstreamRaw.startsWith('origin/')
      ? `o/${upstreamRaw.slice('origin/'.length)}`
      : upstreamRaw;
    if (!nextRepo.remoteBranches[normalizedUpstream]) {
      return fail(world, t(locale, 'engine.upstreamMissing', { name: upstreamRaw }));
    }
    const branchName =
      parsed.args[0] && parsed.args[0] !== upstreamRaw
        ? parsed.args[0]
        : nextRepo.head.type === 'branch'
          ? nextRepo.head.ref
          : null;
    if (!branchName || !nextRepo.branches[branchName]) {
      return fail(world, t(locale, 'engine.upstreamDetached'));
    }
    nextRepo.branches[branchName].upstream = normalizedUpstream;
    return {
      ok: true,
      world: next,
      events,
      output: [
        {
          kind: 'git',
          text: t(locale, 'engine.upstreamSet', { branch: branchName, upstream: normalizedUpstream }),
        },
      ],
      isGitMutation: true,
    };
  }

  if (parsed.flags['-f'] || parsed.flags['--force']) {
    const branchName = parsed.args[0];
    if (!branchName) {
      return fail(world, t(locale, 'engine.branchForceNeedName'), t(locale, 'engine.branchForceHint'));
    }
    const targetExpr = parsed.args[1] ?? 'HEAD';
    const resolved = resolveRef(nextRepo, targetExpr, locale);
    if (!resolved.ok) return fail(world, resolved.error);

    const prevTarget = nextRepo.branches[branchName]?.target;
    nextRepo.branches[branchName] = {
      name: branchName,
      target: resolved.commitId,
      upstream: nextRepo.branches[branchName]?.upstream,
    };
    events.push({
      type: 'REF_MOVED',
      repo: 'local',
      refType: 'branch',
      name: branchName,
      fromCommitId: prevTarget,
      toCommitId: resolved.commitId,
    });
    return {
      ok: true,
      world: next,
      events,
      output: [
        {
          kind: 'note',
          text: t(locale, 'engine.branchForced', { name: branchName, target: resolved.commitId }),
        },
      ],
      isGitMutation: true,
    };
  }

  const branchName = parsed.args[0];
  if (branchName === 'HEAD' || branchName.includes('~') || branchName.includes('^')) {
    return fail(world, t(locale, 'engine.branchBadName', { name: branchName }));
  }
  if (nextRepo.branches[branchName]) {
    return fail(
      world,
      t(locale, 'engine.branchExists', { name: branchName }),
      t(locale, 'engine.branchExistsHint')
    );
  }

  const startExpr = parsed.args[1] ?? 'HEAD';
  const resolved = resolveRef(nextRepo, startExpr, locale);
  if (!resolved.ok) return fail(world, resolved.error);

  nextRepo.branches[branchName] = {
    name: branchName,
    target: resolved.commitId,
    upstream: nextRepo.remoteBranches[startExpr] ? startExpr : undefined,
  };
  events.push({ type: 'BRANCH_CREATED', repo: 'local', name: branchName, commitId: resolved.commitId });

  return {
    ok: true,
    world: next,
    events,
    output: [
      {
        kind: 'note',
        text: t(locale, 'engine.branchCreated', { name: branchName, target: resolved.commitId }),
      },
    ],
    isGitMutation: true,
  };
}

function handleCheckout(world: WorldState, parsed: ParsedCommand, locale: Locale): ExecutionResult {
  const next = cloneWorld(world);
  const repo = next.local;
  const events: AnimationEvent[] = [];
  const prevHeadCommit = getHeadCommitId(repo);

  if (parsed.flags['-b']) {
    const newBranch = parsed.args[0];
    if (!newBranch) {
      return fail(world, t(locale, 'engine.checkoutBNeedName'), t(locale, 'engine.checkoutBHint'));
    }
    if (repo.branches[newBranch]) {
      return fail(world, t(locale, 'engine.branchExists', { name: newBranch }));
    }

    const startExpr = parsed.args[1] ?? 'HEAD';
    const resolved = resolveRef(repo, startExpr, locale);
    if (!resolved.ok) return fail(world, resolved.error);

    const normalizedRemote = startExpr.startsWith('origin/')
      ? `o/${startExpr.slice('origin/'.length)}`
      : startExpr;

    const upstream = repo.remoteBranches[normalizedRemote] ? normalizedRemote : undefined;
    repo.branches[newBranch] = {
      name: newBranch,
      target: resolved.commitId,
      upstream,
    };
    repo.head = { type: 'branch', ref: newBranch };

    events.push({ type: 'BRANCH_CREATED', repo: 'local', name: newBranch, commitId: resolved.commitId });
    events.push({
      type: 'REF_MOVED',
      repo: 'local',
      refType: 'head',
      name: 'HEAD',
      fromCommitId: prevHeadCommit,
      toCommitId: resolved.commitId,
    });

    const out: CommandOutputLine[] = [];
    if (upstream) {
      out.push({
        kind: 'git',
        text: t(locale, 'engine.upstreamSet', { branch: newBranch, upstream }),
      });
    }
    out.push({
      kind: 'git',
      text: t(locale, 'engine.switchedNew', { name: newBranch }),
    });

    return {
      ok: true,
      world: next,
      events,
      output: out,
      isGitMutation: true,
    };
  }

  const targetExpr = parsed.args[0];
  if (!targetExpr) {
    return fail(world, t(locale, 'engine.checkoutNeedRef'), t(locale, 'engine.checkoutHint'));
  }

  const resolved = resolveRef(repo, targetExpr, locale);
  if (!resolved.ok) return fail(world, resolved.error);

  if (resolved.directBranchName) {
    const alreadyOn = repo.head.type === 'branch' && repo.head.ref === resolved.directBranchName;
    repo.head = { type: 'branch', ref: resolved.directBranchName };
    events.push({
      type: 'REF_MOVED',
      repo: 'local',
      refType: 'head',
      name: 'HEAD',
      fromCommitId: prevHeadCommit,
      toCommitId: resolved.commitId,
    });
    const out: CommandOutputLine[] = [
      {
        kind: 'git',
        text: alreadyOn
          ? t(locale, 'engine.alreadyOnBranch', { name: resolved.directBranchName })
          : t(locale, 'engine.switchedBranch', { name: resolved.directBranchName }),
      },
    ];
    const br = repo.branches[resolved.directBranchName];
    if (br?.upstream && repo.remoteBranches[br.upstream]?.target === br.target) {
      out.push({
        kind: 'git',
        text: t(locale, 'engine.statusUpToDate', { upstream: br.upstream }),
      });
    }
    return {
      ok: true,
      world: next,
      events,
      output: out,
      isGitMutation: true,
    };
  }

  repo.head = { type: 'detached', commitId: resolved.commitId };
  events.push({
    type: 'REF_MOVED',
    repo: 'local',
    refType: 'head',
    name: 'HEAD',
    fromCommitId: prevHeadCommit,
    toCommitId: resolved.commitId,
  });

  const targetMsg = repo.commits[resolved.commitId]?.message;
  return {
    ok: true,
    world: next,
    events,
    output: [
      { kind: 'git', text: t(locale, 'engine.detachedNote', { expr: targetExpr }) },
      { kind: 'hint', text: t(locale, 'engine.detachedBody') },
      {
        kind: 'git',
        text: t(locale, 'engine.detachedInfo', {
          target: resolved.commitId,
          msg: targetMsg ? ` ${targetMsg}` : '',
        }),
      },
    ],
    isGitMutation: true,
  };
}

function handleSwitch(world: WorldState, parsed: ParsedCommand, locale: Locale): ExecutionResult {
  if (parsed.flags['-c']) {
    return handleCheckout(world, { ...parsed, flags: { ...parsed.flags, '-b': true } }, locale);
  }
  const targetExpr = parsed.args[0];
  if (!targetExpr) {
    return fail(world, t(locale, 'engine.switchNeedName'), t(locale, 'engine.switchHint'));
  }

  if (!parsed.flags['-d'] && !parsed.flags['--detach'] && !world.local.branches[targetExpr]) {
    return fail(
      world,
      t(locale, 'engine.switchNoBranch', { name: targetExpr }),
      t(locale, 'engine.switchNoBranchHint')
    );
  }

  return handleCheckout(world, parsed, locale);
}

function handleMerge(world: WorldState, parsed: ParsedCommand, locale: Locale): ExecutionResult {
  const targetExpr = parsed.args[0];
  if (!targetExpr) {
    return fail(world, t(locale, 'engine.mergeNeedRef'), t(locale, 'engine.mergeHint'));
  }

  const next = cloneWorld(world);
  const repo = next.local;
  const events: AnimationEvent[] = [];

  const resolved = resolveRef(repo, targetExpr, locale);
  if (!resolved.ok) return fail(world, resolved.error);

  const headId = getHeadCommitId(repo);
  const targetId = resolved.commitId;

  if (isAncestor(repo, targetId, headId)) {
    return {
      ok: true,
      world,
      events: [],
      output: [{ kind: 'git', text: t(locale, 'engine.alreadyUpToDate') }],
      isGitMutation: false,
    };
  }

  if (isAncestor(repo, headId, targetId) && !parsed.flags['--no-ff']) {
    const oldTree = repo.commits[headId]?.tree;
    const newTree = repo.commits[targetId]?.tree;
    advanceHeadTo(repo, targetId, events);
    const out: CommandOutputLine[] = [
      { kind: 'git', text: t(locale, 'engine.mergeUpdating', { from: headId, to: targetId }) },
      { kind: 'git', text: t(locale, 'engine.mergeFastForward') },
    ];
    const stat = formatDiffStatLine(oldTree, newTree, locale);
    if (stat) out.push({ kind: 'git', text: stat });
    return {
      ok: true,
      world: next,
      events,
      output: out,
      isGitMutation: true,
    };
  }

  const baseId = findMergeBase(repo, headId, targetId);
  const mergedRes = merge3WayTrees(
    baseId ? repo.commits[baseId]?.tree : undefined,
    repo.commits[headId]?.tree,
    repo.commits[targetId]?.tree,
    repo.head.type === 'branch' ? `HEAD (${repo.head.ref})` : 'HEAD',
    targetExpr
  );

  syncCommitSeq(next);
  const finalTree = Object.keys(mergedRes.tree).length > 0 ? mergedRes.tree : repo.commits[headId]?.tree;
  const newId = createCommitOnRepo(repo, [headId, targetId], {
    message: `Merge branch '${targetExpr}'`,
    tree: finalTree,
  });
  syncCommitSeq(next);
  events.push({ type: 'COMMIT_CREATED', repo: 'local', commitId: newId, parentIds: [headId, targetId] });
  advanceHeadTo(repo, newId, events);

  const out: CommandOutputLine[] = [
    { kind: 'git', text: t(locale, 'engine.mergeCreated') },
  ];
  const stat = formatDiffStatLine(repo.commits[headId]?.tree, finalTree, locale);
  if (stat) out.push({ kind: 'git', text: stat });
  out.push({ kind: 'note', text: t(locale, 'engine.mergeCreatedNote', { id: newId }) });

  return {
    ok: true,
    world: next,
    events,
    output: out,
    isGitMutation: true,
  };
}

function handleRebase(world: WorldState, parsed: ParsedCommand, locale: Locale): ExecutionResult {
  const ontoExpr = parsed.args[0];
  if (!ontoExpr) {
    return fail(world, t(locale, 'engine.rebaseNeedOnto'), t(locale, 'engine.rebaseHint'));
  }

  const next = cloneWorld(world);
  const repo = next.local;
  const events: AnimationEvent[] = [];

  const ontoRes = resolveRef(repo, ontoExpr, locale);
  if (!ontoRes.ok) return fail(world, ontoRes.error);

  if (parsed.args[1]) {
    const srcExpr = parsed.args[1];
    const srcRes = resolveRef(repo, srcExpr, locale);
    if (!srcRes.ok) return fail(world, srcRes.error);

    if (srcRes.directBranchName) {
      repo.head = { type: 'branch', ref: srcRes.directBranchName };
    } else {
      repo.head = { type: 'detached', commitId: srcRes.commitId };
    }
  }

  const headId = getHeadCommitId(repo);
  const ontoId = ontoRes.commitId;
  const branchName = repo.head.type === 'branch' ? repo.head.ref : 'HEAD';
  const refFull = repo.head.type === 'branch' ? `refs/heads/${repo.head.ref}` : 'detached HEAD';

  if (parsed.flags['-i'] || parsed.flags['--interactive']) {
    const commitsToReplay = getCommitsToReplay(repo, ontoId, headId);
    if (commitsToReplay.length === 0) {
      return {
        ok: true,
        world,
        events: [],
        output: [{ kind: 'git', text: t(locale, 'engine.rebaseNothing') }],
        isGitMutation: false,
      };
    }

    return {
      ok: true,
      world,
      events: [],
      output: [
        {
          kind: 'note',
          text: t(locale, 'engine.rebaseOpenModal', {
            onto: ontoExpr,
            ontoId,
            count: commitsToReplay.length,
          }),
        },
      ],
      isGitMutation: false,
      interactiveRebase: {
        ontoCommitId: ontoId,
        ontoLabel: ontoExpr,
        sourceBranch: repo.head.type === 'branch' ? repo.head.ref : null,
        entries: commitsToReplay.map((id) => ({
          commitId: id,
          message: repo.commits[id]?.message,
          originId: repo.commits[id]?.originId,
        })),
      },
    };
  }

  if (isAncestor(repo, ontoId, headId)) {
    return {
      ok: true,
      world,
      events: [],
      output: [{ kind: 'git', text: t(locale, 'engine.rebaseAlready', { branch: branchName }) }],
      isGitMutation: false,
    };
  }

  if (isAncestor(repo, headId, ontoId)) {
    advanceHeadTo(repo, ontoId, events);
    return {
      ok: true,
      world: next,
      events,
      output: [{ kind: 'git', text: t(locale, 'engine.rebaseFF', { branch: branchName, onto: ontoExpr }) }],
      isGitMutation: true,
    };
  }

  const commitsToReplay = getCommitsToReplay(repo, ontoId, headId);
  let cursor = ontoId;
  const createdIds: string[] = [];

  for (const cid of commitsToReplay) {
    const original = repo.commits[cid];
    const copiedId = nextCopiedCommitId(repo, cid);
    const origParentTree = original?.parents[0] ? repo.commits[original.parents[0]]?.tree : undefined;
    const replayedTree =
      original?.tree && repo.commits[cursor]?.tree
        ? merge3WayTrees(origParentTree, repo.commits[cursor].tree, original.tree, cursor, cid).tree
        : repo.commits[cursor]?.tree;
    createCommitOnRepo(repo, [cursor], {
      idOverride: copiedId,
      message: original?.message,
      tree: replayedTree,
      originId: original?.originId ?? cid,
    });
    events.push({ type: 'COMMIT_COPIED', repo: 'local', fromCommitId: cid, newCommitId: copiedId });
    createdIds.push(copiedId);
    cursor = copiedId;
  }

  advanceHeadTo(repo, cursor, events);

  return {
    ok: true,
    world: next,
    events,
    output: [
      { kind: 'git', text: t(locale, 'engine.rebaseDone', { ref: refFull }) },
      {
        kind: 'note',
        text: t(locale, 'engine.rebaseDoneNote', {
          onto: ontoExpr,
          ontoId,
          ids: createdIds.join(' -> '),
        }),
      },
    ],
    isGitMutation: true,
  };
}

/** Completes an interactive rebase (`git rebase -i`) after the user reorders/drops/squashes/rewords commits in the modal */
export function applyInteractiveRebase(
  world: WorldState,
  ontoCommitId: string,
  selected: string[] | import('./types').InteractiveRebaseInstruction[],
  sourceBranch: string | null,
  locale: Locale = 'zh'
): ExecutionResult {
  const next = cloneWorld(world);
  const repo = next.local;
  const events: AnimationEvent[] = [];

  if (sourceBranch && repo.branches[sourceBranch]) {
    repo.head = { type: 'branch', ref: sourceBranch };
  }

  const instructions: import('./types').InteractiveRebaseInstruction[] = selected.map((item) =>
    typeof item === 'string' ? { commitId: item, action: 'pick' } : item
  );

  let cursor = ontoCommitId;
  const createdIds: string[] = [];
  let squashCount = 0;

  for (const inst of instructions) {
    if (inst.action === 'drop') continue;
    const original = repo.commits[inst.commitId];
    if (!original) continue;

    const canSquash =
      (inst.action === 'squash' || inst.action === 'fixup') && createdIds.length > 0;

    if (canSquash) {
      const targetId = createdIds[createdIds.length - 1];
      const targetNode = repo.commits[targetId];
      if (targetNode) {
        const origParentTree = original.parents[0] ? repo.commits[original.parents[0]]?.tree : undefined;
        if (original.tree && targetNode.tree) {
          targetNode.tree = merge3WayTrees(
            origParentTree,
            targetNode.tree,
            original.tree,
            targetId,
            inst.commitId
          ).tree;
        }
        if (inst.action === 'squash') {
          const customMsg = inst.message?.trim();
          if (customMsg) {
            targetNode.message = customMsg;
          } else if (original.message) {
            targetNode.message = targetNode.message
              ? `${targetNode.message} + ${original.message}`
              : original.message;
          }
        }
        squashCount += 1;
      }
      continue;
    }

    const copiedId = nextCopiedCommitId(repo, inst.commitId);
    const origParentTree = original.parents[0] ? repo.commits[original.parents[0]]?.tree : undefined;
    const prevTree = repo.commits[cursor]?.tree;
    const rebasedTree =
      original.tree && prevTree
        ? merge3WayTrees(origParentTree, prevTree, original.tree, cursor, inst.commitId).tree
        : prevTree;

    const finalMessage =
      inst.action === 'reword' && inst.message?.trim()
        ? inst.message.trim()
        : original.message;

    createCommitOnRepo(repo, [cursor], {
      idOverride: copiedId,
      message: finalMessage,
      tree: rebasedTree,
      originId: original.originId ?? inst.commitId,
    });
    events.push({
      type: 'COMMIT_COPIED',
      repo: 'local',
      fromCommitId: inst.commitId,
      newCommitId: copiedId,
    });
    createdIds.push(copiedId);
    cursor = copiedId;
  }

  advanceHeadTo(repo, cursor, events);
  const refFull = repo.head.type === 'branch' ? `refs/heads/${repo.head.ref}` : 'detached HEAD';

  return {
    ok: true,
    world: next,
    events,
    output: [
      { kind: 'git', text: t(locale, 'engine.rebaseInteractiveDone', { ref: refFull }) },
      {
        kind: 'note',
        text:
          createdIds.length > 0
            ? squashCount > 0
              ? t(locale, 'engine.rebaseInteractiveSquashedNote', {
                  ids: createdIds.join(' -> '),
                  count: squashCount,
                })
              : t(locale, 'engine.rebaseInteractiveDoneNote', { ids: createdIds.join(' -> ') })
            : t(locale, 'engine.rebaseInteractiveDroppedNote', { ontoId: ontoCommitId }),
      },
    ],
    isGitMutation: true,
  };
}

function handleCherryPick(
  world: WorldState,
  parsed: ParsedCommand,
  locale: Locale
): ExecutionResult {
  if (parsed.args.length === 0) {
    return fail(world, t(locale, 'engine.cherryNeedRef'), t(locale, 'engine.cherryHint'));
  }

  const next = cloneWorld(world);
  const repo = next.local;
  const events: AnimationEvent[] = [];

  const resolvedIds: string[] = [];
  for (const expr of parsed.args) {
    const res = resolveRef(repo, expr, locale);
    if (!res.ok) return fail(world, res.error);
    resolvedIds.push(res.commitId);
  }

  let cursor = getHeadCommitId(repo);
  const createdIds: string[] = [];
  const out: CommandOutputLine[] = [];
  const refLabel =
    repo.head.type === 'branch' ? repo.head.ref : t(locale, 'engine.detachedHeadLabel');

  for (const cid of resolvedIds) {
    const original = repo.commits[cid];
    const copiedId = nextCopiedCommitId(repo, cid);
    const origParentTree = original?.parents[0] ? repo.commits[original.parents[0]]?.tree : undefined;
    const prevTree = repo.commits[cursor]?.tree;
    const pickedTree =
      original?.tree && prevTree
        ? merge3WayTrees(origParentTree, prevTree, original.tree, cursor, cid).tree
        : prevTree;
    createCommitOnRepo(repo, [cursor], {
      idOverride: copiedId,
      message: original?.message,
      tree: pickedTree,
      originId: original?.originId ?? cid,
    });
    events.push({ type: 'COMMIT_COPIED', repo: 'local', fromCommitId: cid, newCommitId: copiedId });
    createdIds.push(copiedId);
    const msg = original?.message ?? (locale === 'zh' ? `提交 ${cid}` : `commit ${cid}`);
    out.push({ kind: 'git', text: `[${refLabel} ${copiedId}] ${msg}` });
    const stat = formatDiffStatLine(prevTree, pickedTree, locale);
    if (stat) out.push({ kind: 'git', text: stat });
    cursor = copiedId;
  }

  advanceHeadTo(repo, cursor, events);
  out.push({ kind: 'note', text: t(locale, 'engine.cherryDoneNote', { ids: createdIds.join(', ') }) });

  return {
    ok: true,
    world: next,
    events,
    output: out,
    isGitMutation: true,
  };
}

function handleReset(world: WorldState, parsed: ParsedCommand, locale: Locale): ExecutionResult {
  const targetExpr = parsed.args[0] ?? 'HEAD';
  const next = cloneWorld(world);
  const repo = next.local;
  const events: AnimationEvent[] = [];

  const resolved = resolveRef(repo, targetExpr, locale);
  if (!resolved.ok) return fail(world, resolved.error);

  advanceHeadTo(repo, resolved.commitId, events);
  const targetMsg = repo.commits[resolved.commitId]?.message;

  if (parsed.flags['--hard']) {
    return {
      ok: true,
      world: next,
      events,
      output: [
        {
          kind: 'git',
          text: t(locale, 'engine.resetHardDone', {
            target: resolved.commitId,
            msg: targetMsg ? ` ${targetMsg}` : '',
          }),
        },
      ],
      isGitMutation: true,
    };
  }

  return {
    ok: true,
    world: next,
    events,
    output: [{ kind: 'note', text: t(locale, 'engine.resetDoneNote', { target: resolved.commitId }) }],
    isGitMutation: true,
  };
}

function handleRevert(world: WorldState, parsed: ParsedCommand, locale: Locale): ExecutionResult {
  const targetExpr = parsed.args[0];
  if (!targetExpr) {
    return fail(world, t(locale, 'engine.revertNeedRef'), t(locale, 'engine.revertHint'));
  }

  const next = cloneWorld(world);
  const repo = next.local;
  const events: AnimationEvent[] = [];

  const resolved = resolveRef(repo, targetExpr, locale);
  if (!resolved.ok) return fail(world, resolved.error);

  const headId = getHeadCommitId(repo);
  const newId = nextCopiedCommitId(repo, resolved.commitId);
  const targetCommit = repo.commits[resolved.commitId];
  const targetParentTree = targetCommit?.parents[0]
    ? repo.commits[targetCommit.parents[0]]?.tree
    : undefined;
  const prevTree = repo.commits[headId]?.tree;
  const revertedTree =
    targetCommit?.tree && prevTree
      ? merge3WayTrees(
          targetCommit.tree,
          prevTree,
          targetParentTree ?? {},
          headId,
          `revert-${resolved.commitId}`
        ).tree
      : prevTree;
  const revertMsg = `Revert "${targetCommit?.message ?? resolved.commitId}"`;
  createCommitOnRepo(repo, [headId], {
    idOverride: newId,
    message: revertMsg,
    tree: revertedTree,
    revertsId: resolved.commitId,
  });
  events.push({ type: 'COMMIT_CREATED', repo: 'local', commitId: newId, parentIds: [headId] });
  advanceHeadTo(repo, newId, events);

  const refLabel =
    repo.head.type === 'branch' ? repo.head.ref : t(locale, 'engine.detachedHeadLabel');
  const out: CommandOutputLine[] = [
    { kind: 'git', text: `[${refLabel} ${newId}] ${revertMsg}` },
  ];
  const stat = formatDiffStatLine(prevTree, revertedTree, locale);
  if (stat) out.push({ kind: 'git', text: stat });
  out.push({
    kind: 'note',
    text: t(locale, 'engine.revertDoneNote', { newId, target: resolved.commitId }),
  });

  return {
    ok: true,
    world: next,
    events,
    output: out,
    isGitMutation: true,
  };
}

function handleTag(world: WorldState, parsed: ParsedCommand, locale: Locale): ExecutionResult {
  const repo = world.local;

  if (parsed.args.length === 0 && !parsed.flags['-d']) {
    const tags = Object.values(repo.tags).sort((a, b) => a.name.localeCompare(b.name));
    if (tags.length === 0) {
      return {
        ok: true,
        world,
        events: [],
        output: [{ kind: 'note', text: t(locale, 'engine.tagEmpty') }],
        isGitMutation: false,
      };
    }
    return {
      ok: true,
      world,
      events: [],
      output: tags.map((tg) => ({ kind: 'git', text: tg.name })),
      isGitMutation: false,
    };
  }

  const next = cloneWorld(world);
  const nextRepo = next.local;
  const events: AnimationEvent[] = [];

  if (parsed.flags['-d']) {
    const tagName = parsed.args[0];
    if (!tagName || !nextRepo.tags[tagName]) {
      return fail(world, `error: ${t(locale, 'engine.tagMissing', { name: tagName ?? '' })}`);
    }
    const target = nextRepo.tags[tagName].target;
    delete nextRepo.tags[tagName];
    return {
      ok: true,
      world: next,
      events,
      output: [{ kind: 'git', text: t(locale, 'engine.tagDeleted', { name: tagName, target }) }],
      isGitMutation: true,
    };
  }

  const tagName = parsed.args[0];
  if (nextRepo.tags[tagName]) {
    return fail(world, t(locale, 'engine.tagExists', { name: tagName }));
  }

  const targetExpr = parsed.args[1] ?? 'HEAD';
  const resolved = resolveRef(nextRepo, targetExpr, locale);
  if (!resolved.ok) return fail(world, resolved.error);

  nextRepo.tags[tagName] = { name: tagName, target: resolved.commitId };
  events.push({ type: 'TAG_CREATED', repo: 'local', name: tagName, commitId: resolved.commitId });

  return {
    ok: true,
    world: next,
    events,
    output: [
      { kind: 'note', text: t(locale, 'engine.tagCreated', { name: tagName, target: resolved.commitId }) },
    ],
    isGitMutation: true,
  };
}

function handleDescribe(world: WorldState, parsed: ParsedCommand, locale: Locale): ExecutionResult {
  const repo = world.local;
  const targetExpr = parsed.args[0] ?? 'HEAD';
  const resolved = resolveRef(repo, targetExpr, locale);
  if (!resolved.ok) return fail(world, resolved.error);

  const distances = getAncestorDistances(repo, resolved.commitId);
  let bestTag: { name: string; dist: number } | null = null;

  for (const tag of Object.values(repo.tags)) {
    const d = distances.get(tag.target);
    if (d !== undefined && (!bestTag || d < bestTag.dist)) {
      bestTag = { name: tag.name, dist: d };
    }
  }

  if (!bestTag) {
    return fail(
      world,
      t(locale, 'engine.describeNoTag'),
      t(locale, 'engine.describeHint')
    );
  }

  const formatted =
    bestTag.dist === 0 ? bestTag.name : `${bestTag.name}-${bestTag.dist}-g${resolved.commitId}`;

  return {
    ok: true,
    world,
    events: [],
    output: [{ kind: 'git', text: formatted }],
    isGitMutation: false,
  };
}

function handleStatus(world: WorldState, locale: Locale): ExecutionResult {
  const repo = world.local;
  const headCommit = getHeadCommitId(repo);
  const lines: CommandOutputLine[] = [];

  if (repo.head.type === 'branch') {
    const branch = repo.branches[repo.head.ref];
    lines.push({
      kind: 'git',
      text: t(locale, 'engine.statusOnBranch', { branch: branch.name }),
    });
    if (branch.upstream && repo.remoteBranches[branch.upstream]) {
      const upTarget = repo.remoteBranches[branch.upstream].target;
      if (upTarget === branch.target) {
        lines.push({
          kind: 'git',
          text: t(locale, 'engine.statusUpToDate', { upstream: branch.upstream }),
        });
      } else if (isAncestor(repo, upTarget, branch.target)) {
        const ahead = countCommitsExclusive(repo, branch.target, upTarget);
        lines.push({
          kind: 'git',
          text: t(locale, 'engine.statusAhead', { upstream: branch.upstream, count: ahead }),
        });
        lines.push({
          kind: 'hint',
          text:
            locale === 'zh'
              ? '  （使用 "git push" 来发布您的本地提交）'
              : '  (use "git push" to publish your local commits)',
        });
      } else if (isAncestor(repo, branch.target, upTarget)) {
        const behind = countCommitsExclusive(repo, upTarget, branch.target);
        lines.push({
          kind: 'git',
          text: t(locale, 'engine.statusBehind', { upstream: branch.upstream, count: behind }),
        });
        lines.push({
          kind: 'hint',
          text:
            locale === 'zh'
              ? '  （使用 "git pull" 来更新您的本地分支）'
              : '  (use "git pull" to update your local branch)',
        });
      } else {
        const base = findMergeBase(repo, branch.target, upTarget);
        const ahead = base ? countCommitsExclusive(repo, branch.target, base) : 1;
        const behind = base ? countCommitsExclusive(repo, upTarget, base) : 1;
        lines.push({
          kind: 'git',
          text: t(locale, 'engine.statusDiverged', { upstream: branch.upstream }),
        });
        lines.push({
          kind: 'git',
          text: t(locale, 'engine.statusDivergedDetail', { ahead, behind }),
        });
        lines.push({
          kind: 'hint',
          text:
            locale === 'zh'
              ? '  （使用 "git pull" 来合并远程分支）'
              : '  (use "git pull" to merge the remote branch into yours)',
        });
      }
    }
  } else {
    lines.push({
      kind: 'warning',
      text: t(locale, 'engine.statusDetached', { commit: headCommit }),
    });
  }

  return { ok: true, world, events: [], output: lines, isGitMutation: false };
}

function handleLog(world: WorldState, parsed?: ParsedCommand): ExecutionResult {
  const repo = world.local;
  const headId = getHeadCommitId(repo);
  const lines: CommandOutputLine[] = [];
  const showAll = Boolean(parsed?.flags['--all']);
  const showGraph = Boolean(parsed?.flags['--graph']);
  const oneline = Boolean(parsed?.flags['--oneline']);
  const limitRaw = parsed?.flags['-n'] ?? parsed?.flags['--max-count'];
  const maxEntries =
    typeof limitRaw === 'string' && /^\d+$/.test(limitRaw)
      ? Math.max(1, Math.min(40, Number.parseInt(limitRaw, 10)))
      : 16;

  let orderedIds: string[] = [];
  if (showAll) {
    orderedIds = Object.values(repo.commits)
      .sort((a, b) => b.createdAtSeq - a.createdAtSeq)
      .map((c) => c.id);
  } else {
    const visited = new Set<string>();
    const queue: string[] = [headId];
    while (queue.length > 0 && orderedIds.length < maxEntries) {
      const id = queue.shift()!;
      if (visited.has(id)) continue;
      visited.add(id);
      const commit = repo.commits[id];
      if (!commit) continue;
      orderedIds.push(id);
      for (const p of commit.parents) {
        if (!visited.has(p)) queue.push(p);
      }
    }
  }

  const sliced = orderedIds.slice(0, maxEntries);
  for (let idx = 0; idx < sliced.length; idx++) {
    const id = sliced[idx];
    const commit = repo.commits[id];
    if (!commit) continue;

    const refs: string[] = [];
    if (repo.head.type === 'detached' && repo.head.commitId === id) refs.push('HEAD');
    for (const b of Object.values(repo.branches)) {
      if (b.target === id) {
        refs.push(repo.head.type === 'branch' && repo.head.ref === b.name ? `HEAD -> ${b.name}` : b.name);
      }
    }
    for (const rb of Object.values(repo.remoteBranches)) {
      if (rb.target === id) refs.push(rb.name);
    }
    for (const tg of Object.values(repo.tags)) {
      if (tg.target === id) refs.push(`tag: ${tg.name}`);
    }

    const deco = refs.length > 0 ? ` (${refs.join(', ')})` : '';
    const msg = commit.message ?? `commit ${id}`;

    if (oneline) {
      const prefix = showGraph ? '* ' : '';
      lines.push({
        kind: 'git',
        text: `${prefix}${id}${deco} ${msg}`,
      });
      if (showGraph && commit.parents.length > 1) {
        lines.push({ kind: 'git', text: '|\\' });
      }
    } else {
      const gPrefix = showGraph ? '* ' : '';
      const gCont = showGraph ? '| ' : '';
      lines.push({
        kind: 'warning',
        text: `${gPrefix}commit ${id}${deco}`,
      });
      if (commit.parents.length > 1) {
        lines.push({ kind: 'git', text: `${gCont}Merge: ${commit.parents.join(' ')}` });
      }
      lines.push({ kind: 'git', text: `${gCont}Author: Git Explorer <explorer@gitatlas.dev>` });
      lines.push({ kind: 'git', text: `${gCont}Date:   ${formatVirtualCommitDate(commit.createdAtSeq)}` });
      lines.push({ kind: 'git', text: gCont.trimEnd() });
      lines.push({ kind: 'git', text: `${gCont}    ${msg}` });
      if (idx < sliced.length - 1) {
        lines.push({ kind: 'git', text: showGraph && commit.parents.length > 1 ? '|\\' : gCont.trimEnd() });
      }
    }

    if (parsed?.flags['-p'] || parsed?.flags['--patch']) {
      const parentTree = commit.parents[0] ? repo.commits[commit.parents[0]]?.tree : undefined;
      if (commit.tree && parentTree) {
        const keys = Array.from(new Set([...Object.keys(parentTree), ...Object.keys(commit.tree)])).sort();
        for (const k of keys) {
          if (parentTree[k] !== commit.tree[k]) {
            lines.push(...formatUnifiedDiff(k, parentTree[k], commit.tree[k], 3));
          }
        }
      }
    }
  }

  return { ok: true, world, events: [], output: lines, isGitMutation: false };
}

function handleShow(world: WorldState, parsed: ParsedCommand, locale: Locale): ExecutionResult {
  const repo = world.local;
  const targetExpr = parsed.args[0] ?? 'HEAD';
  const resolved = resolveRef(repo, targetExpr, locale);
  if (!resolved.ok) return fail(world, resolved.error);

  const commit = repo.commits[resolved.commitId];
  if (!commit) {
    return fail(world, `bad object ${resolved.commitId}`);
  }

  const refs: string[] = [];
  if (repo.head.type === 'detached' && repo.head.commitId === commit.id) refs.push('HEAD');
  for (const b of Object.values(repo.branches)) {
    if (b.target === commit.id) {
      refs.push(repo.head.type === 'branch' && repo.head.ref === b.name ? `HEAD -> ${b.name}` : b.name);
    }
  }
  for (const rb of Object.values(repo.remoteBranches)) {
    if (rb.target === commit.id) refs.push(rb.name);
  }
  for (const tg of Object.values(repo.tags)) {
    if (tg.target === commit.id) refs.push(`tag: ${tg.name}`);
  }

  const out: CommandOutputLine[] = [
    { kind: 'warning', text: `commit ${commit.id}${refs.length ? ` (${refs.join(', ')})` : ''}` },
  ];
  if (commit.parents.length > 1) {
    out.push({ kind: 'git', text: `Merge: ${commit.parents.join(' ')}` });
  }
  out.push({ kind: 'git', text: 'Author: Git Explorer <explorer@gitatlas.dev>' });
  out.push({ kind: 'git', text: `Date:   ${formatVirtualCommitDate(commit.createdAtSeq)}` });
  out.push({ kind: 'git', text: '' });
  out.push({
    kind: 'git',
    text: `    ${commit.message ?? `commit ${commit.id}`}`,
  });

  const parentTree = commit.parents[0] ? repo.commits[commit.parents[0]]?.tree : undefined;
  const summary = computeTreeDiffSummary(parentTree, commit.tree);
  if (summary.length > 0 && commit.tree) {
    out.push({ kind: 'git', text: '' });
    for (const ch of summary) {
      out.push(...formatUnifiedDiff(ch.path, parentTree?.[ch.path], commit.tree[ch.path], 3));
    }
  }

  if (commit.originId || commit.revertsId) {
    const parts: string[] = [];
    if (commit.originId) {
      parts.push(locale === 'zh' ? `复制自 ${commit.originId}` : `copied from ${commit.originId}`);
    }
    if (commit.revertsId) {
      parts.push(locale === 'zh' ? `反向撤销 ${commit.revertsId}` : `reverts ${commit.revertsId}`);
    }
    out.push({ kind: 'note', text: parts.join(' · ') });
  }

  return { ok: true, world, events: [], output: out, isGitMutation: false };
}

function handleRevParse(world: WorldState, parsed: ParsedCommand, locale: Locale): ExecutionResult {
  const expr = parsed.args[0];
  if (!expr) {
    return fail(
      world,
      locale === 'zh' ? '请提供引用表达式，例如 git rev-parse HEAD~1' : 'Provide a ref expression, e.g. git rev-parse HEAD~1'
    );
  }
  const resolved = resolveRef(world.local, expr, locale);
  if (!resolved.ok) return fail(world, resolved.error);
  return {
    ok: true,
    world,
    events: [],
    output: [{ kind: 'git', text: resolved.commitId }],
    isGitMutation: false,
  };
}

function handleRemote(world: WorldState, parsed: ParsedCommand, locale: Locale): ExecutionResult {
  if (!world.origin) {
    return {
      ok: true,
      world,
      events: [],
      output: [
        {
          kind: 'note',
          text:
            locale === 'zh'
              ? '未配置远程仓库（真实 git remote 无输出，可运行 `git clone` 启用虚拟 origin）'
              : 'No remotes configured (real git remote produces no output; run `git clone` to create virtual origin)',
        },
      ],
      isGitMutation: false,
    };
  }
  const verbose = Boolean(parsed.flags['-v'] || parsed.flags['--verbose']);
  if (verbose) {
    return {
      ok: true,
      world,
      events: [],
      output: [
        { kind: 'git', text: 'origin\thttps://gitatlas.dev/virtual/origin.git (fetch)' },
        { kind: 'git', text: 'origin\thttps://gitatlas.dev/virtual/origin.git (push)' },
      ],
      isGitMutation: false,
    };
  }
  return {
    ok: true,
    world,
    events: [],
    output: [{ kind: 'git', text: 'origin' }],
    isGitMutation: false,
  };
}

function handlePull(world: WorldState, parsed: ParsedCommand, locale: Locale): ExecutionResult {
  const fetched = performFetch(world, parsed, locale);
  if (!fetched.ok) {
    return {
      ok: false,
      world,
      events: [],
      output: fetched.output,
      isGitMutation: false,
    };
  }

  const targetRef = fetched.mergeTargetRef;
  if (!targetRef) {
    return fail(
      fetched.world,
      t(locale, 'engine.pullNoUpstream'),
      t(locale, 'engine.pullNoUpstreamHint')
    );
  }

  const useRebase = Boolean(parsed.flags['--rebase'] || parsed.flags['-r']);
  const integrateCmd: ParsedCommand = {
    raw: useRebase ? `git rebase ${targetRef}` : `git merge ${targetRef}`,
    program: 'git',
    subcommand: useRebase ? 'rebase' : 'merge',
    flags: {},
    args: [targetRef],
  };

  const integrated = useRebase
    ? handleRebase(fetched.world, integrateCmd, locale)
    : handleMerge(fetched.world, integrateCmd, locale);

  if (!integrated.ok) {
    return integrated;
  }

  syncCommitSeq(integrated.world);

  return {
    ok: true,
    world: integrated.world,
    events: [...fetched.events, ...integrated.events],
    output: [...fetched.output, ...integrated.output],
    isGitMutation: true,
  };
}
