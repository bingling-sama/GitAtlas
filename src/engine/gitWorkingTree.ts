import type { Locale } from '@/i18n';
import { diffLines, hasConflictMarkers, merge3WayTrees } from './diffEngine';
import { cloneWorld, executeCommand } from './gitEngine';
import { findMergeBase, getHeadCommitId, isAncestor, resolveRef } from './refResolver';
import { syncCommitSeq } from './remoteEngine';
import type { AnimationEvent, CommandOutputLine, ParsedCommand, WorldState } from './types';
import {
  cloneShellState,
  ensureParentDirs,
  getHeadTree,
  getWorkingTreeSummary,
  normalizePath,
  pathToKey,
  type BisectState,
  type ShellState,
} from './vfs';

export interface WorkingTreeOpResult {
  ok: boolean;
  world: WorldState;
  shell: ShellState;
  events: AnimationEvent[];
  output: CommandOutputLine[];
  gitMutation: boolean;
  executedGitSubcmd?: string;
}

/** Syncs shell.committedFiles to match world's current HEAD commit tree */
export function syncCommittedBaseline(world: WorldState, shell: ShellState): void {
  shell.committedFiles = getHeadTree(world);
}

/** Applies stagedFiles (or all files when stageAll=true) onto HEAD tree */
function buildNextCommitTree(
  world: WorldState,
  shell: ShellState,
  stageAll: boolean
): Record<string, string> {
  if (stageAll) {
    return { ...shell.files };
  }
  const nextTree = getHeadTree(world);
  for (const [k, v] of Object.entries(shell.stagedFiles)) {
    if (v === null) {
      delete nextTree[k];
    } else {
      nextTree[k] = v;
    }
  }
  return nextTree;
}

/**
 * Transitions working tree files from oldHeadTree -> newHeadTree on checkout/switch.
 * Rejects if a dirty file in the working tree would be overwritten by a different version in target.
 */
export function applyCheckoutTreeTransition(
  oldWorld: WorldState,
  newWorld: WorldState,
  shell: ShellState,
  locale: Locale
): { ok: true; shell: ShellState } | { ok: false; error: string } {
  const oldTree = getHeadTree(oldWorld);
  const newTree = getHeadTree(newWorld);
  const nextShell = cloneShellState(shell);

  // Check for dirty-file collisions
  const collisions: string[] = [];
  const allKeys = new Set([
    ...Object.keys(oldTree),
    ...Object.keys(newTree),
    ...Object.keys(nextShell.files),
  ]);

  for (const key of allKeys) {
    const oldVal = oldTree[key];
    const newVal = newTree[key];
    if (oldVal === newVal) continue; // File didn't change between commits

    const workVal = nextShell.files[key];
    const isDirty = workVal !== oldVal || key in nextShell.stagedFiles;
    if (isDirty) {
      collisions.push(key);
    }
  }

  if (collisions.length > 0) {
    return {
      ok: false,
      error:
        locale === 'zh'
          ? `error: 切换分支会覆盖以下未提交的本地修改: ${collisions.join(', ')}。请先 git commit 或 git stash 保存现场。`
          : `error: Your local changes to the following files would be overwritten: ${collisions.join(', ')}. Please commit or git stash them first.`,
    };
  }

  // Update tracked files to target tree while preserving untracked files
  for (const key of Object.keys(oldTree)) {
    if (!(key in newTree)) {
      delete nextShell.files[key];
    }
  }
  for (const [key, val] of Object.entries(newTree)) {
    nextShell.files[key] = val;
    ensureParentDirs(nextShell, key);
  }

  nextShell.committedFiles = { ...newTree };
  return { ok: true, shell: nextShell };
}

