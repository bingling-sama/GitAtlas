import { create } from 'zustand';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'gitatlas-color-scheme';

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readStoredPreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'light' || raw === 'dark') return raw;
  } catch {
    // Ignore storage access errors in restricted browsing modes
  }
  return 'system';
}

function resolveTheme(pref: ThemePreference): ResolvedTheme {
  return pref === 'system' ? getSystemTheme() : pref;
}

function applyThemeToDocument(pref: ThemePreference, resolved: ResolvedTheme) {
  if (typeof document === 'undefined') return;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = pref === 'system' ? 'light dark' : pref;
  }
  document.documentElement.classList.toggle('dark', resolved === 'dark');
}

interface ThemeStoreState {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  setPreference: (pref: ThemePreference) => void;
  toggleTheme: () => void;
  syncFromExternal: () => void;
}

const initialPref = readStoredPreference();
const initialResolved = resolveTheme(initialPref);
applyThemeToDocument(initialPref, initialResolved);

export const useThemeStore = create<ThemeStoreState>((set, get) => ({
  preference: initialPref,
  resolved: initialResolved,

  setPreference: (pref) => {
    try {
      if (pref === 'system') {
        window.localStorage.removeItem(STORAGE_KEY);
      } else {
        window.localStorage.setItem(STORAGE_KEY, pref);
      }
    } catch {
      // Still apply theme in-memory even if persistence is blocked
    }
    const resolved = resolveTheme(pref);
    applyThemeToDocument(pref, resolved);
    set({ preference: pref, resolved });
  },

  toggleTheme: () => {
    const currentResolved = get().resolved;
    const target: ResolvedTheme = currentResolved === 'dark' ? 'light' : 'dark';
    const system = getSystemTheme();
    // Returning to the current OS scheme removes the override so future OS switches keep working
    const nextPref: ThemePreference = target === system ? 'system' : target;
    get().setPreference(nextPref);
  },

  syncFromExternal: () => {
    const pref = readStoredPreference();
    const resolved = resolveTheme(pref);
    applyThemeToDocument(pref, resolved);
    set({ preference: pref, resolved });
  },
}));

if (typeof window !== 'undefined') {
  if (typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = () => {
      const { preference } = useThemeStore.getState();
      if (preference === 'system') {
        const resolved = getSystemTheme();
        applyThemeToDocument('system', resolved);
        useThemeStore.setState({ resolved });
      }
    };
    mq.addEventListener?.('change', onSystemChange);
  }

  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY || e.key === null) {
      useThemeStore.getState().syncFromExternal();
    }
  });
}
