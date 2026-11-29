import { describe, expect, it } from 'vitest';
import {
  applyInteractiveRebase,
  createInitialWorld,
  executeCommand,
} from '../gitEngine';
import { getAutocomplete } from '../parser';
import { getHeadCommitId, getReachableCommitIds, resolveRef } from '../refResolver';
import type { WorldState } from '../types';

function runSequence(world: WorldState, cmds: string[]): WorldState {
  let curr = world;
  for (const cmd of cmds) {
    const res = executeCommand(curr, cmd);
    expect(res.ok, `Command "${cmd}" failed: ${res.output.map((o) => o.text).join(' | ')}`).toBe(true);
    curr = res.world;
  }
  return curr;
}

describe('Git Engine — Core Local Operations', () => {
  it('creates commits and advances active branch', () => {
    const w0 = createInitialWorld();
    const w1 = runSequence(w0, ['git commit', 'git commit -m "add feature"']);
    expect(w1.local.branches.main.target).toBe('C3');
    expect(w1.local.commits.C3.parents).toEqual(['C2']);
    expect(w1.local.commits.C3.message).toBe('add feature');
    expect(getHeadCommitId(w1.local)).toBe('C3');
  });

  it('supports branch, checkout, switch, and branch -f/-d', () => {
    const w0 = createInitialWorld();
    const w1 = runSequence(w0, [
      'git branch bugFix',
      'git checkout bugFix',
      'git commit',
      'git switch -c feat',
      'git commit',
      'git branch -f main HEAD~1',
      'git switch main',
      'git branch -d bugFix',
    ]);

    expect(w1.local.branches.main.target).toBe('C2');
    expect(w1.local.branches.feat.target).toBe('C3');
    expect(w1.local.branches.bugFix).toBeUndefined();
    expect(w1.local.head).toEqual({ type: 'branch', ref: 'main' });
  });

  it('supports fast-forward and 3-way merges', () => {
    const w0 = createInitialWorld();
    const w1 = runSequence(w0, [
      'git checkout -b bugFix',
      'git commit',
      'git checkout main',
      'git commit',
      'git merge bugFix',
    ]);

    expect(w1.local.branches.main.target).toBe('C4');
    expect(w1.local.commits.C4.parents).toEqual(['C3', 'C2']);

    // Fast-forward bugFix onto main
    const w2 = runSequence(w1, ['git checkout bugFix', 'git merge main']);
    expect(w2.local.branches.bugFix.target).toBe('C4');
  });

  it('resolves complex chained relative refs including ^2 for merge parents', () => {
    const w0 = createInitialWorld();
    const w1 = runSequence(w0, [
      'git checkout -b side',
      'git commit',
      'git commit',
      'git checkout main',
      'git commit',
      'git merge side',
    ]);
    // C5 parents = [C4, C3], C3 -> C2 -> C1 -> C0
    expect(resolveRef(w1.local, 'HEAD^')).toEqual({ ok: true, commitId: 'C4' });
    expect(resolveRef(w1.local, 'HEAD^2')).toEqual({ ok: true, commitId: 'C3' });
    expect(resolveRef(w1.local, 'HEAD^2~2')).toEqual({ ok: true, commitId: 'C1' });
    expect(resolveRef(w1.local, 'main~2')).toEqual({ ok: true, commitId: 'C1' });
  });

  it('supports rebase with prime notation and originId lineage', () => {
    const w0 = createInitialWorld();
    const w1 = runSequence(w0, [
      'git checkout -b bugFix',
      'git commit',
      'git commit',
      'git checkout main',
      'git commit',
      'git checkout bugFix',
      'git rebase main',
    ]);

    expect(w1.local.branches.bugFix.target).toBe("C3'");
    expect(w1.local.commits["C2'"].parents).toEqual(['C4']);
    expect(w1.local.commits["C2'"].originId).toBe('C2');
    expect(w1.local.commits["C3'"].parents).toEqual(["C2'"]);
    expect(w1.local.commits["C3'"].originId).toBe('C3');

    // Original C2 and C3 remain in commit store as unreachable orphans
    const reachable = getReachableCommitIds(w1.local);
    expect(reachable.has('C2')).toBe(false);
    expect(reachable.has('C3')).toBe(false);
    expect(reachable.has("C3'")).toBe(true);
  });

  it('supports interactive rebase workflow via request + applyInteractiveRebase', () => {
    const w0 = createInitialWorld();
    const w1 = runSequence(w0, ['git commit', 'git commit', 'git commit']);
    // C0 -> C1 -> C2 -> C3 -> C4
    const reqRes = executeCommand(w1, 'git rebase -i HEAD~3');
    expect(reqRes.ok).toBe(true);
    expect(reqRes.interactiveRebase?.ontoCommitId).toBe('C1');
    expect(reqRes.interactiveRebase?.entries.map((e) => e.commitId)).toEqual(['C2', 'C3', 'C4']);

    // Drop C2 and reorder C4 before C3
    const applied = applyInteractiveRebase(
      w1,
      reqRes.interactiveRebase!.ontoCommitId,
      ['C4', 'C3'],
      reqRes.interactiveRebase!.sourceBranch
    );
    expect(applied.ok).toBe(true);
    expect(applied.world.local.branches.main.target).toBe("C3'");
    expect(applied.world.local.commits["C4'"].parents).toEqual(['C1']);
    expect(applied.world.local.commits["C3'"].parents).toEqual(["C4'"]);
  });

  it('supports cherry-pick, reset, revert, amend, tag, and describe', () => {
    const w0 = createInitialWorld();
    const w1 = runSequence(w0, [
      'git tag v1',
      'git checkout -b feat',
      'git commit',
      'git commit',
      'git checkout main',
      'git cherry-pick C3',
      'git revert C3\'',
    ]);

    expect(w1.local.branches.main.target).toBe("C3''");
    expect(w1.local.commits["C3''"].revertsId).toBe("C3'");

    const descRes = executeCommand(w1, 'git describe main');
    expect(descRes.ok).toBe(true);
    expect(descRes.output[0].text).toBe("v1-2-gC3''");

    const resetRes = executeCommand(w1, 'git reset HEAD~1');
    expect(resetRes.ok).toBe(true);
    expect(resetRes.world.local.branches.main.target).toBe("C3'");

    const amendRes = executeCommand(resetRes.world, 'git commit --amend -m "amended"');
    expect(amendRes.ok).toBe(true);
    expect(amendRes.world.local.branches.main.target).toBe("C3'''");
    expect(amendRes.world.local.commits["C3'''"].message).toBe('amended');
  });

  it('provides accurate inline ghost and Tab autocomplete suggestions', () => {
    const w0 = runSequence(createInitialWorld(), ['git branch bugFix', 'git branch build-ci']);

    const sub = getAutocomplete('git che', w0);
    expect(sub.candidates).toContain('checkout');
    expect(sub.ghostSuffix).toBe('ckout');

    const ref = getAutocomplete('git merge bu', w0);
    expect(ref.candidates).toEqual(['bugFix', 'build-ci']);
    expect(ref.ghostSuffix).toBe('gFix');
  });

  it('supports pick, reword, squash, fixup, and drop in interactive rebase', () => {
    const w0 = runSequence(createInitialWorld(), [
      'git switch -c feat',
      'git commit -m "feat: base"',
      'git commit -m "wip: tweak"',
      'git commit -m "wip: typo"',
      'git commit -m "debug: remove me"',
    ]);

    const res = applyInteractiveRebase(
      w0,
      'C1',
      [
        { commitId: 'C2', action: 'reword', message: 'feat: polished feature' },
        { commitId: 'C3', action: 'squash' },
        { commitId: 'C4', action: 'fixup' },
        { commitId: 'C5', action: 'drop' },
      ],
      'feat',
      'en'
    );

    expect(res.ok).toBe(true);
    const headId = res.world.local.branches.feat.target;
    expect(headId).toBe("C2'");
    const headCommit = res.world.local.commits[headId];
    expect(headCommit.parents).toEqual(['C1']);
    expect(headCommit.message).toBe('feat: polished feature + wip: tweak');
    expect(res.output[1].text).toContain('2 squashed');
  });
});
