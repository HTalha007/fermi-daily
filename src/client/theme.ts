export type ThemeMode = 'ink' | 'paper';

const STORAGE_KEY = 'fd-theme';

function readStoredTheme(): ThemeMode | null {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'ink' || stored === 'paper') return stored;
    return null;
  } catch {
    return null;
  }
}

export function applyTheme(mode: ThemeMode): void {
  const attr = mode === 'paper' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', attr);
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Ignore restricted iframe storage
  }
}

export function initTheme(): ThemeMode {
  const stored = readStoredTheme();
  if (stored) {
    applyTheme(stored);
    return stored;
  }
  const prefersLight =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: light)').matches;
  const initial: ThemeMode = prefersLight ? 'paper' : 'ink';
  document.documentElement.setAttribute(
    'data-theme',
    initial === 'paper' ? 'light' : 'dark'
  );
  return initial;
}
