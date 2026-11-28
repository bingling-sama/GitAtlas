import { describe, expect, it } from 'vitest';
import { createInitialWorld } from '../gitEngine';
import { getAutocomplete } from '../parser';
import { executeShellLine, type ShellExecutionContext } from '../shellEngine';
import { createInitialShellState } from '../vfs';

const BASE_CTX: ShellExecutionContext = {
  locale: 'zh',
  commandHistory: ['git status', 'ls -la'],
  mode: 'level',
  activeLevelId: 'intro-1',
  levelTitle: 'Git Commit 基础',
  stepCount: 0,
  completedLevels: 2,
  totalLevels: 38,
  optimalLevels: 1,
};

describe('Shell Engine & Virtual Filesystem', () => {
  it('supports Unix directory navigation, file CRUD, redirection, and live .git inspection', () => {
    let world = createInitialWorld();
    let shell = createInitialShellState('C1');

    // Inspect live .git/HEAD reflecting WorldState
    let res = executeShellLine(world, shell, 'cat .git/HEAD', BASE_CTX);
    expect(res.ok).toBe(true);
    expect(res.output[0].text).toBe('ref: refs/heads/main');

    // Switch branch and verify .git/HEAD updates dynamically
    res = executeShellLine(res.world, res.shell, 'git switch -c feat && cat .git/HEAD', BASE_CTX);
    expect(res.ok).toBe(true);
    expect(res.gitMutationCount).toBe(1);
    expect(res.output[res.output.length - 1].text).toBe('ref: refs/heads/feat');

    // Create directory, cd into it, redirect echo into file, read back
    world = res.world;
    shell = res.shell;
    res = executeShellLine(world, shell, 'mkdir notes && cd notes && echo "hello git" > todo.txt && pwd', BASE_CTX);
    expect(res.ok).toBe(true);
    expect(res.shell.cwd).toBe('/notes');
    expect(res.shell.files['notes/todo.txt']).toBe('hello git');
    expect(res.output[res.output.length - 1].text).toContain('/notes');

    // Append redirection + cat
    res = executeShellLine(res.world, res.shell, 'echo "line 2" >> todo.txt && cat todo.txt', BASE_CTX);
    expect(res.ok).toBe(true);
    expect(res.shell.files['notes/todo.txt']).toBe('hello git\nline 2');
    expect(res.output.map((l) => l.text)).toContain('line 2');

    // rm -rf / safety easter egg: authentic stderr + distinct GitAtlas note
    const safeRes = executeShellLine(res.world, res.shell, 'rm -rf /', BASE_CTX);
    expect(safeRes.ok).toBe(false);
    expect(safeRes.output[0].text).toContain("dangerous to operate recursively on '/'");
    expect(safeRes.output.some((l) => l.kind === 'note' && l.text.includes('rm -rf /'))).toBe(true);
  });

  it('supports full working-tree Git workflow (status, diff, add, stash, commit, reflog)', () => {
    let world = createInitialWorld();
    let shell = createInitialShellState('C1');

    // Edit file -> git status shows modified -> git diff shows +/-
    let res = executeShellLine(world, shell, 'echo "// updated" >> src/app.ts && git status', BASE_CTX);
    expect(res.ok).toBe(true);
    expect(res.output.some((l) => l.text.includes('src/app.ts'))).toBe(true);

    res = executeShellLine(res.world, res.shell, 'git diff src/app.ts', BASE_CTX);
    expect(res.ok).toBe(true);
    expect(res.output.some((l) => l.text === '+// updated')).toBe(true);

    // Stage & stash & pop
    res = executeShellLine(res.world, res.shell, 'git add src/app.ts && git stash', BASE_CTX);
    expect(res.ok).toBe(true);
    expect(res.shell.stashes).toHaveLength(1);
    expect(res.shell.files['src/app.ts']).not.toContain('// updated');

    res = executeShellLine(res.world, res.shell, 'git stash pop && git commit -m "update app"', BASE_CTX);
    expect(res.ok).toBe(true);
    expect(res.gitMutationCount).toBe(1);
    expect(res.shell.stashes).toHaveLength(0);
    expect(res.shell.committedFiles['src/app.ts']).toContain('// updated');

    // Reflog records the commit
    res = executeShellLine(res.world, res.shell, 'git reflog', BASE_CTX);
    expect(res.ok).toBe(true);
    expect(res.output[0].text).toContain('C2');
  });

  it('supports piping, env variables, aliases, git show/rev-parse/branch -m/merge --no-ff', () => {
    let world = createInitialWorld();
    let shell = createInitialShellState('C1');

    // Pipe git log into grep
    let res = executeShellLine(world, shell, 'git log --oneline | grep C1', BASE_CTX);
    expect(res.ok).toBe(true);
    expect(res.output).toHaveLength(1);
    expect(res.output[0].text).toContain('C1');

    // Env var expansion ($BRANCH, $HEAD)
    res = executeShellLine(res.world, res.shell, 'echo $BRANCH@$HEAD', BASE_CTX);
    expect(res.ok).toBe(true);
    expect(res.output[0].text).toBe('main@C1');

    // git rev-parse & git show & git branch -m
    res = executeShellLine(res.world, res.shell, 'git rev-parse HEAD~1', BASE_CTX);
    expect(res.ok).toBe(true);
    expect(res.output[0].text).toBe('C0');

    res = executeShellLine(res.world, res.shell, 'git branch -m main trunk && git show HEAD', BASE_CTX);
    expect(res.ok).toBe(true);
    expect(res.world.local.branches.trunk).toBeDefined();
    expect(res.world.local.branches.main).toBeUndefined();
    expect(res.output.some((l) => l.text.includes('HEAD -> trunk'))).toBe(true);

    // git merge --no-ff creates a 2-parent merge commit even when fast-forward is possible
    res = executeShellLine(
      res.world,
      res.shell,
      'git switch -c feat && git commit && git switch trunk && git merge --no-ff feat',
      BASE_CTX
    );
    expect(res.ok).toBe(true);
    const trunkTip = res.world.local.branches.trunk.target;
    expect(res.world.local.commits[trunkTip].parents).toHaveLength(2);
  });

  it('supports playful terminal commands, inline editor, matrix/sl actions, and path autocomplete', () => {
    const world = createInitialWorld();
    const shell = createInitialShellState('C1');

    const neo = executeShellLine(world, shell, 'neofetch', BASE_CTX);
    expect(neo.ok).toBe(true);
    expect(neo.output.some((l) => l.text.includes('GitAtlas'))).toBe(true);

    const cowPipe = executeShellLine(world, shell, 'fortune | cowsay', BASE_CTX);
    expect(cowPipe.ok).toBe(true);
    expect(cowPipe.output.some((l) => l.text.includes('^__^'))).toBe(true);

    const fig = executeShellLine(world, shell, 'figlet GIT', BASE_CTX);
    expect(fig.ok).toBe(true);
    expect(fig.output).toHaveLength(5);

    const nano = executeShellLine(world, shell, 'nano README.md', BASE_CTX);
    expect(nano.systemAction?.type).toBe('OPEN_EDITOR');

    const matrix = executeShellLine(world, shell, 'matrix', BASE_CTX);
    expect(matrix.systemAction?.type).toBe('RUN_MATRIX');

    const sl = executeShellLine(world, shell, 'sl', BASE_CTX);
    expect(sl.systemAction?.type).toBe('RUN_SL');

    const calc = executeShellLine(world, shell, 'calc (10 + 5) * 2', BASE_CTX);
    expect(calc.ok).toBe(true);
    expect(calc.output[0].text).toBe('30');

    // Path autocomplete completes files inside src/
    const ac = getAutocomplete('cat src/a', world, shell);
    expect(ac.candidates).toContain('src/app.ts');
    expect(ac.ghostSuffix).toBe('pp.ts');

    // Level navigation commands (next / prev)
    const nextRes = executeShellLine(world, shell, 'next', BASE_CTX);
    expect(nextRes.ok).toBe(true);
    expect(nextRes.systemAction?.type).toBe('NEXT_LEVEL');

    const prevRes = executeShellLine(world, shell, 'prev', BASE_CTX);
    expect(prevRes.ok).toBe(true);
    expect(prevRes.systemAction?.type).toBe('PREV_LEVEL');

    expect(getAutocomplete('nex', world, shell).ghostSuffix).toBe('t');
    expect(getAutocomplete('pre', world, shell).ghostSuffix).toBe('v');
  });

  it('aligns CLI outputs with real git/unix formats and isolates GitAtlas notes from pipes', () => {
    const world = createInitialWorld();
    const shell = createInitialShellState('C1');

    // git log default multi-line format
    const logRes = executeShellLine(world, shell, 'git log -n 1', BASE_CTX);
    expect(logRes.ok).toBe(true);
    expect(logRes.output[0].text).toBe('commit C1 (HEAD -> main)');
    expect(logRes.output[1].text).toMatch(/^Author: /);
    expect(logRes.output[2].text).toMatch(/^Date:\s+/);

    // git branch bare listing vs -v
    const brBare = executeShellLine(world, shell, 'git branch', BASE_CTX);
    expect(brBare.output.map((l) => l.text)).toEqual(['* main']);
    const brVerbose = executeShellLine(world, shell, 'git branch -v', BASE_CTX);
    expect(brVerbose.output[0].text).toContain('C1');

    // Silent commands emit note kind and never leak into pipes or redirection
    const createBr = executeShellLine(world, shell, 'git branch feat', BASE_CTX);
    expect(createBr.ok).toBe(true);
    expect(createBr.output.every((l) => l.kind === 'note')).toBe(true);

    const diffPipe = executeShellLine(world, shell, 'git diff | wc -l', BASE_CTX);
    expect(diffPipe.ok).toBe(true);
    expect(diffPipe.output[0].text.trim()).toBe('0');

    // ls -l includes total header and timestamp
    const lsLong = executeShellLine(world, shell, 'ls -l', BASE_CTX);
    expect(lsLong.ok).toBe(true);
    expect(lsLong.output[0].text).toMatch(/^total \d+$/);

    // grep returns exit failure (ok=false) when nothing matches
    const grepMiss = executeShellLine(world, shell, 'echo "hello" | grep notfound', BASE_CTX);
    expect(grepMiss.ok).toBe(false);
    expect(grepMiss.output).toHaveLength(0);

    // curl returns pure JSON by default and headers with -i
    const curlBody = executeShellLine(world, shell, 'curl https://gitatlas.dev/api/status', BASE_CTX);
    expect(curlBody.output[0].text).toBe('{');
    const curlWithHeaders = executeShellLine(world, shell, 'curl -i https://gitatlas.dev/api/status', BASE_CTX);
    expect(curlWithHeaders.output[0].text).toBe('HTTP/2 200');
  });
});