/** Updates working tree & staging area according to reset --soft | --mixed | --hard */
export function applyResetModeToShell(
  nextWorld: WorldState,
  shell: ShellState,
  parsed: ParsedCommand
): ShellState {
  const nextShell = cloneShellState(shell);
  const targetTree = getHeadTree(nextWorld);

  if (parsed.flags['--hard']) {
    nextShell.files = { ...targetTree };
    for (const k of Object.keys(targetTree)) ensureParentDirs(nextShell, k);
    nextShell.stagedFiles = {};
    nextShell.pendingOp = null;
  } else if (parsed.flags['--soft']) {
    // Keep both stagedFiles and working files; promote diff between old HEAD and new HEAD into stagedFiles
    const oldCommitted = shell.committedFiles;
    const keys = new Set([...Object.keys(targetTree), ...Object.keys(oldCommitted)]);
    for (const k of keys) {
      if (!(k in nextShell.stagedFiles) && oldCommitted[k] !== targetTree[k]) {
        nextShell.stagedFiles[k] = k in oldCommitted ? oldCommitted[k] : null;
      }
    }
  } else {
    // --mixed (default): clear staging area, keep working tree files untouched
    nextShell.stagedFiles = {};
  }

  nextShell.committedFiles = { ...targetTree };
  return nextShell;
}

/** Handles `git commit` with real CommitNode.tree snapshot + merge-conflict completion */
export function handleTreeAwareCommit(
  world: WorldState,
  shell: ShellState,
  parsed: ParsedCommand,
  expandedRaw: string,
  locale: Locale
): WorkingTreeOpResult {
  const nextShell = cloneShellState(shell);
  const stageAll = Boolean(parsed.flags['-a'] || parsed.flags['--all']);

  // Completing an in-progress merge after resolving conflicts
  if (nextShell.pendingOp?.kind === 'merge') {
    const unresolved = nextShell.pendingOp.conflictFiles.filter((f) => {
      const content = nextShell.files[f] ?? '';
      return hasConflictMarkers(content) || !(f in nextShell.stagedFiles);
    });
    if (unresolved.length > 0) {
      return {
        ok: false,
        world,
        shell,
        events: [],
        output: [
          {
            kind: 'error',
            text:
              locale === 'zh'
                ? `error: 仍有未解决或未暂存的冲突文件: ${unresolved.join(', ')}`
                : `error: Unresolved or unstaged conflict file(s): ${unresolved.join(', ')}`,
          },
          {
            kind: 'hint',
            text:
              locale === 'zh'
                ? 'hint: 请先用 `nano <文件>` 删除冲突标记，再执行 `git add <文件>`，最后 `git commit`。'
                : 'hint: Edit files with `nano <file>` to remove conflict markers, run `git add <file>`, then `git commit`.',
          },
        ],
        gitMutation: false,
      };
    }

    const nextWorld = cloneWorld(world);
    const repo = nextWorld.local;
    const headId = getHeadCommitId(repo);
    const targetId = nextShell.pendingOp.targetCommitId;
    const targetRef = nextShell.pendingOp.targetRef;
    const mergedTree = buildNextCommitTree(nextWorld, nextShell, stageAll);
    const customMsg =
      typeof parsed.flags['-m'] === 'string'
        ? parsed.flags['-m']
        : typeof parsed.flags['--message'] === 'string'
          ? parsed.flags['--message']
          : `Merge ${targetRef} into ${repo.head.type === 'branch' ? repo.head.ref : headId}`;

    syncCommitSeq(nextWorld);
    const newId = `C${repo.commitSeq}`;
    repo.commitSeq += 1;
    const maxSeq = Object.values(repo.commits).reduce((acc, c) => Math.max(acc, c.createdAtSeq), 0);
    repo.commits[newId] = {
      id: newId,
      parents: [headId, targetId],
      message: customMsg,
      tree: mergedTree,
      createdAtSeq: maxSeq + 1,
    };
    syncCommitSeq(nextWorld);

    const events: AnimationEvent[] = [
      { type: 'COMMIT_CREATED', repo: 'local', commitId: newId, parentIds: [headId, targetId] },
    ];
    if (repo.head.type === 'branch') {
      repo.branches[repo.head.ref].target = newId;
      events.push({
        type: 'REF_MOVED',
        repo: 'local',
        refType: 'branch',
        name: repo.head.ref,
        fromCommitId: headId,
        toCommitId: newId,
      });
    } else {
      repo.head = { type: 'detached', commitId: newId };
      events.push({
        type: 'REF_MOVED',
        repo: 'local',
        refType: 'head',
        name: 'HEAD',
        fromCommitId: headId,
        toCommitId: newId,
      });
    }

    nextShell.pendingOp = null;
    nextShell.stagedFiles = {};
    nextShell.committedFiles = { ...mergedTree };
    nextShell.reflog.unshift({
      commitId: newId,
      action: 'commit (merge)',
      detail: customMsg,
    });

    return {
      ok: true,
      world: nextWorld,
      shell: nextShell,
      events,
      output: [
        {
          kind: 'success',
          text:
            locale === 'zh'
              ? `冲突已解决！已创建合并提交 ${newId}（${customMsg}）`
              : `Conflict resolved! Created merge commit ${newId} (${customMsg})`,
        },
      ],
      gitMutation: true,
      executedGitSubcmd: 'merge',
    };
  }

  // Standard commit via gitEngine, then stamp exact CommitNode.tree
  const nextTree = buildNextCommitTree(world, nextShell, stageAll);
  const gitRes = executeCommand(world, expandedRaw, locale);
  if (!gitRes.ok) {
    return {
      ok: false,
      world,
      shell,
      events: [],
      output: gitRes.output,
      gitMutation: false,
    };
  }

  const newHeadId = getHeadCommitId(gitRes.world.local);
  if (gitRes.world.local.commits[newHeadId]) {
    gitRes.world.local.commits[newHeadId].tree = { ...nextTree };
  }

  nextShell.committedFiles = { ...nextTree };
  nextShell.stagedFiles = {};
  nextShell.reflog.unshift({
    commitId: newHeadId,
    action: 'commit',
    detail: expandedRaw,
  });
  if (nextShell.reflog.length > 40) nextShell.reflog.length = 40;

  return {
    ok: true,
    world: gitRes.world,
    shell: nextShell,
    events: gitRes.events,
    output: gitRes.output,
    gitMutation: gitRes.isGitMutation,
    executedGitSubcmd: 'commit',
  };
}

