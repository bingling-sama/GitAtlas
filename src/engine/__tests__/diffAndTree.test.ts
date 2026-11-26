import { describe, expect, it } from 'vitest';
import { diffLines, hasConflictMarkers, merge3WayText } from '../diffEngine';
import { createInitialWorld } from '../gitEngine';
import { executeShellLine, type ShellExecutionContext } from '../shellEngine';
import { createInitialShellState, getHeadTree } from '../vfs';

const CTX: ShellExecutionContext = {
  locale: 'zh',
  commandHistory: [],
  mode: 'sandbox',
  activeLevelId: null,
  stepCount: 0,
  completedLevels: 0,
  totalLevels: 43,
  optimalLevels: 0,
};

describe('Per-Commit Tree Snapshots, LCS Diff, 3-Way Merge, Blame & Bisect', () => {
  it('computes exact LCS line diffs and non-overlapping 3-way merges', () => {
    const ops = diffLines(['a', 'b', 'c'], ['a', 'x', 'b', 'c']);
    expect(ops.filter((o) => o.type === 'insert')).toEqual([{ type: 'insert', line: 'x' }]);
    expect(ops.filter((o) => o.type === 'delete')).toHaveLength(0);

    const base = 'line1\nline2\nline3\nline4';
    const ours = 'line1-ours\nline2\nline3\nline4';
    const theirs = 'line1\nline2\nline3\nline4-theirs';
    const merged = merge3WayText(base, ours, theirs, 'HEAD', 'feat');
    expect(merged.hasConflict).toBe(false);
    expect(merged.content).toBe('line1-ours\nline2\nline3\nline4-theirs');
  });

  it('switches real file contents on checkout/switch and differentiates reset --soft/--mixed/--hard', () => {
    let world = createInitialWorld();
    let shell = createInitialShellState('C1', getHeadTree(world));

    // Create feature branch with a new file and commit
    let res = executeShellLine(
      world,
      shell,
      'git switch -c feat && echo "feat code" > src/feat.ts && git add src/feat.ts && git commit -m "add feat"',
      CTX
    );
    expect(res.ok).toBe(true);
    expect(res.shell.files['src/feat.ts']).toBe('feat code');

    // Switching back to main removes src/feat.ts from working tree!
    res = executeShellLine(res.world, res.shell, 'git switch main', CTX);
    expect(res.ok).toBe(true);
    expect(res.shell.files['src/feat.ts']).toBeUndefined();

    // Switching back to feat restores src/feat.ts!
    res = executeShellLine(res.world, res.shell, 'git switch feat', CTX);
    expect(res.ok).toBe(true);
    expect(res.shell.files['src/feat.ts']).toBe('feat code');

    // reset --soft keeps staged changes
    const soft = executeShellLine(res.world, res.shell, 'git reset --soft HEAD~1', CTX);
    expect(soft.ok).toBe(true);
    expect(soft.shell.files['src/feat.ts']).toBe('feat code');
    expect(soft.shell.stagedFiles['src/feat.ts']).toBe('feat code');

    // reset --mixed unstages but keeps working file
    const mixed = executeShellLine(res.world, res.shell, 'git reset --mixed HEAD~1', CTX);
    expect(mixed.ok).toBe(true);
    expect(mixed.shell.files['src/feat.ts']).toBe('feat code');
    expect(Object.keys(mixed.shell.stagedFiles)).toHaveLength(0);

    // reset --hard wipes working file back to C1 tree
    const hard = executeShellLine(res.world, res.shell, 'git reset --hard HEAD~1', CTX);
    expect(hard.ok).toBe(true);
    expect(hard.shell.files['src/feat.ts']).toBeUndefined();
  });

  it('triggers real 3-way merge conflict, blocks add with markers, resolves cleanly, and supports --abort', () => {
    const world = createInitialWorld();
    const shell = createInitialShellState('C1', getHeadTree(world));

    // Diverge on the exact same line of src/version.ts
    let res = executeShellLine(
      world,
      shell,
      'git switch -c feat && echo "v=feat" > src/version.ts && git add src/version.ts && git commit -m "feat v" && git switch main && echo "v=main" > src/version.ts && git add src/version.ts && git commit -m "main v"',
      CTX
    );
    expect(res.ok).toBe(true);

    // Merge triggers conflict
    const conflicted = executeShellLine(res.world, res.shell, 'git merge feat', CTX);
    expect(conflicted.ok).toBe(false);
    expect(conflicted.shell.pendingOp?.kind).toBe('merge');
    expect(conflicted.shell.pendingOp?.conflictFiles).toContain('src/version.ts');
    expect(hasConflictMarkers(conflicted.shell.files['src/version.ts'])).toBe(true);

    // Trying to git add while conflict markers remain is rejected
    const blockedAdd = executeShellLine(
      conflicted.world,
      conflicted.shell,
      'git add src/version.ts',
      CTX
    );
    expect(blockedAdd.ok).toBe(false);

    // git merge --abort cleanly restores pre-merge state
    const aborted = executeShellLine(
      conflicted.world,
      conflicted.shell,
      'git merge --abort',
      CTX
    );
    expect(aborted.ok).toBe(true);
    expect(aborted.shell.pendingOp).toBeNull();
    expect(aborted.shell.files['src/version.ts']).toBe('v=main');

    // Resolve conflict -> add -> commit creates 2-parent merge commit with resolved tree
    const resolved = executeShellLine(
      conflicted.world,
      conflicted.shell,
      'echo "v=release" > src/version.ts && git add src/version.ts && git commit -m "resolved"',
      CTX
    );
    expect(resolved.ok).toBe(true);
    expect(resolved.shell.pendingOp).toBeNull();
    const tip = resolved.world.local.branches.main.target;
    expect(resolved.world.local.commits[tip].parents).toHaveLength(2);
    expect(resolved.world.local.commits[tip].tree?.['src/version.ts']).toBe('v=release');
  });

  it('supports git blame, git shortlog, and interactive git bisect', () => {
    const world = createInitialWorld();
    const shell = createInitialShellState('C1', getHeadTree(world));

    let res = executeShellLine(
      world,
      shell,
      'echo "// line by C2" >> src/app.ts && git add src/app.ts && git commit -m "c2" && echo "// bug by C3" >> src/app.ts && git add src/app.ts && git commit -m "c3" && git commit -m "c4"',
      CTX
    );
    expect(res.ok).toBe(true);

    // git blame attributes lines to their originating commits
    const blame = executeShellLine(res.world, res.shell, 'git blame src/app.ts', CTX);
    expect(blame.ok).toBe(true);
    expect(blame.output.some((l) => l.text.startsWith('C2') && l.text.includes('line by C2'))).toBe(true);
    expect(blame.output.some((l) => l.text.startsWith('C3') && l.text.includes('bug by C3'))).toBe(true);

    // git shortlog summarizes commits
    const shortlog = executeShellLine(res.world, res.shell, 'git shortlog', CTX);
    expect(shortlog.ok).toBe(true);
    expect(shortlog.output[0].text).toContain('Git Explorer');

    // git bisect checks out midpoint and resets cleanly
    res = executeShellLine(
      res.world,
      res.shell,
      'git bisect start && git bisect bad HEAD && git bisect good C1',
      CTX
    );
    expect(res.ok).toBe(true);
    expect(res.shell.bisect?.active).toBe(true);
    expect(res.world.local.head.type).toBe('detached');

    const reset = executeShellLine(res.world, res.shell, 'git bisect reset', CTX);
    expect(reset.ok).toBe(true);
    expect(reset.shell.bisect).toBeNull();
    expect(reset.world.local.head).toEqual({ type: 'branch', ref: 'main' });
  });
});
