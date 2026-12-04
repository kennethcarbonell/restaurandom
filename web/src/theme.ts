export type Theme = 'system' | 'light' | 'dark';

const KEY = 'rr.theme';
const COLORS = { light: '#e4572e', dark: '#171311' };

export function getTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

/** Apply a theme to the page (and remember it). index.html applies the saved one before first paint. */
export function setTheme(theme: Theme) {
  try {
    if (theme === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    // storage blocked: still apply for this visit
  }
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
  // Status bar color on phones.
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    const forMedia = m.media.includes('dark') ? 'dark' : 'light';
    m.content = COLORS[theme === 'system' ? forMedia : theme];
  });
}