/** Handles conflict-aware `git merge` and `git merge --abort` */
export function handleTreeAwareMerge(
  world: WorldState,
  shell: ShellState,
  parsed: ParsedCommand,
  expandedRaw: string,
  locale: Locale
): WorkingTreeOpResult {
  // Handle `git merge --abort`
  if (parsed.flags['--abort']) {
    if (shell.pendingOp?.kind !== 'merge') {
      return {
        ok: false,
        world,
        shell,
        events: [],
        output: [
          {
            kind: 'error',
            text:
              locale === 'zh'
                ? 'fatal: 当前没有正在进行的合并可中止。'
                : 'fatal: There is no merge to abort.',
          },
        ],
        gitMutation: false,
      };
    }
    const nextShell = cloneShellState(shell);
    const restoredWorld = cloneWorld(shell.pendingOp.abortWorld);
    nextShell.files = { ...shell.pendingOp.abortFiles };
    nextShell.stagedFiles = { ...shell.pendingOp.abortStaged };
    nextShell.committedFiles = getHeadTree(restoredWorld);
    nextShell.pendingOp = null;
    return {
      ok: true,
      world: restoredWorld,
      shell: nextShell,
      events: [],
      output: [
        {
          kind: 'warning',
          text:
            locale === 'zh'
              ? '已中止合并，工作区与暂存区已恢复至合并前状态。'
              : 'Merge aborted; working tree restored to pre-merge state.',
        },
      ],
      gitMutation: false,
    };
  }

  if (shell.pendingOp) {
    return {
      ok: false,
      world,
      shell,
      events: [],
      output: [
        {
          kind: 'error',
          text:
            locale === 'zh'
              ? `fatal: 当前正处于 ${shell.pendingOp.kind.toUpperCase()} 冲突处理中，请先解决冲突或执行 --abort。`
              : `fatal: A ${shell.pendingOp.kind} is already in progress. Resolve conflicts or run --abort.`,
        },
      ],
      gitMutation: false,
    };
  }

  const targetExpr = parsed.args[0];
  if (!targetExpr) {
    const base = executeCommand(world, expandedRaw, locale);
    return { ok: base.ok, world: base.world, shell, events: base.events, output: base.output, gitMutation: false };
  }

  const resolved = resolveRef(world.local, targetExpr, locale);
  if (!resolved.ok) {
    return {
      ok: false,
      world,
      shell,
      events: [],
      output: [{ kind: 'error', text: `fatal: ${resolved.error}` }],
      gitMutation: false,
    };
  }

  const headId = getHeadCommitId(world.local);
  const targetId = resolved.commitId;

  // Check for 3-way content conflict only on true diverged merges
  if (!isAncestor(world.local, targetId, headId) && !isAncestor(world.local, headId, targetId)) {
    const baseId = findMergeBase(world.local, headId, targetId);
    const baseTree = baseId ? world.local.commits[baseId]?.tree : undefined;
    const oursTree = world.local.commits[headId]?.tree;
    const theirsTree = world.local.commits[targetId]?.tree;
    const oursLabel =
      world.local.head.type === 'branch' ? `HEAD (${world.local.head.ref})` : `HEAD (${headId})`;

    const mergeRes = merge3WayTrees(baseTree, oursTree, theirsTree, oursLabel, targetExpr);

    if (mergeRes.conflicts.length > 0) {
      const nextShell = cloneShellState(shell);
      nextShell.pendingOp = {
        kind: 'merge',
        targetRef: targetExpr,
        targetCommitId: targetId,
        conflictFiles: mergeRes.conflicts,
        abortWorld: cloneWorld(world),
        abortFiles: { ...shell.files },
        abortStaged: { ...shell.stagedFiles },
      };

      // Write merged + conflict-marked files into working tree; stage clean changes
      const headTree = getHeadTree(world);
      nextShell.files = { ...mergeRes.tree };
      for (const k of Object.keys(mergeRes.tree)) ensureParentDirs(nextShell, k);
      nextShell.stagedFiles = {};
      for (const [k, v] of Object.entries(mergeRes.tree)) {
        if (!mergeRes.conflicts.includes(k) && v !== headTree[k]) {
          nextShell.stagedFiles[k] = v;
        }
      }

      const out: CommandOutputLine[] = mergeRes.conflicts.map((f) => ({
        kind: 'error',
        text: `CONFLICT (content): Merge conflict in ${f}`,
      }));
      out.push({
        kind: 'warning',
        text:
          locale === 'zh'
            ? '自动合并失败！请修复冲突后暂存并提交结果。'
            : 'Automatic merge failed; fix conflicts and then commit the result.',
      });
      out.push({
        kind: 'hint',
        text:
          locale === 'zh'
            ? `提示: 运行 \`nano ${mergeRes.conflicts[0]}\` 删除 <<<<<<< / ======= / >>>>>>> 标记并保存，然后执行 \`git add ${mergeRes.conflicts[0]}\` 和 \`git commit\`（或 \`git merge --abort\` 放弃）。`
            : `hint: Run \`nano ${mergeRes.conflicts[0]}\` to remove conflict markers, then \`git add ${mergeRes.conflicts[0]}\` and \`git commit\` (or \`git merge --abort\`).`,
      });

      return {
        ok: false,
        world,
        shell: nextShell,
        events: [],
        output: out,
        gitMutation: false,
      };
    }
  }

  // Clean merge (or fast-forward): delegate to gitEngine and sync working tree
  const gitRes = executeCommand(world, expandedRaw, locale);
  const nextShell = cloneShellState(shell);
  if (gitRes.ok && gitRes.isGitMutation) {
    const newTree = getHeadTree(gitRes.world);
    nextShell.files = { ...newTree };
    for (const k of Object.keys(newTree)) ensureParentDirs(nextShell, k);
    nextShell.committedFiles = { ...newTree };
    nextShell.stagedFiles = {};
    nextShell.reflog.unshift({
      commitId: getHeadCommitId(gitRes.world.local),
      action: 'merge',
      detail: expandedRaw,
    });
  }
  return {
    ok: gitRes.ok,
    world: gitRes.world,
    shell: nextShell,
    events: gitRes.events,
    output: gitRes.output,
    gitMutation: gitRes.isGitMutation,
    executedGitSubcmd: gitRes.ok ? 'merge' : undefined,
  };
}

