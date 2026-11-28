import { t, type Locale } from '@/i18n';
import { getHeadCommitId, isAncestor, resolveRef } from './refResolver';
import type {
  AnimationEvent,
  CommandOutputLine,
  ExecutionResult,
  ParsedCommand,
  RepoState,
  WorldState,
} from './types';

const ORIGIN_URL = 'https://gitatlas.dev/virtual/origin.git';

function fail(world: WorldState, error: string, note?: string): ExecutionResult {
  const hasPrefix = /^(fatal:|error:|remote:| ! \[)/.test(error);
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

/** Keeps commitSeq synchronized across local and origin so commit IDs never collide */
export function syncCommitSeq(world: WorldState): void {
  if (!world.origin) return;
  const maxSeq = Math.max(world.local.commitSeq, world.origin.commitSeq);
  world.local.commitSeq = maxSeq;
  world.origin.commitSeq = maxSeq;
}

/** Copies tipCommitId and all missing ancestors from srcRepo into dstRepo */
function copyMissingCommits(
  srcRepo: RepoState,
  dstRepo: RepoState,
  tipCommitId: string
): string[] {
  const copied: string[] = [];
  const visited = new Set<string>();

  function dfs(id: string) {
    if (visited.has(id) || dstRepo.commits[id]) return;
    visited.add(id);
    const node = srcRepo.commits[id];
    if (!node) return;
    for (const pid of node.parents) {
      dfs(pid);
    }
    dstRepo.commits[id] = structuredClone(node);
    copied.push(id);
  }

  dfs(tipCommitId);
  dstRepo.commitSeq = Math.max(dstRepo.commitSeq, srcRepo.commitSeq);
  return copied;
}

export function handleClone(world: WorldState, locale: Locale = 'zh'): ExecutionResult {
  if (world.origin) {
    return fail(world, t(locale, 'remote.cloneExists'), t(locale, 'remote.cloneExistsHint'));
  }

  const next = structuredClone(world);
  const originRepo = structuredClone(next.local);
  originRepo.remoteBranches = {};
  next.origin = originRepo;

  for (const b of Object.values(originRepo.branches)) {
    const rbName = `o/${b.name}`;
    next.local.remoteBranches[rbName] = { name: rbName, target: b.target };
    if (next.local.branches[b.name]) {
      next.local.branches[b.name].upstream = rbName;
    }
  }
  syncCommitSeq(next);

  const commitIds = Object.keys(originRepo.commits);
  const objCount = commitIds.length * 3;
  return {
    ok: true,
    world: next,
    events: [{ type: 'REMOTE_TRANSFER', direction: 'fetch', commitIds }],
    output: [
      { kind: 'git', text: t(locale, 'remote.cloneStart') },
      {
        kind: 'git',
        text:
          locale === 'zh'
            ? `remote: 枚举对象: ${objCount}, 完成.`
            : `remote: Enumerating objects: ${objCount}, done.`,
      },
      {
        kind: 'git',
        text:
          locale === 'zh'
            ? `remote: 对象计数中: 100% (${objCount}/${objCount}), 完成.`
            : `remote: Counting objects: 100% (${objCount}/${objCount}), done.`,
      },
      {
        kind: 'git',
        text:
          locale === 'zh'
            ? `接收对象中: 100% (${objCount}/${objCount}), 完成.`
            : `Receiving objects: 100% (${objCount}/${objCount}), done.`,
      },
      { kind: 'note', text: t(locale, 'remote.cloneSuccess') },
    ],
    isGitMutation: true,
  };
}

export function handleFakeTeamwork(
  world: WorldState,
  parsed: ParsedCommand,
  locale: Locale = 'zh'
): ExecutionResult {
  if (!world.origin) {
    return fail(world, t(locale, 'remote.noOrigin'), t(locale, 'remote.noOriginHint'));
  }

  let branchName = 'main';
  let count = 1;

  if (parsed.args.length === 1) {
    if (/^\d+$/.test(parsed.args[0])) {
      count = Math.max(1, Math.min(10, Number.parseInt(parsed.args[0], 10)));
    } else {
      branchName = parsed.args[0];
    }
  } else if (parsed.args.length >= 2) {
    branchName = parsed.args[0];
    const n = Number.parseInt(parsed.args[1], 10);
    if (Number.isFinite(n) && n > 0) {
      count = Math.min(10, n);
    }
  }

  const next = structuredClone(world);
  const origin = next.origin!;
  if (!origin.branches[branchName]) {
    return fail(world, t(locale, 'remote.originNoBranch', { name: branchName }));
  }

  syncCommitSeq(next);
  const events: AnimationEvent[] = [];
  const createdIds: string[] = [];

  for (let i = 0; i < count; i++) {
    const parentId = origin.branches[branchName].target;
    const newId = `C${origin.commitSeq}`;
    origin.commitSeq += 1;
    const maxSeq = Object.values(origin.commits).reduce((acc, c) => Math.max(acc, c.createdAtSeq), 0);
    origin.commits[newId] = {
      id: newId,
      parents: [parentId],
      message: `Teamwork commit on ${branchName}`,
      createdAtSeq: maxSeq + 1,
    };
    origin.branches[branchName].target = newId;
    createdIds.push(newId);
    events.push({ type: 'COMMIT_CREATED', repo: 'origin', commitId: newId, parentIds: [parentId] });
    events.push({
      type: 'REF_MOVED',
      repo: 'origin',
      refType: 'branch',
      name: branchName,
      fromCommitId: parentId,
      toCommitId: newId,
    });
  }

  syncCommitSeq(next);

  return {
    ok: true,
    world: next,
    events,
    output: [
      {
        kind: 'note',
        text: t(locale, 'remote.fakeTeamworkDone', {
          branch: branchName,
          count,
          ids: createdIds.join(' -> '),
        }),
      },
    ],
    isGitMutation: true,
  };
}

function parseRemoteAndRefspec(args: string[]): { remote: string; refspec?: string } {
  if (args.length === 0) return { remote: 'origin' };
  if (args.length === 1) {
    if (args[0] === 'origin') return { remote: 'origin' };
    return { remote: 'origin', refspec: args[0] };
  }
  return { remote: args[0], refspec: args[1] };
}

export interface FetchInternalResult {
  ok: boolean;
  world: WorldState;
  events: AnimationEvent[];
  output: CommandOutputLine[];
  mergeTargetRef?: string;
}

export function performFetch(
  world: WorldState,
  parsed: ParsedCommand,
  locale: Locale = 'zh'
): FetchInternalResult {
  if (!world.origin) {
    return {
      ok: false,
      world,
      events: [],
      output: [
        { kind: 'error', text: `fatal: ${t(locale, 'remote.noOrigin')}` },
        { kind: 'note', text: t(locale, 'remote.noOriginHint') },
      ],
    };
  }

  const { remote, refspec } = parseRemoteAndRefspec(parsed.args);
  if (remote !== 'origin') {
    return {
      ok: false,
      world,
      events: [],
      output: [{ kind: 'error', text: `fatal: ${t(locale, 'remote.unknownRemote', { name: remote })}` }],
    };
  }

  const next = structuredClone(world);
  const local = next.local;
  const origin = next.origin!;
  const events: AnimationEvent[] = [];
  const copiedAll: string[] = [];

  if (!refspec) {
    const refUpdates: CommandOutputLine[] = [];
    for (const [bName, bRef] of Object.entries(origin.branches)) {
      const copied = copyMissingCommits(origin, local, bRef.target);
      copiedAll.push(...copied);
      const rbName = `o/${bName}`;
      const prevTarget = local.remoteBranches[rbName]?.target;
      local.remoteBranches[rbName] = { name: rbName, target: bRef.target };
      if (prevTarget !== bRef.target) {
        events.push({
          type: 'REF_MOVED',
          repo: 'local',
          refType: 'remoteBranch',
          name: rbName,
          fromCommitId: prevTarget,
          toCommitId: bRef.target,
        });
        if (!prevTarget) {
          refUpdates.push({
            kind: 'git',
            text: ` * [new branch]      ${bName.padEnd(10)} -> ${rbName}`,
          });
        } else {
          refUpdates.push({
            kind: 'git',
            text: `   ${prevTarget}..${bRef.target}  ${bName.padEnd(10)} -> ${rbName}`,
          });
        }
      }
    }
    syncCommitSeq(next);

    if (copiedAll.length > 0) {
      events.push({ type: 'REMOTE_TRANSFER', direction: 'fetch', commitIds: copiedAll });
    }

    let mergeTargetRef: string | undefined;
    if (local.head.type === 'branch') {
      const curBranch = local.branches[local.head.ref];
      mergeTargetRef =
        curBranch?.upstream ??
        (local.remoteBranches[`o/${curBranch.name}`] ? `o/${curBranch.name}` : undefined);
    }

    const out: CommandOutputLine[] = [];
    if (refUpdates.length > 0) {
      if (copiedAll.length > 0) {
        const objCount = copiedAll.length * 3;
        out.push({
          kind: 'git',
          text:
            locale === 'zh'
              ? `remote: 枚举对象: ${objCount}, 完成.`
              : `remote: Enumerating objects: ${objCount}, done.`,
        });
        out.push({
          kind: 'git',
          text:
            locale === 'zh'
              ? `展开对象中: 100% (${objCount}/${objCount}), 完成.`
              : `Unpacking objects: 100% (${objCount}/${objCount}), done.`,
        });
      }
      out.push({
        kind: 'git',
        text: locale === 'zh' ? `来自 ${ORIGIN_URL}` : `From ${ORIGIN_URL}`,
      });
      out.push(...refUpdates);
    } else {
      out.push({ kind: 'note', text: t(locale, 'remote.fetchUpToDate') });
    }

    return {
      ok: true,
      world: next,
      events,
      mergeTargetRef,
      output: out,
    };
  }

  if (refspec.includes(':')) {
    const [srcExpr, dstName] = refspec.split(':');
    if (!dstName) {
      return {
        ok: false,
        world,
        events: [],
        output: [
          { kind: 'error', text: `fatal: ${t(locale, 'remote.fetchBadRefspec', { refspec })}` },
        ],
      };
    }

    if (!srcExpr) {
      if (local.branches[dstName]) {
        return {
          ok: false,
          world,
          events: [],
          output: [
            { kind: 'error', text: `fatal: ${t(locale, 'remote.localBranchExists', { name: dstName })}` },
          ],
        };
      }
      const headId = getHeadCommitId(local);
      local.branches[dstName] = { name: dstName, target: headId };
      events.push({ type: 'BRANCH_CREATED', repo: 'local', name: dstName, commitId: headId });
      return {
        ok: true,
        world: next,
        events,
        mergeTargetRef: dstName,
        output: [
          { kind: 'git', text: locale === 'zh' ? `来自 ${ORIGIN_URL}` : `From ${ORIGIN_URL}` },
          { kind: 'git', text: ` * [new branch]      HEAD       -> ${dstName}` },
          { kind: 'note', text: t(locale, 'remote.fetchEmptySrcCreated', { headId, name: dstName }) },
        ],
      };
    }

    const resolvedSrc = resolveRef(origin, srcExpr, locale);
    if (!resolvedSrc.ok) {
      return {
        ok: false,
        world,
        events: [],
        output: [
          { kind: 'error', text: `fatal: ${t(locale, 'remote.originRefMissing', { ref: srcExpr })}` },
        ],
      };
    }

    const copied = copyMissingCommits(origin, local, resolvedSrc.commitId);
    const prevTarget = local.branches[dstName]?.target;
    local.branches[dstName] = {
      name: dstName,
      target: resolvedSrc.commitId,
      upstream: local.branches[dstName]?.upstream,
    };
    syncCommitSeq(next);

    if (copied.length > 0) {
      events.push({ type: 'REMOTE_TRANSFER', direction: 'fetch', commitIds: copied });
    }
    if (prevTarget) {
      events.push({
        type: 'REF_MOVED',
        repo: 'local',
        refType: 'branch',
        name: dstName,
        fromCommitId: prevTarget,
        toCommitId: resolvedSrc.commitId,
      });
    } else {
      events.push({
        type: 'BRANCH_CREATED',
        repo: 'local',
        name: dstName,
        commitId: resolvedSrc.commitId,
      });
    }

    return {
      ok: true,
      world: next,
      events,
      mergeTargetRef: dstName,
      output: [
        { kind: 'git', text: locale === 'zh' ? `来自 ${ORIGIN_URL}` : `From ${ORIGIN_URL}` },
        {
          kind: 'git',
          text: prevTarget
            ? `   ${prevTarget}..${resolvedSrc.commitId}  ${srcExpr.padEnd(10)} -> ${dstName}`
            : ` * [new branch]      ${srcExpr.padEnd(10)} -> ${dstName}`,
        },
      ],
    };
  }

  const originBranch = origin.branches[refspec];
  if (!originBranch) {
    return {
      ok: false,
      world,
      events: [],
      output: [
        { kind: 'error', text: `fatal: ${t(locale, 'remote.originNoBranch', { name: refspec })}` },
      ],
    };
  }

  const copied = copyMissingCommits(origin, local, originBranch.target);
  const rbName = `o/${refspec}`;
  const prevTarget = local.remoteBranches[rbName]?.target;
  local.remoteBranches[rbName] = { name: rbName, target: originBranch.target };
  syncCommitSeq(next);

  if (copied.length > 0) {
    events.push({ type: 'REMOTE_TRANSFER', direction: 'fetch', commitIds: copied });
  }
  events.push({
    type: 'REF_MOVED',
    repo: 'local',
    refType: 'remoteBranch',
    name: rbName,
    fromCommitId: prevTarget,
    toCommitId: originBranch.target,
  });

  return {
    ok: true,
    world: next,
    events,
    mergeTargetRef: rbName,
    output: [
      { kind: 'git', text: locale === 'zh' ? `来自 ${ORIGIN_URL}` : `From ${ORIGIN_URL}` },
      {
        kind: 'git',
        text: prevTarget
          ? `   ${prevTarget}..${originBranch.target}  ${refspec.padEnd(10)} -> ${rbName}`
          : ` * [new branch]      ${refspec.padEnd(10)} -> ${rbName}`,
      },
    ],
  };
}

export function handleFetch(
  world: WorldState,
  parsed: ParsedCommand,
  locale: Locale = 'zh'
): ExecutionResult {
  const res = performFetch(world, parsed, locale);
  return {
    ok: res.ok,
    world: res.world,
    events: res.events,
    output: res.output,
    isGitMutation: res.ok,
  };
}

export function handlePush(
  world: WorldState,
  parsed: ParsedCommand,
  locale: Locale = 'zh'
): ExecutionResult {
  if (!world.origin) {
    return fail(world, t(locale, 'remote.noOrigin'), t(locale, 'remote.noOriginHint'));
  }

  const { remote, refspec } = parseRemoteAndRefspec(parsed.args);
  if (remote !== 'origin') {
    return fail(world, t(locale, 'remote.unknownRemote', { name: remote }));
  }

  const force = Boolean(parsed.flags['-f'] || parsed.flags['--force']);
  const next = structuredClone(world);
  const local = next.local;
  const origin = next.origin!;
  const events: AnimationEvent[] = [];

  let srcCommitId: string | null = null;
  let dstBranchName: string;
  let isDelete = false;

  if (!refspec) {
    if (local.head.type !== 'branch') {
      return fail(world, t(locale, 'remote.pushDetached'), t(locale, 'remote.pushDetachedHint'));
    }
    const curBranch = local.branches[local.head.ref];
    srcCommitId = curBranch.target;
    if (curBranch.upstream && curBranch.upstream.startsWith('o/')) {
      dstBranchName = curBranch.upstream.slice(2);
    } else {
      dstBranchName = curBranch.name;
    }
  } else if (refspec.includes(':')) {
    const [srcExpr, dstName] = refspec.split(':');
    if (!dstName) {
      return fail(world, t(locale, 'remote.pushBadRefspec', { refspec }));
    }
    dstBranchName = dstName;

    if (!srcExpr) {
      isDelete = true;
    } else {
      const resolved = resolveRef(local, srcExpr, locale);
      if (!resolved.ok) return fail(world, resolved.error);
      srcCommitId = resolved.commitId;
    }
  } else {
    const localBranch = local.branches[refspec];
    if (!localBranch) {
      return fail(
        world,
        t(locale, 'remote.pushNoLocalBranch', { name: refspec }),
        t(locale, 'remote.pushNoLocalBranchHint')
      );
    }
    srcCommitId = localBranch.target;
    dstBranchName = refspec;
  }

  if (origin.lockedBranches?.includes(dstBranchName)) {
    return {
      ok: false,
      world,
      events: [],
      output: [
        { kind: 'error', text: t(locale, 'remote.pushLocked', { branch: dstBranchName }) },
        { kind: 'git', text: `To ${ORIGIN_URL}` },
        {
          kind: 'error',
          text: ` ! [remote rejected] ${dstBranchName} -> ${dstBranchName} (protected branch hook declined)`,
        },
        {
          kind: 'error',
          text:
            locale === 'zh'
              ? `error: 推送一些引用到 '${ORIGIN_URL}' 失败`
              : `error: failed to push some refs to '${ORIGIN_URL}'`,
        },
        { kind: 'note', text: t(locale, 'remote.pushLockedHint', { branch: dstBranchName }) },
      ],
      isGitMutation: false,
    };
  }

  if (isDelete) {
    if (!origin.branches[dstBranchName]) {
      return fail(world, t(locale, 'remote.pushDeleteMissing', { branch: dstBranchName }));
    }
    delete origin.branches[dstBranchName];
    delete local.remoteBranches[`o/${dstBranchName}`];
    events.push({ type: 'BRANCH_DELETED', repo: 'origin', name: dstBranchName });
    return {
      ok: true,
      world: next,
      events,
      output: [
        { kind: 'git', text: `To ${ORIGIN_URL}` },
        { kind: 'git', text: ` - [deleted]         ${dstBranchName}` },
      ],
      isGitMutation: true,
    };
  }

  if (!srcCommitId) {
    return fail(world, t(locale, 'remote.pushNoSrc'));
  }

  const existingRemote = origin.branches[dstBranchName];
  if (existingRemote && !force) {
    const remoteTipInLocal = Boolean(local.commits[existingRemote.target]);
    const canFastForward =
      remoteTipInLocal && isAncestor(local, existingRemote.target, srcCommitId);
    if (!canFastForward) {
      return {
        ok: false,
        world,
        events: [],
        output: [
          { kind: 'git', text: `To ${ORIGIN_URL}` },
          { kind: 'error', text: t(locale, 'remote.pushRejectedNff', { branch: dstBranchName }) },
          {
            kind: 'error',
            text:
              locale === 'zh'
                ? `error: 推送一些引用到 '${ORIGIN_URL}' 失败`
                : `error: failed to push some refs to '${ORIGIN_URL}'`,
          },
          {
            kind: 'hint',
            text:
              locale === 'zh'
                ? `提示：${t(locale, 'remote.pushRejectedNffHint')}`
                : `hint: ${t(locale, 'remote.pushRejectedNffHint')}`,
          },
        ],
        isGitMutation: false,
      };
    }
  }

  const copied = copyMissingCommits(local, origin, srcCommitId);
  const prevOriginTarget = origin.branches[dstBranchName]?.target;
  origin.branches[dstBranchName] = { name: dstBranchName, target: srcCommitId };

  const rbName = `o/${dstBranchName}`;
  const prevTrackTarget = local.remoteBranches[rbName]?.target;
  local.remoteBranches[rbName] = { name: rbName, target: srcCommitId };
  syncCommitSeq(next);

  if (copied.length > 0) {
    events.push({ type: 'REMOTE_TRANSFER', direction: 'push', commitIds: copied });
  }
  if (prevOriginTarget) {
    events.push({
      type: 'REF_MOVED',
      repo: 'origin',
      refType: 'branch',
      name: dstBranchName,
      fromCommitId: prevOriginTarget,
      toCommitId: srcCommitId,
    });
  } else {
    events.push({
      type: 'BRANCH_CREATED',
      repo: 'origin',
      name: dstBranchName,
      commitId: srcCommitId,
    });
  }
  events.push({
    type: 'REF_MOVED',
    repo: 'local',
    refType: 'remoteBranch',
    name: rbName,
    fromCommitId: prevTrackTarget,
    toCommitId: srcCommitId,
  });

  if (prevOriginTarget === srcCommitId) {
    return {
      ok: true,
      world: next,
      events,
      output: [{ kind: 'git', text: locale === 'zh' ? 'Everything up-to-date' : 'Everything up-to-date' }],
      isGitMutation: true,
    };
  }

  const pushOut: CommandOutputLine[] = [];
  if (copied.length > 0) {
    const objCount = copied.length * 3;
    pushOut.push({
      kind: 'git',
      text:
        locale === 'zh'
          ? `枚举对象: ${objCount}, 完成.`
          : `Enumerating objects: ${objCount}, done.`,
    });
    pushOut.push({
      kind: 'git',
      text:
        locale === 'zh'
          ? `写入对象中: 100% (${objCount}/${objCount}), 完成.`
          : `Writing objects: 100% (${objCount}/${objCount}), done.`,
    });
  }
  pushOut.push({ kind: 'git', text: `To ${ORIGIN_URL}` });
  if (!prevOriginTarget) {
    pushOut.push({
      kind: 'git',
      text: ` * [new branch]      ${dstBranchName} -> ${dstBranchName}`,
    });
  } else if (force && !isAncestor(local, prevOriginTarget, srcCommitId)) {
    pushOut.push({
      kind: 'warning',
      text: ` + ${prevOriginTarget}...${srcCommitId} ${dstBranchName} -> ${dstBranchName} (forced update)`,
    });
  } else {
    pushOut.push({
      kind: 'git',
      text: `   ${prevOriginTarget}..${srcCommitId}  ${dstBranchName} -> ${dstBranchName}`,
    });
  }

  return {
    ok: true,
    world: next,
    events,
    output: pushOut,
    isGitMutation: true,
  };
}
