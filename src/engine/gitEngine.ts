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

function fail(world: WorldState, error: string, hint?: string): ExecutionResult {
  const output: CommandOutputLine[] = [{ kind: 'error', text: `fatal: ${error}` }];
  if (hint) {
    output.push({ kind: 'hint', text: `hint: ${hint}` });
  }
  return {
    ok: false,
    world,
    events: [],
    output,
    isGitMutation: false,
  };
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
        output: [{ kind: 'git', text: 'git version 2.47.0 (GitAtlas virtual core)' }],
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
          kind: 'success',
          text: t(locale, 'engine.amended', { ref: refLabel, newId, oldId: headCommitId }),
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
  return {
    ok: true,
    world: next,
    events,
    output: [
      {
        kind: 'success',
        text: t(locale, 'engine.committed', {
          ref: refLabel,
          newId,
          msg: message ? ` "${message}"` : '',
        }),
      },
    ],
    isGitMutation: true,
  };
}

function handleBranch(world: WorldState, parsed: ParsedCommand, locale: Locale): ExecutionResult {
  const repo = world.local;

  if (parsed.flags['-r'] || parsed.flags['--remotes']) {
    const remotes = Object.values(repo.remoteBranches);
    if (remotes.length === 0) {
      return {
        ok: true,
        world,
        events: [],
        output: [{ kind: 'info', text: locale === 'zh' ? '（当前没有远程追踪分支）' : '(no remote-tracking branches)' }],
        isGitMutation: false,
      };
    }
    return {
      ok: true,
      world,
      events: [],
      output: remotes.map((rb) => ({ kind: 'info', text: `  ${rb.name.padEnd(16)} -> ${rb.target}` })),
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
    const lines: CommandOutputLine[] = Object.values(repo.branches).map((b) => ({
      kind: b.name === currentBranch ? 'success' : 'git',
      text: `${b.name === currentBranch ? '* ' : '  '}${b.name.padEnd(14)} ${b.target}${b.upstream ? ` [${b.upstream}]` : ''}`,
    }));
    if (parsed.flags['-a'] || parsed.flags['--all']) {
      for (const rb of Object.values(repo.remoteBranches)) {
        lines.push({ kind: 'info', text: `  remotes/${rb.name.padEnd(12)} ${rb.target}` });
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
        locale === 'zh' ? '缺少重命名的目标分支名。' : 'Missing branch name for rename.',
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
          kind: 'success',
          text:
            locale === 'zh'
              ? `已将分支 '${oldName}' 重命名为 '${newName}' (${existing.target})`
              : `Renamed branch '${oldName}' to '${newName}' (${existing.target})`,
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
      return fail(world, t(locale, 'engine.branchMissing', { name: branchName }));
    }
    if (nextRepo.head.type === 'branch' && nextRepo.head.ref === branchName) {
      return fail(
        world,
        t(locale, 'engine.branchDelCheckedOut', { name: branchName }),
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
      output: [{ kind: 'success', text: t(locale, 'engine.branchDeleted', { name: branchName, target }) }],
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
          kind: 'success',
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
          kind: 'success',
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
        kind: 'success',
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

    repo.branches[newBranch] = {
      name: newBranch,
      target: resolved.commitId,
      upstream: repo.remoteBranches[normalizedRemote] ? normalizedRemote : undefined,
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

    return {
      ok: true,
      world: next,
      events,
      output: [
        {
          kind: 'success',
          text: t(locale, 'engine.switchedNew', { name: newBranch, target: resolved.commitId }),
        },
      ],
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
    repo.head = { type: 'branch', ref: resolved.directBranchName };
    events.push({
      type: 'REF_MOVED',
      repo: 'local',
      refType: 'head',
      name: 'HEAD',
      fromCommitId: prevHeadCommit,
      toCommitId: resolved.commitId,
    });
    return {
      ok: true,
      world: next,
      events,
      output: [
        { kind: 'success', text: t(locale, 'engine.switchedBranch', { name: resolved.directBranchName }) },
      ],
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

  return {
    ok: true,
    world: next,
    events,
    output: [
      { kind: 'warning', text: t(locale, 'engine.detachedNote', { expr: targetExpr, target: resolved.commitId }) },
      { kind: 'info', text: t(locale, 'engine.detachedInfo', { target: resolved.commitId }) },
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
      output: [{ kind: 'info', text: t(locale, 'engine.alreadyUpToDate') }],
      isGitMutation: false,
    };
  }

  if (isAncestor(repo, headId, targetId) && !parsed.flags['--no-ff']) {
    advanceHeadTo(repo, targetId, events);
    return {
      ok: true,
      world: next,
      events,
      output: [
        { kind: 'git', text: t(locale, 'engine.mergeUpdating', { from: headId, to: targetId }) },
        { kind: 'success', text: t(locale, 'engine.mergeFastForward', { target: targetId }) },
      ],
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
  const newId = createCommitOnRepo(repo, [headId, targetId], {
    message: `Merge ${targetExpr} into ${repo.head.type === 'branch' ? repo.head.ref : headId}`,
    tree: Object.keys(mergedRes.tree).length > 0 ? mergedRes.tree : repo.commits[headId]?.tree,
  });
  syncCommitSeq(next);
  events.push({ type: 'COMMIT_CREATED', repo: 'local', commitId: newId, parentIds: [headId, targetId] });
  advanceHeadTo(repo, newId, events);

  return {
    ok: true,
    world: next,
    events,
    output: [{ kind: 'success', text: t(locale, 'engine.mergeCreated', { id: newId }) }],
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

  if (parsed.flags['-i'] || parsed.flags['--interactive']) {
    const commitsToReplay = getCommitsToReplay(repo, ontoId, headId);
    if (commitsToReplay.length === 0) {
      return {
        ok: true,
        world,
        events: [],
        output: [{ kind: 'info', text: t(locale, 'engine.rebaseNothing') }],
        isGitMutation: false,
      };
    }

    return {
      ok: true,
      world,
      events: [],
      output: [
        {
          kind: 'info',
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
      output: [{ kind: 'info', text: t(locale, 'engine.rebaseAlready', { onto: ontoExpr, ontoId }) }],
      isGitMutation: false,
    };
  }

  if (isAncestor(repo, headId, ontoId)) {
    advanceHeadTo(repo, ontoId, events);
    return {
      ok: true,
      world: next,
      events,
      output: [{ kind: 'success', text: t(locale, 'engine.rebaseFF', { onto: ontoExpr, ontoId }) }],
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
      {
        kind: 'success',
        text: t(locale, 'engine.rebaseDone', {
          onto: ontoExpr,
          ontoId,
          ids: createdIds.join(' -> '),
        }),
      },
    ],
    isGitMutation: true,
  };
}

/** Completes an interactive rebase (`git rebase -i`) after the user reorders/drops commits in the modal */
export function applyInteractiveRebase(
  world: WorldState,
  ontoCommitId: string,
  selectedCommitIds: string[],
  sourceBranch: string | null,
  locale: Locale = 'zh'
): ExecutionResult {
  const next = cloneWorld(world);
  const repo = next.local;
  const events: AnimationEvent[] = [];

  if (sourceBranch && repo.branches[sourceBranch]) {
    repo.head = { type: 'branch', ref: sourceBranch };
  }

  let cursor = ontoCommitId;
  const createdIds: string[] = [];

  for (const cid of selectedCommitIds) {
    const original = repo.commits[cid];
    if (!original) continue;
    const copiedId = nextCopiedCommitId(repo, cid);
    createCommitOnRepo(repo, [cursor], {
      idOverride: copiedId,
      message: original.message,
      originId: original.originId ?? cid,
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
      {
        kind: 'success',
        text:
          createdIds.length > 0
            ? t(locale, 'engine.rebaseInteractiveDone', { ids: createdIds.join(' -> ') })
            : t(locale, 'engine.rebaseInteractiveDropped', { ontoId: ontoCommitId }),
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

  for (const cid of resolvedIds) {
    const original = repo.commits[cid];
    const copiedId = nextCopiedCommitId(repo, cid);
    const origParentTree = original?.parents[0] ? repo.commits[original.parents[0]]?.tree : undefined;
    const pickedTree =
      original?.tree && repo.commits[cursor]?.tree
        ? merge3WayTrees(origParentTree, repo.commits[cursor].tree, original.tree, cursor, cid).tree
        : repo.commits[cursor]?.tree;
    createCommitOnRepo(repo, [cursor], {
      idOverride: copiedId,
      message: original?.message,
      tree: pickedTree,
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
    output: [{ kind: 'success', text: t(locale, 'engine.cherryDone', { ids: createdIds.join(', ') }) }],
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

  return {
    ok: true,
    world: next,
    events,
    output: [{ kind: 'success', text: t(locale, 'engine.resetDone', { target: resolved.commitId }) }],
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
  const revertedTree =
    targetCommit?.tree && repo.commits[headId]?.tree
      ? merge3WayTrees(
          targetCommit.tree,
          repo.commits[headId].tree,
          targetParentTree ?? {},
          headId,
          `revert-${resolved.commitId}`
        ).tree
      : repo.commits[headId]?.tree;
  createCommitOnRepo(repo, [headId], {
    idOverride: newId,
    message: `Revert "${resolved.commitId}"`,
    tree: revertedTree,
    revertsId: resolved.commitId,
  });
  events.push({ type: 'COMMIT_CREATED', repo: 'local', commitId: newId, parentIds: [headId] });
  advanceHeadTo(repo, newId, events);

  return {
    ok: true,
    world: next,
    events,
    output: [
      {
        kind: 'success',
        text: t(locale, 'engine.revertDone', { newId, target: resolved.commitId }),
      },
    ],
    isGitMutation: true,
  };
}

function handleTag(world: WorldState, parsed: ParsedCommand, locale: Locale): ExecutionResult {
  const repo = world.local;

  if (parsed.args.length === 0 && !parsed.flags['-d']) {
    const tags = Object.values(repo.tags);
    if (tags.length === 0) {
      return {
        ok: true,
        world,
        events: [],
        output: [{ kind: 'info', text: t(locale, 'engine.tagEmpty') }],
        isGitMutation: false,
      };
    }
    return {
      ok: true,
      world,
      events: [],
      output: tags.map((tg) => ({ kind: 'git', text: `${tg.name.padEnd(12)} -> ${tg.target}` })),
      isGitMutation: false,
    };
  }

  const next = cloneWorld(world);
  const nextRepo = next.local;
  const events: AnimationEvent[] = [];

  if (parsed.flags['-d']) {
    const tagName = parsed.args[0];
    if (!tagName || !nextRepo.tags[tagName]) {
      return fail(world, t(locale, 'engine.tagMissing', { name: tagName ?? '' }));
    }
    delete nextRepo.tags[tagName];
    return {
      ok: true,
      world: next,
      events,
      output: [{ kind: 'success', text: t(locale, 'engine.tagDeleted', { name: tagName }) }],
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
      { kind: 'success', text: t(locale, 'engine.tagCreated', { name: tagName, target: resolved.commitId }) },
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
      t(locale, 'engine.describeNoTag', { target: resolved.commitId }),
      t(locale, 'engine.describeHint')
    );
  }

  const formatted =
    bestTag.dist === 0 ? bestTag.name : `${bestTag.name}_${bestTag.dist}_g${resolved.commitId}`;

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
      text: t(locale, 'engine.statusOnBranch', { branch: branch.name, commit: headCommit }),
    });
    if (branch.upstream && repo.remoteBranches[branch.upstream]) {
      const upTarget = repo.remoteBranches[branch.upstream].target;
      if (upTarget === branch.target) {
        lines.push({
          kind: 'info',
          text: t(locale, 'engine.statusUpToDate', { upstream: branch.upstream }),
        });
      } else {
        const base = findMergeBase(repo, branch.target, upTarget);
        lines.push({
          kind: 'info',
          text: t(locale, 'engine.statusTracking', {
            upstream: branch.upstream,
            target: upTarget,
            base: base ?? t(locale, 'engine.statusNone'),
          }),
        });
      }
    }
  } else {
    lines.push({
      kind: 'warning',
      text: t(locale, 'engine.statusDetached', { commit: headCommit }),
    });
  }

  lines.push({
    kind: 'info',
    text: t(locale, 'engine.statusBranches', { list: Object.keys(repo.branches).join(', ') }),
  });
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

  for (const id of orderedIds.slice(0, maxEntries)) {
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
    const msg = commit.message ? `  ${commit.message}` : '';
    const prefix = showGraph
      ? commit.parents.length > 1
        ? '*─╮ '
        : commit.parents.length === 0
          ? '● '
          : '* '
      : oneline
        ? ''
        : '* ';

    lines.push({
      kind: id === headId ? 'success' : 'git',
      text: `${prefix}${id}${deco}${msg}`,
    });

    if (showGraph && commit.parents.length > 1) {
      lines.push({ kind: 'hint', text: `│ ╰─ merged ${commit.parents.join(' + ')}` });
    }

    if (parsed?.flags['-p'] || parsed?.flags['--patch']) {
      const parentTree = commit.parents[0] ? repo.commits[commit.parents[0]]?.tree : undefined;
      if (commit.tree && parentTree) {
        const keys = Array.from(new Set([...Object.keys(parentTree), ...Object.keys(commit.tree)])).sort();
        for (const k of keys) {
          if (parentTree[k] !== commit.tree[k]) {
            lines.push(...formatUnifiedDiff(k, parentTree[k], commit.tree[k], 2));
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
    return fail(world, locale === 'zh' ? `找不到提交 ${resolved.commitId}` : `Commit ${resolved.commitId} not found`);
  }

  const refs: string[] = [];
  if (repo.head.type === 'detached' && repo.head.commitId === commit.id) refs.push('HEAD');
  for (const b of Object.values(repo.branches)) {
    if (b.target === commit.id) {
      refs.push(repo.head.type === 'branch' && repo.head.ref === b.name ? `HEAD -> ${b.name}` : b.name);
    }
  }
  for (const tg of Object.values(repo.tags)) {
    if (tg.target === commit.id) refs.push(`tag: ${tg.name}`);
  }

  const out: CommandOutputLine[] = [
    { kind: 'warning', text: `commit ${commit.id}${refs.length ? ` (${refs.join(', ')})` : ''}` },
    {
      kind: 'info',
      text: `Parents: ${commit.parents.length ? commit.parents.join(', ') : '(root commit)'}`,
    },
  ];
  if (commit.originId) {
    out.push({ kind: 'hint', text: `Copied-From: ${commit.originId}` });
  }
  if (commit.revertsId) {
    out.push({ kind: 'hint', text: `Reverts: ${commit.revertsId}` });
  }
  out.push({
    kind: 'git',
    text: `    ${commit.message ?? (locale === 'zh' ? '（无提交说明）' : '(no commit message)')}`,
  });

  const parentTree = commit.parents[0] ? repo.commits[commit.parents[0]]?.tree : undefined;
  const summary = computeTreeDiffSummary(parentTree, commit.tree);
  if (summary.length > 0 && commit.tree) {
    out.push({
      kind: 'hint',
      text:
        locale === 'zh'
          ? `改动文件 (${summary.length}): ${summary.map((s) => `${s.path} (+${s.additions}/-${s.deletions})`).join(', ')}`
          : `Changed files (${summary.length}): ${summary.map((s) => `${s.path} (+${s.additions}/-${s.deletions})`).join(', ')}`,
    });
    for (const ch of summary) {
      out.push(...formatUnifiedDiff(ch.path, parentTree?.[ch.path], commit.tree[ch.path], 2));
    }
  }

  return { ok: true, world, events: [], output: out, isGitMutation: false };
}

function handleRevParse(world: WorldState, parsed: ParsedCommand, locale: Locale): ExecutionResult {
  const expr = parsed.args[0];
  if (!expr) {
    return fail(world, locale === 'zh' ? '请提供引用表达式，例如 git rev-parse HEAD~1' : 'Provide a ref expression, e.g. git rev-parse HEAD~1');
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
          kind: 'info',
          text:
            locale === 'zh'
              ? '（未配置远程仓库，可运行 git clone 启用虚拟 origin）'
              : '(no remotes configured; run git clone to create virtual origin)',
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