/** Handles `git blame <file>` by walking commit ancestry from HEAD back to root */
export function handleGitBlame(
  world: WorldState,
  shell: ShellState,
  parsed: ParsedCommand,
  locale: Locale
): WorkingTreeOpResult {
  const target = parsed.args[0];
  if (!target) {
    return {
      ok: false,
      world,
      shell,
      events: [],
      output: [
        {
          kind: 'error',
          text: locale === 'zh' ? '用法: git blame <文件路径>' : 'usage: git blame <file>',
        },
      ],
      gitMutation: false,
    };
  }

  const key = pathToKey(normalizePath(shell.cwd, target));
  const headId = getHeadCommitId(world.local);
  const headContent = world.local.commits[headId]?.tree?.[key] ?? shell.files[key];

  if (headContent === undefined) {
    return {
      ok: false,
      world,
      shell,
      events: [],
      output: [{ kind: 'error', text: `fatal: no such path '${target}' in HEAD` }],
      gitMutation: false,
    };
  }

  // Build linear first-parent ancestry chain from oldest -> HEAD
  const chain: string[] = [];
  let cursor: string | undefined = headId;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor);
    chain.push(cursor);
    cursor = world.local.commits[cursor]?.parents[0];
  }
  chain.reverse();

  // Attribute each line to the commit in `chain` that last introduced it
  const currentLines = headContent.replace(/\n$/, '').split('\n');
  let owners: string[] = [];
  let prevLines: string[] = [];

  for (const cid of chain) {
    const content = world.local.commits[cid]?.tree?.[key];
    if (content === undefined) {
      prevLines = [];
      owners = [];
      continue;
    }
    const nextLines = content.replace(/\n$/, '').split('\n');
    const ops = diffLines(prevLines, nextLines);
    const nextOwners: string[] = [];
    let prevIdx = 0;
    for (const op of ops) {
      if (op.type === 'equal') {
        nextOwners.push(owners[prevIdx] ?? cid);
        prevIdx += 1;
      } else if (op.type === 'delete') {
        prevIdx += 1;
      } else {
        nextOwners.push(cid);
      }
    }
    prevLines = nextLines;
    owners = nextOwners;
  }

  const author = shell.gitConfig['user.name'] ?? 'Git Explorer';
  const out: CommandOutputLine[] = currentLines.map((line, i) => {
    const owner = owners[i] ?? headId;
    const isUncommitted = shell.files[key] !== world.local.commits[headId]?.tree?.[key] && i >= prevLines.length;
    const tag = isUncommitted ? '0000' : owner;
    return {
      kind: owner === headId ? 'success' : 'git',
      text: `${tag.padEnd(5)} (${author.slice(0, 12).padEnd(12)} ${String(i + 1).padStart(2)}) ${line}`,
    };
  });

  return { ok: true, world, shell, events: [], output: out, gitMutation: false };
}

