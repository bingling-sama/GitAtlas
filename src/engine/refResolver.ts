import { t, type Locale } from '@/i18n';
import type { RepoState } from './types';

export interface RefResolution {
  ok: true;
  commitId: string;
  /** True if the ref resolved directly to a local branch without relative modifiers */
  directBranchName?: string;
}

export interface RefResolutionError {
  ok: false;
  error: string;
}

export type ResolveRefResult = RefResolution | RefResolutionError;

/** Returns the commit ID that HEAD currently points to */
export function getHeadCommitId(repo: RepoState): string {
  if (repo.head.type === 'detached') {
    return repo.head.commitId;
  }
  const branch = repo.branches[repo.head.ref];
  if (!branch) {
    throw new Error(`HEAD points to missing branch "${repo.head.ref}"`);
  }
  return branch.target;
}

/**
 * Resolves a Git revision expression such as:
 * - "HEAD", "main", "bugFix", "o/main", "origin/main", "v1", "C2", "C2'"
 * - Chained relative modifiers: "HEAD^", "main^^", "HEAD~3", "C4^2~1", "main~2^2"
 */
export function resolveRef(
  repo: RepoState,
  rawExpr: string,
  locale: Locale = 'zh'
): ResolveRefResult {
  const expr = rawExpr.trim();
  if (!expr) {
    return { ok: false, error: t(locale, 'ref.empty') };
  }

  // Extract base ref name before the first ^ or ~
  const match = expr.match(/^([^~^]+)(.*)$/);
  if (!match) {
    return { ok: false, error: t(locale, 'ref.parseFail', { expr }) };
  }

  const baseName = match[1];
  const modifiersStr = match[2] ?? '';

  let currentCommitId: string | undefined;
  let directBranchName: string | undefined;

  if (baseName === 'HEAD' || baseName === '@') {
    currentCommitId = getHeadCommitId(repo);
  } else if (repo.branches[baseName]) {
    currentCommitId = repo.branches[baseName].target;
    if (!modifiersStr) {
      directBranchName = baseName;
    }
  } else if (repo.remoteBranches[baseName]) {
    currentCommitId = repo.remoteBranches[baseName].target;
  } else if (baseName.startsWith('origin/')) {
    const normalized = `o/${baseName.slice('origin/'.length)}`;
    if (repo.remoteBranches[normalized]) {
      currentCommitId = repo.remoteBranches[normalized].target;
    }
  } else if (repo.tags[baseName]) {
    currentCommitId = repo.tags[baseName].target;
  } else if (repo.commits[baseName]) {
    currentCommitId = baseName;
  } else {
    const upper = baseName.toUpperCase();
    if (repo.commits[upper]) {
      currentCommitId = upper;
    }
  }

  if (!currentCommitId) {
    return { ok: false, error: t(locale, 'ref.invalidObj', { name: baseName }) };
  }

  let resolvedId: string = currentCommitId;

  if (!modifiersStr) {
    return { ok: true, commitId: resolvedId, directBranchName };
  }

  // Parse modifier tokens: ^, ^N, ~, ~N
  const modRegex = /([~^])(\d*)/g;
  let consumed = 0;
  let m: RegExpExecArray | null;

  while ((m = modRegex.exec(modifiersStr)) !== null) {
    if (m.index !== consumed) {
      return { ok: false, error: t(locale, 'ref.syntaxErr', { expr }) };
    }
    consumed += m[0].length;

    const op = m[1];
    const numStr = m[2];
    const num = numStr === '' ? 1 : Number.parseInt(numStr, 10);

    if (op === '^') {
      if (num === 0) {
        continue;
      }
      const commit = repo.commits[resolvedId];
      if (!commit || num < 1 || num > commit.parents.length) {
        return {
          ok: false,
          error: t(locale, 'ref.noNthParent', {
            id: resolvedId,
            num,
            count: commit?.parents.length ?? 0,
          }),
        };
      }
      resolvedId = commit.parents[num - 1];
    } else if (op === '~') {
      for (let i = 0; i < num; i++) {
        const commit = repo.commits[resolvedId];
        if (!commit || commit.parents.length === 0) {
          return {
            ok: false,
            error: t(locale, 'ref.reachedRoot', { id: resolvedId, expr }),
          };
        }
        resolvedId = commit.parents[0];
      }
    }
  }

  if (consumed !== modifiersStr.length) {
    return { ok: false, error: t(locale, 'ref.syntaxErr', { expr }) };
  }

  return { ok: true, commitId: resolvedId };
}

