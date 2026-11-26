import { getHeadCommitId, getReachableCommitIds } from '@/engine/refResolver';
import type { CommitNode, RepoState } from '@/engine/types';

export type RefSide = 'left' | 'right' | 'top';
export type TagSide = 'left' | 'right' | 'bottom';

export interface LayoutNode {
  id: string;
  commit: CommitNode;
  x: number;
  y: number;
  rank: number;
  lane: number;
  isOrphan: boolean;
  isHead: boolean;
  /** Collision-free placement side for branch / remote / HEAD badges */
  refSide: RefSide;
  /** Collision-free placement side for tag badges */
  tagSide: TagSide;
  branches: Array<{ name: string; isHead: boolean; isMain: boolean; upstream?: string }>;
  remoteBranches: Array<{ name: string }>;
  tags: Array<{ name: string }>;
}

export interface LayoutEdge {
  id: string;
  fromId: string;
  toId: string;
  path: string;
  isMergeEdge: boolean;
  isOrphan: boolean;
}

export interface DagLayoutResult {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  bounds: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    width: number;
    height: number;
  };
}

const LANE_SPACING = 132;
const RANK_SPACING = 96;

/**
 * Computes deterministic, collision-free bottom-up DAG coordinates for a Git RepoState.
 * - Root commit C0 sits at rank 0 (bottom, y = 0). Newer commits grow upward (negative y).
 * - Main branch lineage stays anchored on lane 0 whenever possible.
 * - Sibling branches expand symmetrically (+1, -1, +2, -2...).
 * - Branch/HEAD/Tag badge sides are chosen dynamically to never collide with adjacent commits.
 */
