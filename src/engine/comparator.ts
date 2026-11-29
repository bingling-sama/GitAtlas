import { t, type Locale } from '@/i18n';
import { hasConflictMarkers } from './diffEngine';
import { getHeadCommitId } from './refResolver';
import type { CommitNode, RepoState, WorldState } from './types';
import { createStarterFiles, getHeadTree, getWorkingTreeSummary, type ShellState } from './vfs';

export interface ExpectedFileCheck {
  /** All substrings that must be present in the file */
  includes?: string[];
  /** Substrings that must NOT be present in the file */
  excludes?: string[];
}

export interface CompareCheckItem {
  id: string;
  label: string;
  passed: boolean;
}

export interface CompareOptions {
  /** Whether HEAD (attached branch or detached commit position) must match goal */
  compareHead?: boolean;
  /** Whether tags must match goal (default: true if goal has any tags) */
  compareTags?: boolean;
  /** Whether remote repo (`origin`) and `remoteBranches` must match goal */
  compareRemote?: boolean;
  /** Whether branch upstream tracking links must match goal */
  compareUpstream?: boolean;
  /** If provided, only these local branches are required to match */
  branchesToCompare?: string[];
  /** Whether 2-parent merge commits must match parent order strictly (default: false) */
  strictMergeParentOrder?: boolean;
  /** Optional check requiring specific commit commands to have been executed (e.g. git describe) */
  requiredExecutedSubcommands?: string[];
  /** Require no active merge/rebase conflict state */
  requireNoConflicts?: boolean;
  /** Require working tree to have no unstaged or staged tracked changes */
  requireCleanWorkingTree?: boolean;
  /** Require git stash stack to be empty */
  requireEmptyStash?: boolean;
  /** Require specific HEAD tree files to satisfy content checks */
  expectedHeadFiles?: Record<string, ExpectedFileCheck>;
  /** Files that must NOT exist in HEAD commit tree */
  forbiddenHeadFiles?: string[];
  /** Require specific local branch tip trees to satisfy file content checks */
  expectedBranchFiles?: Record<string, Record<string, ExpectedFileCheck>>;
  /** Require specific origin/<branch> tip trees to satisfy file content checks */
  expectedOriginFiles?: Record<string, Record<string, ExpectedFileCheck>>;
  /** Files that must NOT exist in origin/<branch> tip commit tree */
  forbiddenOriginFiles?: Record<string, string[]>;
  /**
   * Topology comparison mode:
   * - 'exact' (default): full graph isomorphism against goalWorld
   * - 'linear-only': branches/HEAD/tags must exist and required branches have no merge commits
   * - 'skip': skip commit topology isomorphism (validate via branches + file/working-tree rules)
   */
  topologyMode?: 'exact' | 'linear-only' | 'skip';
}

export interface CompareResult {
  matched: boolean;
  reason?: string;
}

function getLineageFingerprint(commit: CommitNode, initialCommitIds: Set<string>): string | null {
  if (commit.originId) {
    // Trace base origin (if copied from an initial commit or a named lineage)
    return commit.originId;
  }
  if (initialCommitIds.has(commit.id)) {
    return commit.id;
  }
  return null;
}