/** Checks whether ancestorId is an ancestor of descendantId (inclusive) */
export function isAncestor(repo: RepoState, ancestorId: string, descendantId: string): boolean {
  if (ancestorId === descendantId) return true;
  const visited = new Set<string>();
  const queue: string[] = [descendantId];

  while (queue.length > 0) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);

    const node = repo.commits[id];
    if (!node) continue;
    for (const pid of node.parents) {
      if (pid === ancestorId) return true;
      if (!visited.has(pid)) queue.push(pid);
    }
  }

  return false;
}

/** Computes shortest distance from startId to all its ancestors */
export function getAncestorDistances(repo: RepoState, startId: string): Map<string, number> {
  const dist = new Map<string, number>();
  const queue: Array<[string, number]> = [[startId, 0]];

  while (queue.length > 0) {
    const [id, d] = queue.shift()!;
    if (dist.has(id)) continue;
    dist.set(id, d);

    const node = repo.commits[id];
    if (!node) continue;
    for (const pid of node.parents) {
      if (!dist.has(pid)) {
        queue.push([pid, d + 1]);
      }
    }
  }

  return dist;
}

/** Finds the lowest common ancestor (merge-base) of commitA and commitB */
export function findMergeBase(repo: RepoState, commitA: string, commitB: string): string | null {
  const distA = getAncestorDistances(repo, commitA);
  const distB = getAncestorDistances(repo, commitB);

  let bestId: string | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const [id, dA] of distA.entries()) {
    const dB = distB.get(id);
    if (dB !== undefined) {
      const score = dA + dB;
      if (score < bestScore) {
        bestScore = score;
        bestId = id;
      }
    }
  }

  return bestId;
}

/**
 * Returns commits reachable from headId but NOT reachable from ontoId,
 * ordered topologically from oldest (closest to merge base) to newest (headId).
 */
export function getCommitsToReplay(repo: RepoState, ontoId: string, headId: string): string[] {
  const ontoAncestors = getAncestorDistances(repo, ontoId);
  const result: string[] = [];
  const visited = new Set<string>();

  function dfs(id: string) {
    if (visited.has(id) || ontoAncestors.has(id)) return;
    visited.add(id);
    const node = repo.commits[id];
    if (!node) return;
    // Follow primary parent first for linear pedagogical ordering
    if (node.parents.length > 0) {
      dfs(node.parents[0]);
    }
    result.push(id);
  }

  dfs(headId);
  return result;
}

/** Returns the set of commit IDs reachable from any branch, remoteBranch, tag, or HEAD */
export function getReachableCommitIds(repo: RepoState): Set<string> {
  const reachable = new Set<string>();
  const queue: string[] = [];

  queue.push(getHeadCommitId(repo));
  for (const b of Object.values(repo.branches)) queue.push(b.target);
  for (const rb of Object.values(repo.remoteBranches)) queue.push(rb.target);
  for (const t of Object.values(repo.tags)) queue.push(t.target);

  while (queue.length > 0) {
    const id = queue.shift()!;
    if (reachable.has(id)) continue;
    reachable.add(id);
    const node = repo.commits[id];
    if (!node) continue;
    for (const pid of node.parents) {
      if (!reachable.has(pid)) queue.push(pid);
    }
  }

  return reachable;
}

/** Generates a unique copied commit ID using GitAtlas / LGB prime notation: C2 -> C2' -> C2'' */
export function nextCopiedCommitId(repo: RepoState, sourceId: string): string {
  let candidate = `${sourceId}'`;
  while (repo.commits[candidate]) {
    candidate = `${candidate}'`;
  }
  return candidate;
}