/** Handles `git shortlog` */
export function handleGitShortlog(world: WorldState, shell: ShellState): WorkingTreeOpResult {
  const repo = world.local;
  const author = shell.gitConfig['user.name'] ?? 'Git Explorer';
  const commits = Object.values(repo.commits).sort((a, b) => b.createdAtSeq - a.createdAtSeq);
  const out: CommandOutputLine[] = [
    { kind: 'warning', text: `${author} (${commits.length}):` },
    ...commits.slice(0, 15).map((c) => ({
      kind: 'git' as const,
      text: `      ${c.id}  ${c.message ?? '(commit)'}`,
    })),
  ];
  return { ok: true, world, shell, events: [], output: out, gitMutation: false };
}

/** Handles `git bisect start | bad [ref] | good [ref] | reset` */
export function handleGitBisect(
  world: WorldState,
  shell: ShellState,
  parsed: ParsedCommand,
  locale: Locale
): WorkingTreeOpResult {
  const sub = parsed.args[0];
  if (!sub || !['start', 'bad', 'good', 'reset'].includes(sub)) {
    return {
      ok: false,
      world,
      shell,
      events: [],
      output: [
        {
          kind: 'info',
          text:
            locale === 'zh'
              ? '用法: git bisect start | bad [ref] | good [ref] | reset'
              : 'usage: git bisect start | bad [ref] | good [ref] | reset',
        },
      ],
      gitMutation: false,
    };
  }

  const nextShell = cloneShellState(shell);
  const nextWorld = cloneWorld(world);
  const repo = nextWorld.local;

  if (sub === 'start') {
    nextShell.bisect = {
      active: true,
      goodCommitIds: [],
      origHead: structuredClone(repo.head),
      candidates: [],
      stepsRemaining: 0,
    };
    return {
      ok: true,
      world: nextWorld,
      shell: nextShell,
      events: [],
      output: [
        {
          kind: 'info',
          text:
            locale === 'zh'
              ? '已启动二分排障（git bisect）。请标记 `git bisect bad [ref]` 和 `git bisect good <ref>`。'
              : 'Bisect started. Mark `git bisect bad [ref]` and `git bisect good <ref>`.',
        },
      ],
      gitMutation: false,
    };
  }

  if (sub === 'reset') {
    if (!nextShell.bisect?.active) {
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: [
          {
            kind: 'hint',
            text: locale === 'zh' ? '当前没有正在进行的 bisect。' : 'We are not bisecting.',
          },
        ],
        gitMutation: false,
      };
    }
    const prevHead = getHeadCommitId(repo);
    repo.head = structuredClone(nextShell.bisect.origHead);
    const restoredId = getHeadCommitId(repo);
    nextShell.bisect = null;
    const restoredTree = getHeadTree(nextWorld);
    nextShell.files = { ...restoredTree };
    nextShell.committedFiles = { ...restoredTree };
    nextShell.stagedFiles = {};
    return {
      ok: true,
      world: nextWorld,
      shell: nextShell,
      events: [
        {
          type: 'REF_MOVED',
          repo: 'local',
          refType: 'head',
          name: 'HEAD',
          fromCommitId: prevHead,
          toCommitId: restoredId,
        },
      ],
      output: [
        {
          kind: 'success',
          text:
            locale === 'zh'
              ? `已结束 bisect 并回到 ${restoredId}。`
              : `Bisect reset to ${restoredId}.`,
        },
      ],
      gitMutation: false,
    };
  }

  if (!nextShell.bisect?.active) {
    return {
      ok: false,
      world,
      shell,
      events: [],
      output: [
        {
          kind: 'error',
          text:
            locale === 'zh'
              ? '请先执行 `git bisect start` 开启二分查找。'
              : 'You need to start by running `git bisect start`.',
        },
      ],
      gitMutation: false,
    };
  }

  const refExpr = parsed.args[1] ?? 'HEAD';
  const resolved = resolveRef(repo, refExpr, locale);
  if (!resolved.ok) {
    return {
      ok: false,
      world,
      shell,
      events: [],
      output: [{ kind: 'error', text: `fatal: ${resolved.error}` }],
      gitMutation: false,
    };
  }

  const bisect: BisectState = nextShell.bisect;
  if (sub === 'bad') {
    bisect.badCommitId = resolved.commitId;
  } else {
    if (!bisect.goodCommitIds.includes(resolved.commitId)) {
      bisect.goodCommitIds.push(resolved.commitId);
    }
  }

  if (!bisect.badCommitId || bisect.goodCommitIds.length === 0) {
    return {
      ok: true,
      world: nextWorld,
      shell: nextShell,
      events: [],
      output: [
        {
          kind: 'info',
          text:
            locale === 'zh'
              ? `已标记 ${resolved.commitId} 为 ${sub}，还需要标记一个 ${sub === 'bad' ? 'good' : 'bad'} 提交即可开始二分。`
              : `Marked ${resolved.commitId} as ${sub}. Waiting for a ${sub === 'bad' ? 'good' : 'bad'} commit.`,
        },
      ],
      gitMutation: false,
    };
  }

  // Collect commits strictly between good(s) and bad (inclusive of bad, exclusive of good)
  const candidates: string[] = [];
  const visited = new Set<string>();
  const queue = [bisect.badCommitId];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);
    const isGoodOrAncestorOfGood = bisect.goodCommitIds.some((g) => isAncestor(repo, id, g));
    if (isGoodOrAncestorOfGood) continue;
    candidates.push(id);
    for (const p of repo.commits[id]?.parents ?? []) {
      if (!visited.has(p)) queue.push(p);
    }
  }

  // Exclude bad itself if there are earlier suspects
  const testable = candidates.filter((id) => id !== bisect.badCommitId);
  if (testable.length === 0) {
    const culprit = bisect.badCommitId;
    const msg = repo.commits[culprit]?.message ?? '';
    return {
      ok: true,
      world: nextWorld,
      shell: nextShell,
      events: [],
      output: [
        {
          kind: 'success',
          text:
            locale === 'zh'
              ? `🎯 定位成功！${culprit} 是首个引入问题的提交${msg ? ` (${msg})` : ''}。运行 \`git bisect reset\` 返回原分支。`
              : `🎯 ${culprit} is the first bad commit${msg ? ` (${msg})` : ''}. Run \`git bisect reset\` to finish.`,
        },
      ],
      gitMutation: false,
    };
  }

  const mid = testable[Math.floor(testable.length / 2)];
  const prevHead = getHeadCommitId(repo);
  repo.head = { type: 'detached', commitId: mid };
  const midTree = getHeadTree(nextWorld);
  nextShell.files = { ...midTree };
  nextShell.committedFiles = { ...midTree };
  nextShell.stagedFiles = {};
  bisect.candidates = testable;
  bisect.stepsRemaining = Math.max(1, Math.ceil(Math.log2(testable.length + 1)));

  return {
    ok: true,
    world: nextWorld,
    shell: nextShell,
    events: [
      {
        type: 'REF_MOVED',
        repo: 'local',
        refType: 'head',
        name: 'HEAD',
        fromCommitId: prevHead,
        toCommitId: mid,
      },
    ],
    output: [
      {
        kind: 'warning',
        text:
          locale === 'zh'
            ? `Bisecting: 剩余 ${testable.length} 个候选提交（约 ${bisect.stepsRemaining} 步），已检出中间提交 ${mid}`
            : `Bisecting: ${testable.length} revision(s) left (~${bisect.stepsRemaining} step(s)); checked out ${mid}`,
      },
    ],
    gitMutation: false,
  };
}