function compareRepos(
  current: RepoState,
  goal: RepoState,
  initialCommitIds: Set<string>,
  options: CompareOptions,
  isOriginRepo = false,
  locale: Locale = 'zh'
): CompareResult {
  const goalBranchNames = options.branchesToCompare && !isOriginRepo
    ? options.branchesToCompare
    : Object.keys(goal.branches);

  // 1. Check required local branches exist
  for (const name of goalBranchNames) {
    if (!current.branches[name]) {
      return { matched: false, reason: t(locale, 'cmp.missingBranch', { name }) };
    }
    if (options.compareUpstream && !isOriginRepo) {
      if (current.branches[name].upstream !== goal.branches[name].upstream) {
        return {
          matched: false,
          reason: t(locale, 'cmp.upstreamMismatch', { name }),
        };
      }
    }
  }

  // When checking origin repo, ensure deleted remote branches are actually absent (e.g. `git push origin :foo`)
  if (isOriginRepo) {
    for (const currName of Object.keys(current.branches)) {
      if (!goal.branches[currName]) {
        return { matched: false, reason: t(locale, 'cmp.remoteShouldDelete', { name: currName }) };
      }
    }
  }

  // 2. Check remote tracking branches (o/*) when remote comparison is enabled
  if (options.compareRemote && !isOriginRepo) {
    for (const [rbName, goalRb] of Object.entries(goal.remoteBranches)) {
      if (!current.remoteBranches[rbName]) {
        return { matched: false, reason: t(locale, 'cmp.missingRemoteBranch', { name: rbName }) };
      }
      if (!goalRb.target) continue;
    }
  }

  // 3. Check tags
  const shouldCheckTags = options.compareTags ?? Object.keys(goal.tags).length > 0;
  if (shouldCheckTags) {
    for (const tagName of Object.keys(goal.tags)) {
      if (!current.tags[tagName]) {
        return { matched: false, reason: t(locale, 'cmp.missingTag', { name: tagName }) };
      }
    }
  }

  // 4. Check HEAD attachment mode when compareHead is true
  if (options.compareHead && !isOriginRepo) {
    if (goal.head.type !== current.head.type) {
      return { matched: false, reason: t(locale, 'cmp.headModeMismatch') };
    }
    if (goal.head.type === 'branch' && current.head.type === 'branch') {
      if (goal.head.ref !== current.head.ref) {
        return { matched: false, reason: t(locale, 'cmp.headBranchMismatch', { name: goal.head.ref }) };
      }
    }
  }

  // 5. Collect all (goalCommitId, currentCommitId) anchor pairs that must be isomorphic
  const anchorPairs: Array<[string, string]> = [];

  for (const name of goalBranchNames) {
    anchorPairs.push([goal.branches[name].target, current.branches[name].target]);
  }

  if (options.compareRemote && !isOriginRepo) {
    for (const [rbName, goalRb] of Object.entries(goal.remoteBranches)) {
      anchorPairs.push([goalRb.target, current.remoteBranches[rbName].target]);
    }
  }

  if (shouldCheckTags) {
    for (const [tagName, goalTag] of Object.entries(goal.tags)) {
      anchorPairs.push([goalTag.target, current.tags[tagName].target]);
    }
  }

  if (options.compareHead && !isOriginRepo) {
    anchorPairs.push([getHeadCommitId(goal), getHeadCommitId(current)]);
  }

  // 6. Backtracking graph isomorphism check across all anchor pairs simultaneously
  const strictOrder = options.strictMergeParentOrder ?? false;

  function matchQueue(
    queue: Array<[string, string]>,
    goalToCurr: Map<string, string>,
    currToGoal: Map<string, string>
  ): boolean {
    if (queue.length === 0) return true;

    const [gId, cId] = queue[0];
    const rest = queue.slice(1);

    const existingC = goalToCurr.get(gId);
    const existingG = currToGoal.get(cId);

    if (existingC !== undefined || existingG !== undefined) {
      if (existingC !== cId || existingG !== gId) return false;
      return matchQueue(rest, goalToCurr, currToGoal);
    }

    const gNode = goal.commits[gId];
    const cNode = current.commits[cId];
    if (!gNode || !cNode) return false;

    // Parent count must match
    if (gNode.parents.length !== cNode.parents.length) return false;

    // Revert commit lineage check
    if (Boolean(gNode.revertsId) !== Boolean(cNode.revertsId)) return false;
    if (gNode.revertsId && cNode.revertsId) {
      const gRevBase = goal.commits[gNode.revertsId]?.originId ?? gNode.revertsId;
      const cRevBase = current.commits[cNode.revertsId]?.originId ?? cNode.revertsId;
      if (gRevBase !== cRevBase) return false;
    }

    // Pre-existing / copied commit lineage fingerprint check
    const gFingerprint = getLineageFingerprint(gNode, initialCommitIds);
    const cFingerprint = getLineageFingerprint(cNode, initialCommitIds);
    if (gFingerprint !== null && gFingerprint !== cFingerprint) {
      return false;
    }

    // Bind gId <-> cId
    const nextG2C = new Map(goalToCurr);
    const nextC2G = new Map(currToGoal);
    nextG2C.set(gId, cId);
    nextC2G.set(cId, gId);

    if (gNode.parents.length === 0) {
      return matchQueue(rest, nextG2C, nextC2G);
    }

    if (gNode.parents.length === 1) {
      return matchQueue([[gNode.parents[0], cNode.parents[0]], ...rest], nextG2C, nextC2G);
    }

    // 2-parent merge commit: try straight order first, then swapped if allowed
    const straightOk = matchQueue(
      [
        [gNode.parents[0], cNode.parents[0]],
        [gNode.parents[1], cNode.parents[1]],
        ...rest,
      ],
      nextG2C,
      nextC2G
    );
    if (straightOk) return true;

    if (!strictOrder) {
      return matchQueue(
        [
          [gNode.parents[0], cNode.parents[1]],
          [gNode.parents[1], cNode.parents[0]],
          ...rest,
        ],
        nextG2C,
        nextC2G
      );
    }

    return false;
  }

  const ok = matchQueue(anchorPairs, new Map(), new Map());
  return ok
    ? { matched: true }
    : { matched: false, reason: t(locale, 'cmp.topologyMismatch') };
}

