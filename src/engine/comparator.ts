import { t, type Locale } from '@/i18n';
import { hasConflictMarkers } from './diffEngine';
import { getHeadCommitId } from './refResolver';
import type { CommitNode, RepoState, WorldState } from './types';
import { getHeadTree, getWorkingTreeSummary, type ShellState } from './vfs';

export interface ExpectedFileCheck {
  /** All substrings that must be present in the file at HEAD */
  includes?: string[];
  /** Substrings that must NOT be present in the file at HEAD */
  excludes?: string[];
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
  /** Require specific HEAD tree files to satisfy content checks */
  expectedHeadFiles?: Record<string, ExpectedFileCheck>;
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

  if (options.expectedHeadFiles) {
    const headTree = getHeadTree(current);
    for (const [filePath, check] of Object.entries(options.expectedHeadFiles)) {
      const content = headTree[filePath];
      if (content === undefined) {
        return {
          matched: false,
          reason: locale === 'zh' ? `缺少文件 ${filePath}` : `Missing expected file ${filePath}`,
        };
      }
      if (hasConflictMarkers(content)) {
        return {
          matched: false,
          reason: locale === 'zh' ? `${filePath} 中仍包含冲突标记` : `Conflict markers remain in ${filePath}`,
        };
      }
      for (const inc of check.includes ?? []) {
        if (!content.includes(inc)) {
          return {
            matched: false,
            reason: locale === 'zh' ? `${filePath} 缺少期望内容` : `${filePath} is missing expected content`,
          };
        }
      }
      for (const exc of check.excludes ?? []) {
        if (content.includes(exc)) {
          return {
            matched: false,
            reason: locale === 'zh' ? `${filePath} 仍包含不应存在的内容` : `${filePath} still contains excluded content`,
          };
        }
      }
    }
  }

  const initialLocalIds = new Set(Object.keys(initial.local.commits));
  const localRes = compareRepos(current.local, goal.local, initialLocalIds, options, false, locale);
  if (!localRes.matched) return localRes;

  if (options.compareRemote && goal.origin) {
    if (!current.origin) {
      return { matched: false, reason: t(locale, 'cmp.missingOrigin') };
    }
    const initialOriginIds = new Set(Object.keys(initial.origin?.commits ?? initial.local.commits));
    const originRes = compareRepos(current.origin, goal.origin, initialOriginIds, options, true, locale);
    if (!originRes.matched) return originRes;
  }

  return { matched: true };
}
