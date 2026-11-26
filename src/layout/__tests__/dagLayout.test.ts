import { describe, expect, it } from 'vitest';
import { createInitialWorld, executeCommand } from '@/engine/gitEngine';
import { computeDagLayout } from '../dagLayout';

describe('DAG Layout Engine', () => {
  it('assigns unique coordinates without overlaps across branches, merges, and orphans', () => {
    let world = createInitialWorld();
    const cmds = [
      'git checkout -b featA',
      'git commit',
      'git commit',
      'git checkout main',
      'git checkout -b featB',
      'git commit',
      'git checkout main',
      'git commit',
      'git merge featA',
      'git checkout featB',
      'git rebase main',
    ];
    for (const cmd of cmds) {
      const res = executeCommand(world, cmd);
      expect(res.ok).toBe(true);
      world = res.world;
    }

    const layout = computeDagLayout(world.local);
    expect(layout.nodes.length).toBe(Object.keys(world.local.commits).length);

    // Every node should occupy a distinct (x, y) cell
    const coords = new Set(layout.nodes.map((n) => `${n.x}:${n.y}`));
    expect(coords.size).toBe(layout.nodes.length);

    // At least one orphan commit (from featB rebase) is flagged properly
    const orphans = layout.nodes.filter((n) => n.isOrphan);
    expect(orphans.length).toBeGreaterThan(0);

    // Merge edge exists and is flagged as isMergeEdge
    expect(layout.edges.some((e) => e.isMergeEdge)).toBe(true);
  });

  it('places ref badges on opposite outward sides for parallel same-rank commits (prevents badge overlap)', () => {
    let world = createInitialWorld();
    for (const cmd of ['git checkout -b bugFix', 'git commit', 'git checkout main', 'git commit']) {
      world = executeCommand(world, cmd).world;
    }

    const layout = computeDagLayout(world.local);
    const c3 = layout.nodes.find((n) => n.id === 'C3')!;
    const c2 = layout.nodes.find((n) => n.id === 'C2')!;

    // C3 (lane 0) has C2 to its right at the same rank, so C3 places main/HEAD on the LEFT
    expect(c3.rank).toBe(c2.rank);
    expect(c3.refSide).toBe('left');
    // C2 (lane 1) has C3 to its left, so C2 places bugFix on the RIGHT
    expect(c2.refSide).toBe('right');
  });

  it('places ref badges on top when a branch tip is sandwiched between left and right neighbors', () => {
    let world = createInitialWorld();
    for (const cmd of [
      'git checkout -b b1',
      'git commit',
      'git checkout main',
      'git checkout -b b2',
      'git commit',
      'git checkout main',
      'git commit',
    ]) {
      world = executeCommand(world, cmd).world;
    }

    const layout = computeDagLayout(world.local);
    const mainTip = layout.nodes.find((n) => n.id === 'C4')!;
    // C4 is at lane 0 with b1 at lane +1 and b2 at lane -1 on the exact same rank
    expect(mainTip.refSide).toBe('top');
  });
});