function getBranchTree(repo: RepoState, branchName: string): Record<string, string> | null {
  const branch = repo.branches[branchName];
  if (!branch) return null;
  const commit = repo.commits[branch.target];
  if (!commit) return null;
  return commit.tree ? { ...commit.tree } : createStarterFiles();
}

function checkTreeFiles(
  tree: Record<string, string>,
  expectedFiles: Record<string, ExpectedFileCheck>,
  scope: string,
  locale: Locale
): CompareResult {
  for (const [filePath, check] of Object.entries(expectedFiles)) {
    const content = tree[filePath];
    if (content === undefined) {
      return {
        matched: false,
        reason: t(locale, 'cmp.missingExpectedFile', { scope, file: filePath }),
      };
    }
    if (hasConflictMarkers(content)) {
      return {
        matched: false,
        reason: t(locale, 'cmp.conflictMarkersInFile', { scope, file: filePath }),
      };
    }
    for (const inc of check.includes ?? []) {
      if (!content.includes(inc)) {
        return {
          matched: false,
          reason: t(locale, 'cmp.missingFileContent', { scope, file: filePath }),
        };
      }
    }
    for (const exc of check.excludes ?? []) {
      if (content.includes(exc)) {
        return {
          matched: false,
          reason: t(locale, 'cmp.excludedFileContent', { scope, file: filePath }),
        };
      }
    }
  }
  return { matched: true };
}

function checkForbiddenFiles(
  tree: Record<string, string>,
  forbiddenFiles: string[],
  scope: string,
  locale: Locale
): CompareResult {
  for (const filePath of forbiddenFiles) {
    if (Object.prototype.hasOwnProperty.call(tree, filePath)) {
      return {
        matched: false,
        reason: t(locale, 'cmp.forbiddenFile', { scope, file: filePath }),
      };
    }
  }
  return { matched: true };
}

function isBranchLinearSince(
  repo: RepoState,
  branchName: string,
  initialCommitIds: Set<string>
): boolean {
  const startId = repo.branches[branchName]?.target;
  if (!startId) return false;
  const visited = new Set<string>();
  const stack = [startId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (visited.has(id) || initialCommitIds.has(id)) continue;
    visited.add(id);
    const node = repo.commits[id];
    if (!node) continue;
    if (node.parents.length > 1) return false;
    for (const pid of node.parents) {
      stack.push(pid);
    }
  }
  return true;
}

function compareReposRelaxed(
  current: RepoState,
  goal: RepoState,
  initialCommitIds: Set<string>,
  options: CompareOptions,
  isOriginRepo: boolean,
  locale: Locale
): CompareResult {
  const goalBranchNames =
    options.branchesToCompare && !isOriginRepo
      ? options.branchesToCompare
      : Object.keys(goal.branches);

  for (const name of goalBranchNames) {
    if (!current.branches[name]) {
      return { matched: false, reason: t(locale, 'cmp.missingBranch', { name }) };
    }
    if (options.topologyMode === 'linear-only' && !isBranchLinearSince(current, name, initialCommitIds)) {
      return { matched: false, reason: t(locale, 'cmp.nonLinearHistory', { branch: name }) };
    }
  }

  if (options.compareHead && !isOriginRepo) {
    if (goal.head.type !== current.head.type) {
      return { matched: false, reason: t(locale, 'cmp.headModeMismatch') };
    }
    if (goal.head.type === 'branch' && current.head.type === 'branch') {
      if (goal.head.ref !== current.head.ref) {
        return { matched: false, reason: t(locale, 'cmp.headBranchMismatch', { name: goal.head.ref }) };
      }
    }
  }

  return { matched: true };
}

/**
 * Compares the player's current WorldState against the level's goal WorldState.
 */