/** Summarizes working tree status including active conflict files */
export function getConflictAwareStatusLines(
  _world: WorldState,
  shell: ShellState,
  locale: Locale
): CommandOutputLine[] {
  const extra: CommandOutputLine[] = [];

  if (shell.pendingOp) {
    extra.push({
      kind: 'error',
      text:
        locale === 'zh'
          ? `未合并的路径 (Unmerged paths · ${shell.pendingOp.kind.toUpperCase()} 中):`
          : `Unmerged paths (${shell.pendingOp.kind.toUpperCase()} in progress):`,
    });
    for (const f of shell.pendingOp.conflictFiles) {
      const stillMarked = hasConflictMarkers(shell.files[f] ?? '');
      const staged = f in shell.stagedFiles && !stillMarked;
      extra.push({
        kind: staged ? 'success' : 'error',
        text: staged
          ? `  resolved (staged): ${f}`
          : `  both modified:     ${f}`,
      });
    }
    extra.push({
      kind: 'hint',
      text:
        locale === 'zh'
          ? '  (修复冲突后执行 `git add <文件>` 并 `git commit`，或 `git merge --abort` 中止)'
          : '  (fix conflicts then run `git add <file>` and `git commit`, or `git merge --abort`)',
    });
    return extra;
  }

  const summary = getWorkingTreeSummary(shell);
  if (summary.hasStaged) {
    extra.push({
      kind: 'success',
      text: locale === 'zh' ? '暂存区待提交的变更 (Changes to be committed):' : 'Changes to be committed:',
    });
    for (const f of summary.stagedAdded) extra.push({ kind: 'success', text: `  new file:   ${f}` });
    for (const f of summary.stagedModified) extra.push({ kind: 'success', text: `  modified:   ${f}` });
    for (const f of summary.stagedDeleted) extra.push({ kind: 'success', text: `  deleted:    ${f}` });
  }

  if (summary.unstagedModified.length || summary.unstagedDeleted.length) {
    extra.push({
      kind: 'warning',
      text: locale === 'zh' ? '未暂存的修改 (Changes not staged for commit):' : 'Changes not staged for commit:',
    });
    for (const f of summary.unstagedModified) extra.push({ kind: 'error', text: `  modified:   ${f}` });
    for (const f of summary.unstagedDeleted) extra.push({ kind: 'error', text: `  deleted:    ${f}` });
  }

  if (summary.untracked.length) {
    extra.push({
      kind: 'hint',
      text: locale === 'zh' ? '未跟踪文件 (Untracked files):' : 'Untracked files:',
    });
    for (const f of summary.untracked) extra.push({ kind: 'error', text: `  ${f}` });
  }

  if (!summary.isDirty) {
    extra.push({
      kind: 'hint',
      text:
        locale === 'zh'
          ? '工作区干净 (nothing to commit, working tree clean)'
          : 'nothing to commit, working tree clean',
    });
  }

  return extra;
}
