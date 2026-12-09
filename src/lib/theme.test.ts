import { readFileSync } from 'node:fs';
import {
  THEME_COLORS,
  THEME_STORAGE_KEY,
  applyTheme,
  readThemePreference,
  resolveTheme,
  saveThemePreference,
  watchSystemTheme,
} from './theme';

function mockMatchMedia(initialDark: boolean) {
  let dark = initialDark;
  const listeners = new Set<() => void>();
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return query.includes('dark') ? dark : false;
    },
    media: query,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  }));
  return {
    set(next: boolean) {
      dark = next;
      listeners.forEach((fn) => fn());
    },
    listeners,
  };
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  document.head.innerHTML = '<meta name="theme-color" content="#fcfcfb">';
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('theme preference storage', () => {
  it('defaults to following the system when nothing is saved', () => {
    expect(readThemePreference()).toBe('system');
  });

  it('remembers Light and Dark and forgets the choice again for System', () => {
    saveThemePreference('dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(readThemePreference()).toBe('dark');
    saveThemePreference('light');
    expect(readThemePreference()).toBe('light');
    saveThemePreference('system');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    expect(readThemePreference()).toBe('system');
  });

  it('treats an unknown stored value as System', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'purple');
    expect(readThemePreference()).toBe('system');
  });

  it('falls back to System and does not throw when storage is blocked', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    vi.stubGlobal('localStorage', blocked);
    expect(readThemePreference()).toBe('system');
    expect(() => saveThemePreference('dark')).not.toThrow();
  });
});

describe('resolveTheme', () => {
  it('follows the device on System and ignores it for an explicit choice', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});

describe('applyTheme', () => {
  const metaColor = () => document.querySelector('meta[name="theme-color"]')?.getAttribute('content');

  it('forces Dark and matches the browser bar', () => {
    mockMatchMedia(false);
    applyTheme('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(metaColor()).toBe(THEME_COLORS.dark);
  });

  it('forces Light even on a dark device', () => {
    mockMatchMedia(true);
    applyTheme('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(metaColor()).toBe(THEME_COLORS.light);
  });

  it('leaves the choice to the device on System but still matches the browser bar', () => {
    mockMatchMedia(true);
    document.documentElement.setAttribute('data-theme', 'light');
    applyTheme('system');
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(metaColor()).toBe(THEME_COLORS.dark);
  });
});

describe('watchSystemTheme', () => {
  it('reports device changes until unsubscribed', () => {
    const media = mockMatchMedia(false);
    const onChange = vi.fn();
    const stop = watchSystemTheme(onChange);
    media.set(true);
    expect(onChange).toHaveBeenCalledTimes(1);
    stop();
    media.set(false);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(media.listeners.size).toBe(0);
  });

  it('does nothing where matchMedia does not exist', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(() => watchSystemTheme(() => {})()).not.toThrow();
  });
});

describe('inline pre-paint script in index.html', () => {
  const html = readFileSync('index.html', 'utf8');

  it('uses the same storage key and browser bar colours as the theme module', () => {
    expect(html).toContain(`getItem('${THEME_STORAGE_KEY}')`);
    expect(html).toContain(`'${THEME_COLORS.dark}' : '${THEME_COLORS.light}'`);
    expect(html).toContain(`<meta name="theme-color" content="${THEME_COLORS.light}" />`);
  });

  it('runs before the app script', () => {
    expect(html.indexOf('pc_theme')).toBeLessThan(html.indexOf('src="/src/main.tsx"'));
  });
});