export function compareWorlds(
  current: WorldState,
  goal: WorldState,
  initial: WorldState,
  options: CompareOptions = {},
  executedSubcommands?: Set<string>,
  locale: Locale = 'zh',
  shell?: ShellState
): CompareResult {
  if (options.requiredExecutedSubcommands && executedSubcommands) {
    for (const sub of options.requiredExecutedSubcommands) {
      if (!executedSubcommands.has(sub)) {
        return { matched: false, reason: t(locale, 'cmp.requireSubcmd', { cmd: sub }) };
      }
    }
  }

  if (options.requireNoConflicts && shell?.pendingOp) {
    return {
      matched: false,
      reason: locale === 'zh' ? '仍有未解决的合并冲突' : 'Unresolved merge conflicts remain',
    };
  }

  if (options.requireCleanWorkingTree && shell) {
    const wt = getWorkingTreeSummary(shell);
    if (wt.hasStaged || wt.unstagedModified.length > 0 || wt.unstagedDeleted.length > 0) {
      return {
        matched: false,
        reason: locale === 'zh' ? '工作区还有未提交的改动' : 'Working tree still has uncommitted changes',
      };
    }
  }

  if (options.requireEmptyStash && shell && shell.stashes.length > 0) {
    return {
      matched: false,
      reason: t(locale, 'cmp.stashNotEmpty'),
    };
  }

  if (options.expectedHeadFiles || options.forbiddenHeadFiles) {
    const headTree = getHeadTree(current);
    if (options.expectedHeadFiles) {
      const res = checkTreeFiles(headTree, options.expectedHeadFiles, 'HEAD', locale);
      if (!res.matched) return res;
    }
    if (options.forbiddenHeadFiles) {
      const res = checkForbiddenFiles(headTree, options.forbiddenHeadFiles, 'HEAD', locale);
      if (!res.matched) return res;
    }
  }

  if (options.expectedBranchFiles) {
    for (const [branchName, checks] of Object.entries(options.expectedBranchFiles)) {
      const tree = getBranchTree(current.local, branchName);
      if (!tree) {
        return { matched: false, reason: t(locale, 'cmp.missingBranch', { name: branchName }) };
      }
      const res = checkTreeFiles(tree, checks, branchName, locale);
      if (!res.matched) return res;
    }
  }

  if (options.expectedOriginFiles || options.forbiddenOriginFiles) {
    if (!current.origin) {
      return { matched: false, reason: t(locale, 'cmp.missingOrigin') };
    }
    if (options.expectedOriginFiles) {
      for (const [branchName, checks] of Object.entries(options.expectedOriginFiles)) {
        const tree = getBranchTree(current.origin, branchName);
        if (!tree) {
          return {
            matched: false,
            reason: t(locale, 'cmp.missingRemoteBranch', { name: `origin/${branchName}` }),
          };
        }
        const res = checkTreeFiles(tree, checks, `origin/${branchName}`, locale);
        if (!res.matched) return res;
      }
    }
    if (options.forbiddenOriginFiles) {
      for (const [branchName, files] of Object.entries(options.forbiddenOriginFiles)) {
        const tree = getBranchTree(current.origin, branchName);
        if (!tree) {
          return {
            matched: false,
            reason: t(locale, 'cmp.missingRemoteBranch', { name: `origin/${branchName}` }),
          };
        }
        const res = checkForbiddenFiles(tree, files, `origin/${branchName}`, locale);
        if (!res.matched) return res;
      }
    }
  }

  const topologyMode = options.topologyMode ?? 'exact';
  const initialLocalIds = new Set(Object.keys(initial.local.commits));
  const localRes =
    topologyMode === 'exact'
      ? compareRepos(current.local, goal.local, initialLocalIds, options, false, locale)
      : compareReposRelaxed(current.local, goal.local, initialLocalIds, options, false, locale);
  if (!localRes.matched) return localRes;

  if (options.compareRemote && goal.origin) {
    if (!current.origin) {
      return { matched: false, reason: t(locale, 'cmp.missingOrigin') };
    }
    const initialOriginIds = new Set(Object.keys(initial.origin?.commits ?? initial.local.commits));
    const originRes =
      topologyMode === 'exact'
        ? compareRepos(current.origin, goal.origin, initialOriginIds, options, true, locale)
        : compareReposRelaxed(current.origin, goal.origin, initialOriginIds, options, true, locale);
    if (!originRes.matched) return originRes;
  }

  return { matched: true };
}

/**
 * Evaluates live per-criterion status items for UI checklists (GoalPiP / Goal modal).
 */