export function computeDagLayout(repo: RepoState): DagLayoutResult {
  const commits = Object.values(repo.commits);
  if (commits.length === 0) {
    return {
      nodes: [],
      edges: [],
      bounds: { minX: -200, maxX: 200, minY: -200, maxY: 200, width: 400, height: 400 },
    };
  }

  const reachable = getReachableCommitIds(repo);
  const headCommitId = getHeadCommitId(repo);

  // 1. Compute topological rank (longest path distance from root C0)
  const rankMap = new Map<string, number>();
  function getRank(id: string, visiting = new Set<string>()): number {
    if (rankMap.has(id)) return rankMap.get(id)!;
    if (visiting.has(id)) return 0;
    visiting.add(id);

    const node = repo.commits[id];
    if (!node || node.parents.length === 0) {
      rankMap.set(id, 0);
      return 0;
    }

    let maxParentRank = 0;
    for (const pid of node.parents) {
      if (repo.commits[pid]) {
        maxParentRank = Math.max(maxParentRank, getRank(pid, visiting));
      }
    }
    const r = maxParentRank + 1;
    rankMap.set(id, r);
    return r;
  }

  for (const c of commits) {
    getRank(c.id);
  }

  // 2. Identify primary main-branch lineage to keep lane 0 straight and iconic
  const mainLineage = new Set<string>();
  const mainBranch = repo.branches.main ?? repo.branches.master ?? Object.values(repo.branches)[0];
  if (mainBranch) {
    let curr: string | undefined = mainBranch.target;
    const guard = new Set<string>();
    while (curr && !guard.has(curr)) {
      guard.add(curr);
      mainLineage.add(curr);
      const node: CommitNode | undefined = repo.commits[curr];
      curr = node?.parents[0];
    }
  }

  // 3. Assign lanes in topological + creation order, avoiding occupied (rank, lane) cells
  const sorted = [...commits].sort((a, b) => {
    const rDiff = (rankMap.get(a.id) ?? 0) - (rankMap.get(b.id) ?? 0);
    if (rDiff !== 0) return rDiff;
    const aMain = mainLineage.has(a.id) ? 0 : 1;
    const bMain = mainLineage.has(b.id) ? 0 : 1;
    if (aMain !== bMain) return aMain - bMain;
    return a.createdAtSeq - b.createdAtSeq;
  });

  const laneMap = new Map<string, number>();
  const occupied = new Set<string>();
  const childCountByParent = new Map<string, number>();

  function cellKey(rank: number, lane: number): string {
    return `${rank}:${lane}`;
  }

  function findNearestFreeLane(rank: number, preferred: number): number {
    if (!occupied.has(cellKey(rank, preferred))) return preferred;
    for (let delta = 1; delta <= 20; delta++) {
      const right = preferred + delta;
      if (!occupied.has(cellKey(rank, right))) return right;
      const left = preferred - delta;
      if (!occupied.has(cellKey(rank, left))) return left;
    }
    return preferred;
  }

  for (const c of sorted) {
    const rank = rankMap.get(c.id) ?? 0;
    let preferredLane = 0;

    if (mainLineage.has(c.id)) {
      preferredLane = 0;
    } else if (c.parents.length > 0 && laneMap.has(c.parents[0])) {
      const parentId = c.parents[0];
      const parentLane = laneMap.get(parentId)!;
      const seenChildren = childCountByParent.get(parentId) ?? 0;
      childCountByParent.set(parentId, seenChildren + 1);

      if (seenChildren === 0 && !mainLineage.has(parentId)) {
        preferredLane = parentLane;
      } else {
        const step = Math.ceil((seenChildren + (mainLineage.has(parentId) ? 1 : 0)) / 2);
        const sign = seenChildren % 2 === 0 ? 1 : -1;
        preferredLane = parentLane + sign * step;
      }
    }

    const assignedLane = findNearestFreeLane(rank, preferredLane);
    laneMap.set(c.id, assignedLane);
    occupied.add(cellKey(rank, assignedLane));
  }

  // 4. Group refs (branches, remoteBranches, tags) per commit
  const branchesByCommit = new Map<string, LayoutNode['branches']>();
  for (const b of Object.values(repo.branches)) {
    const list = branchesByCommit.get(b.target) ?? [];
    list.push({
      name: b.name,
      isHead: repo.head.type === 'branch' && repo.head.ref === b.name,
      isMain: b.name === 'main' || b.name === 'master',
      upstream: b.upstream,
    });
    branchesByCommit.set(b.target, list);
  }
  for (const list of branchesByCommit.values()) {
    list.sort((a, b) => {
      if (a.isHead !== b.isHead) return a.isHead ? -1 : 1;
      if (a.isMain !== b.isMain) return a.isMain ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }

  const remoteByCommit = new Map<string, LayoutNode['remoteBranches']>();
  for (const rb of Object.values(repo.remoteBranches)) {
    const list = remoteByCommit.get(rb.target) ?? [];
    list.push({ name: rb.name });
    remoteByCommit.set(rb.target, list);
  }

  const tagsByCommit = new Map<string, LayoutNode['tags']>();
  for (const t of Object.values(repo.tags)) {
    const list = tagsByCommit.get(t.target) ?? [];
    list.push({ name: t.name });
    tagsByCommit.set(t.target, list);
  }

  // Track which lanes exist at each rank for collision-aware badge side selection
  const lanesByRank = new Map<number, number[]>();
  for (const c of sorted) {
    const r = rankMap.get(c.id) ?? 0;
    const l = laneMap.get(c.id) ?? 0;
    const arr = lanesByRank.get(r) ?? [];
    arr.push(l);
    lanesByRank.set(r, arr);
  }

  function hasNeighborOnSide(rank: number, lane: number, side: 'left' | 'right', extraDownRows: number): boolean {
    for (let r = rank; r >= rank - extraDownRows; r--) {
      const lanes = lanesByRank.get(r);
      if (!lanes) continue;
      for (const otherLane of lanes) {
        if (r === rank && otherLane === lane) continue;
        if (side === 'right' && otherLane > lane) return true;
        if (side === 'left' && otherLane < lane) return true;
      }
    }
    return false;
  }

  function chooseRefSide(rank: number, lane: number, refCount: number): RefSide {
    // Only check the row below if multiple stacked badges extend downward into rank - 1
    const extraDownRows = refCount > 2 ? 1 : 0;
    const blockedRight = hasNeighborOnSide(rank, lane, 'right', extraDownRows);
    const blockedLeft = hasNeighborOnSide(rank, lane, 'left', extraDownRows);
    const blockedAbove = occupied.has(cellKey(rank + 1, lane));

    if (!blockedRight && !blockedLeft) {
      return lane < 0 ? 'left' : 'right';
    }
    if (!blockedRight) return 'right';
    if (!blockedLeft) return 'left';

    // Sandwiched on both left and right: place cleanly above if no child commit directly above
    if (!blockedAbove) return 'top';
    return lane < 0 ? 'left' : 'right';
  }

  function chooseTagSide(rank: number, lane: number, refSide: RefSide, hasRefs: boolean): TagSide {
    const blockedRight = hasNeighborOnSide(rank, lane, 'right', 0);
    const blockedLeft = hasNeighborOnSide(rank, lane, 'left', 0);

    if (hasRefs) {
      if (refSide === 'right' && !blockedLeft) return 'left';
      if (refSide === 'left' && !blockedRight) return 'right';
      if (refSide === 'top') {
        if (!blockedLeft) return 'left';
        if (!blockedRight) return 'right';
      }
    } else {
      if (!blockedLeft) return 'left';
      if (!blockedRight) return 'right';
    }
    return 'bottom';
  }

  // 5. Build positioned nodes (bottom-up: higher rank -> more negative y)
  const nodes: LayoutNode[] = sorted.map((c) => {
    const rank = rankMap.get(c.id) ?? 0;
    const lane = laneMap.get(c.id) ?? 0;
    const branches = branchesByCommit.get(c.id) ?? [];
    const remoteBranches = remoteByCommit.get(c.id) ?? [];
    const tags = tagsByCommit.get(c.id) ?? [];
    const isHead = c.id === headCommitId;
    const refCount =
      branches.length + remoteBranches.length + (isHead && repo.head.type === 'detached' ? 1 : 0);

    const refSide = chooseRefSide(rank, lane, refCount);
    const tagSide = chooseTagSide(rank, lane, refSide, refCount > 0);

    return {
      id: c.id,
      commit: c,
      x: lane * LANE_SPACING,
      y: -rank * RANK_SPACING,
      rank,
      lane,
      isOrphan: !reachable.has(c.id),
      isHead,
      refSide,
      tagSide,
      branches,
      remoteBranches,
      tags,
    };
  });

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  // 6. Build cubic Bezier edges
  const edges: LayoutEdge[] = [];
  for (const node of nodes) {
    node.commit.parents.forEach((parentId, parentIdx) => {
      const parent = nodeMap.get(parentId);
      if (!parent) return;

      const isMergeEdge = parentIdx > 0;
      const isOrphan = node.isOrphan;
      let path: string;

      if (Math.abs(parent.x - node.x) < 1) {
        path = `M ${parent.x} ${parent.y} L ${node.x} ${node.y}`;
      } else {
        const midY = (parent.y + node.y) / 2;
        path = `M ${parent.x} ${parent.y} C ${parent.x} ${midY}, ${node.x} ${midY}, ${node.x} ${node.y}`;
      }

      edges.push({
        id: `${parentId}->${node.id}`,
        fromId: parentId,
        toId: node.id,
        path,
        isMergeEdge,
        isOrphan,
      });
    });
  }

  // 7. Compute bounding box including accurate badge extents on left, right, and top
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const n of nodes) {
    const hasRefs =
      n.branches.length > 0 ||
      n.remoteBranches.length > 0 ||
      (n.isHead && repo.head.type === 'detached');
    const leftPad = (hasRefs && n.refSide === 'left') || (n.tags.length > 0 && n.tagSide === 'left') ? 210 : 75;
    const rightPad = (hasRefs && n.refSide === 'right') || (n.tags.length > 0 && n.tagSide === 'right') ? 210 : 75;
    const topPad = hasRefs && n.refSide === 'top' ? 115 : 68;
    const bottomPad = n.tags.length > 0 && n.tagSide === 'bottom' ? 95 : 68;

    minX = Math.min(minX, n.x - leftPad);
    maxX = Math.max(maxX, n.x + rightPad);
    minY = Math.min(minY, n.y - topPad);
    maxY = Math.max(maxY, n.y + bottomPad);
  }

  return {
    nodes,
    edges,
    bounds: {
      minX,
      maxX,
      minY,
      maxY,
      width: Math.max(360, maxX - minX),
      height: Math.max(300, maxY - minY),
    },
  };
}
