import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('Workspace & Progress browser persistence', () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    vi.resetModules();
    const storage = createMemoryStorage();
    (globalThis as unknown as { window: unknown }).window = {
      localStorage: storage,
    };
  });

  afterEach(() => {
    (globalThis as unknown as { window: unknown }).window = originalWindow;
  });

  it('persists and restores active level, mid-level DAG state, stepCount, undoStack, and history', async () => {
    const mod1 = await import('../useWorkspaceStore');
    const store1 = mod1.useWorkspaceStore.getState();

    store1.startLevel('intro-2', { openIntro: false });
    store1.runCommand('git branch bugFix');

    expect(window.localStorage.getItem('git-atlas:workspace-v1')).toBeTruthy();

    // Simulate full browser reload by re-evaluating store module with same localStorage
    vi.resetModules();
    const mod2 = await import('../useWorkspaceStore');
    const restored = mod2.useWorkspaceStore.getState();

    expect(restored.mode).toBe('level');
    expect(restored.activeLevelId).toBe('intro-2');
    expect(restored.world.local.branches.bugFix).toBeDefined();
    expect(restored.stepCount).toBe(1);
    expect(restored.undoStack.length).toBe(1);
    expect(restored.commandHistory).toContain('git branch bugFix');
  });

  it('persists and restores sandbox mode across reloads', async () => {
    const mod1 = await import('../useWorkspaceStore');
    const store1 = mod1.useWorkspaceStore.getState();

    store1.enterSandbox();
    store1.runCommand('git commit');

    vi.resetModules();
    const mod2 = await import('../useWorkspaceStore');
    const restored = mod2.useWorkspaceStore.getState();

    expect(restored.mode).toBe('sandbox');
    expect(restored.activeLevelId).toBeNull();
    expect(restored.world.local.commits.C2).toBeDefined();
    expect(restored.stepCount).toBe(1);
  });

  it('falls back to the first uncompleted level when only progress records exist', async () => {
    window.localStorage.setItem(
      'git-atlas:progress-v1',
      JSON.stringify({
        'intro-1': { completed: true, bestSteps: 2, isOptimal: true },
      })
    );
    window.localStorage.setItem('git-atlas:workspace-v1', '{invalid-json');

    const mod = await import('../useWorkspaceStore');
    const restored = mod.useWorkspaceStore.getState();
    const uiMod = await import('../useUIStore');

    expect(restored.mode).toBe('level');
    expect(restored.activeLevelId).toBe('intro-2');
    expect(uiMod.useUIStore.getState().introModalOpen).toBe(false);
  });
});