export function evaluateCompareChecks(
  current: WorldState,
  goal: WorldState,
  initial: WorldState,
  options: CompareOptions = {},
  executedSubcommands?: Set<string>,
  locale: Locale = 'zh',
  shell?: ShellState
): CompareCheckItem[] {
  const items: CompareCheckItem[] = [];
  const isZh = locale === 'zh';

  if (options.requireNoConflicts) {
    items.push({
      id: 'no-conflicts',
      label: isZh ? '无未解决的合并冲突' : 'No unresolved merge conflicts',
      passed: !shell?.pendingOp,
    });
  }

  if (options.requireCleanWorkingTree && shell) {
    const wt = getWorkingTreeSummary(shell);
    const clean =
      !wt.hasStaged && wt.unstagedModified.length === 0 && wt.unstagedDeleted.length === 0;
    items.push({
      id: 'clean-wt',
      label: isZh ? '工作区与暂存区干净' : 'Working tree & index clean',
      passed: clean,
    });
  }

  if (options.requireEmptyStash && shell) {
    items.push({
      id: 'empty-stash',
      label: isZh ? 'git stash 暂存栈已恢复清空' : 'Stash stack popped & empty',
      passed: shell.stashes.length === 0,
    });
  }

  if (options.expectedHeadFiles) {
    const headTree = getHeadTree(current);
    for (const [filePath, check] of Object.entries(options.expectedHeadFiles)) {
      const res = checkTreeFiles(headTree, { [filePath]: check }, 'HEAD', locale);
      items.push({
        id: `head-file-${filePath}`,
        label: isZh ? `HEAD 包含正确内容：${filePath}` : `HEAD file verified: ${filePath}`,
        passed: res.matched,
      });
    }
  }

  if (options.forbiddenHeadFiles && options.forbiddenHeadFiles.length > 0) {
    const headTree = getHeadTree(current);
    const res = checkForbiddenFiles(headTree, options.forbiddenHeadFiles, 'HEAD', locale);
    items.push({
      id: 'forbidden-head',
      label: isZh
        ? `HEAD 不含敏感/临时文件 (${options.forbiddenHeadFiles.join(', ')})`
        : `HEAD excludes ${options.forbiddenHeadFiles.join(', ')}`,
      passed: res.matched,
    });
  }

  if (options.expectedOriginFiles) {
    for (const [branchName, checks] of Object.entries(options.expectedOriginFiles)) {
      const tree = current.origin ? getBranchTree(current.origin, branchName) : null;
      for (const [filePath, check] of Object.entries(checks)) {
        const passed = tree
          ? checkTreeFiles(tree, { [filePath]: check }, `origin/${branchName}`, locale).matched
          : false;
        items.push({
          id: `origin-file-${branchName}-${filePath}`,
          label: isZh
            ? `origin/${branchName} 包含正确代码：${filePath}`
            : `origin/${branchName} verified: ${filePath}`,
          passed,
        });
      }
    }
  }

  if (options.forbiddenOriginFiles) {
    for (const [branchName, files] of Object.entries(options.forbiddenOriginFiles)) {
      const tree = current.origin ? getBranchTree(current.origin, branchName) : null;
      const passed = tree
        ? checkForbiddenFiles(tree, files, `origin/${branchName}`, locale).matched
        : false;
      items.push({
        id: `forbidden-origin-${branchName}`,
        label: isZh
          ? `origin/${branchName} 不含 ${files.join(', ')}`
          : `origin/${branchName} excludes ${files.join(', ')}`,
        passed,
      });
    }
  }

  if (options.requiredExecutedSubcommands && options.requiredExecutedSubcommands.length > 0) {
    for (const sub of options.requiredExecutedSubcommands) {
      items.push({
        id: `subcmd-${sub}`,
        label: isZh ? `执行命令：git ${sub}` : `Run command: git ${sub}`,
        passed: Boolean(executedSubcommands?.has(sub)),
      });
    }
  }

  const topologyMode = options.topologyMode ?? 'exact';
  const initialLocalIds = new Set(Object.keys(initial.local.commits));
  const localOk =
    topologyMode === 'exact'
      ? compareRepos(current.local, goal.local, initialLocalIds, options, false, locale).matched
      : compareReposRelaxed(current.local, goal.local, initialLocalIds, options, false, locale).matched;
  items.push({
    id: 'local-topology',
    label:
      topologyMode === 'linear-only'
        ? isZh
          ? '本地分支对齐且历史线性'
          : 'Local branches aligned & linear'
        : isZh
          ? '本地分支与提交树拓扑达成'
          : 'Local branch & commit topology matched',
    passed: localOk,
  });

  if (options.compareRemote && goal.origin) {
    const initialOriginIds = new Set(Object.keys(initial.origin?.commits ?? initial.local.commits));
    const originOk = Boolean(
      current.origin &&
        (topologyMode === 'exact'
          ? compareRepos(current.origin, goal.origin, initialOriginIds, options, true, locale).matched
          : compareReposRelaxed(current.origin, goal.origin, initialOriginIds, options, true, locale).matched)
    );
    items.push({
      id: 'origin-topology',
      label: isZh ? '远程仓库 origin 同步完成' : 'Remote origin synced & verified',
      passed: originOk,
    });
  }

  return items;
}
