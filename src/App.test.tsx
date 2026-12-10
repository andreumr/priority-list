import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from './App';
import type { AuthApi } from './lib/auth';
import { IndexedDbDayRepository } from './lib/repository';
import type { SyncRecord } from './lib/repository';
import type { SyncApi } from './lib/sync';

describe('App integration', () => {
  it('renders timeline, opens day editor on tap, saves entries, and restores them on reload', async () => {
    const user = userEvent.setup();
    const dbName = `app-int-${Math.random().toString(36).slice(2)}`;
    const repo1 = new IndexedDbDayRepository(dbName);

    const { unmount } = render(<App repository={repo1} todayIso="2026-12-04" />);

    expect(screen.getByRole('heading', { name: /priority calendar/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^today$/i })).toBeInTheDocument();

    const dec06 = screen.getByRole('button', { name: /sunday 6 december/i });
    await user.click(dec06);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.type(screen.getByLabelText('New due item'), '- APA Problemes 3{enter}');
    await user.type(screen.getByLabelText('New priority'), 'TFG{enter}');
    await user.click(screen.getByRole('button', { name: /done/i }));

    await waitFor(() => {
      expect(screen.getByText('- APA Problemes 3')).toBeInTheDocument();
      expect(screen.getByText('TFG')).toBeInTheDocument();
    });

    // Simulate reload with a fresh repository against the same IndexedDB
    unmount();
    const repo2 = new IndexedDbDayRepository(dbName);
    render(<App repository={repo2} todayIso="2026-12-04" />);

    await waitFor(() => {
      expect(screen.getByText('- APA Problemes 3')).toBeInTheDocument();
      expect(screen.getByText('TFG')).toBeInTheDocument();
    });
  });

  describe('Today tracking', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    const todayRowDate = () =>
      document.querySelector('.day-row[data-today="true"]')?.getAttribute('data-date');

    it('moves the Today highlight when the date changes while the app is open', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
      vi.setSystemTime(new Date(2026, 11, 4, 23, 59, 30));
      const repo = new IndexedDbDayRepository(`app-today-${Math.random().toString(36).slice(2)}`);
      render(<App repository={repo} />);
      expect(todayRowDate()).toBe('2026-12-04');

      await act(async () => {
        vi.advanceTimersByTime(60_000);
      });
      expect(todayRowDate()).toBe('2026-12-05');
    });

    it('refreshes Today when the tab becomes visible again on a later day', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 11, 4, 12, 0, 0));
      const repo = new IndexedDbDayRepository(`app-today-${Math.random().toString(36).slice(2)}`);
      render(<App repository={repo} />);
      expect(todayRowDate()).toBe('2026-12-04');

      vi.setSystemTime(new Date(2026, 11, 6, 9, 0, 0));
      await act(async () => {
        fireEvent(document, new Event('visibilitychange'));
      });
      expect(todayRowDate()).toBe('2026-12-06');
    });

    it('Today button scrolls to the new current date after the date changed', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 11, 4, 12, 0, 0));
      const repo = new IndexedDbDayRepository(`app-today-${Math.random().toString(36).slice(2)}`);
      render(<App repository={repo} />);
      const viewport = document.querySelector('.timeline-viewport') as HTMLElement;
      vi.setSystemTime(new Date(2026, 11, 10, 9, 0, 0));
      await act(async () => {
        fireEvent(document, new Event('visibilitychange'));
      });
      viewport.scrollTop = 0;
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /^today$/i }));
      });
      // Range starts 60 days before the original Today (2026-12-04); new Today is 6 days later.
      expect(viewport.scrollTop).toBe((60 + 6) * 68);
    });
  });

  it('makes no request to the account API when the visitor never signed in', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const repo = new IndexedDbDayRepository(`app-nofetch-${Math.random().toString(36).slice(2)}`);
    render(<App repository={repo} todayIso="2026-12-04" />);
    expect(await screen.findByRole('button', { name: /^sign in$/i })).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  describe('header', () => {
    const before = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

    it('shows the app mark before the title, which stays the page heading', () => {
      const repo = new IndexedDbDayRepository(`app-brand-${Math.random().toString(36).slice(2)}`);
      render(<App repository={repo} todayIso="2026-12-04" />);
      const mark = document.querySelector('.app-brand img.app-mark') as HTMLImageElement;
      expect(mark).toBeTruthy();
      expect(mark.getAttribute('src')).toBe('/favicon.svg');
      expect(mark.getAttribute('alt')).toBe('');
      expect(before(mark, screen.getByRole('heading', { name: /priority calendar/i }))).toBe(true);
    });

    it('orders the right-hand items as sync status, Today, Sign in, then Settings while signed out', async () => {
      const repo = new IndexedDbDayRepository(`app-order-out-${Math.random().toString(36).slice(2)}`);
      render(<App repository={repo} todayIso="2026-12-04" />);
      const signIn = await screen.findByRole('button', { name: /^sign in$/i });
      const settings = screen.getByRole('button', { name: 'Settings' });
      const today = screen.getByRole('button', { name: /^today$/i });
      const status = screen.getByRole('status');
      expect(before(status, today)).toBe(true);
      expect(before(today, signIn)).toBe(true);
      expect(before(signIn, settings)).toBe(true);
    });

    it('orders the right-hand items as sync status, Today, then Settings while signed in', async () => {
      const repo = new IndexedDbDayRepository(`app-order-in-${Math.random().toString(36).slice(2)}`);
      const auth: AuthApi = {
        restore: vi.fn().mockResolvedValue({ id: 'u1', email: 'anna@example.com' }),
        startEmail: vi.fn(),
        verifyEmail: vi.fn(),
        registerPasskey: vi.fn(),
        signIn: vi.fn(),
        addPasskey: vi.fn(),
        signOut: vi.fn(),
        deleteAccount: vi.fn(),
        security: vi.fn().mockResolvedValue({ passkeys: [], otherSessions: 0 }),
        removePasskey: vi.fn().mockResolvedValue(undefined),
        endOtherSessions: vi.fn().mockResolvedValue(undefined),
      };
      const syncApi: SyncApi = {
        push: vi.fn(async (records: SyncRecord[]) => ({ records })),
        pull: vi.fn(async () => ({ records: [], cursor: 0, hasMore: false })),
      };
      render(<App repository={repo} todayIso="2026-12-04" auth={auth} syncApi={syncApi} />);
      const settings = await screen.findByRole('button', { name: 'Settings' });
      const today = screen.getByRole('button', { name: /^today$/i });
      const status = screen.getByRole('status');
      expect(before(status, today)).toBe(true);
      expect(before(today, settings)).toBe(true);
    });
  });

  describe('theme', () => {
    afterEach(() => {
      localStorage.clear();
      document.documentElement.removeAttribute('data-theme');
    });

    it('applies the saved choice on load, even without an account', async () => {
      localStorage.setItem('pc_theme', 'dark');
      const repo = new IndexedDbDayRepository(`app-theme-load-${Math.random().toString(36).slice(2)}`);
      render(<App repository={repo} todayIso="2026-12-04" />);
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    });

    it('lets a signed-out person choose a theme in Settings, and remembers it', async () => {
      const user = userEvent.setup();
      const repo = new IndexedDbDayRepository(`app-theme-pick-${Math.random().toString(36).slice(2)}`);
      render(<App repository={repo} todayIso="2026-12-04" />);
      await user.click(await screen.findByRole('button', { name: 'Settings' }));
      await user.click(screen.getByRole('radio', { name: 'Dark' }));
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
      expect(localStorage.getItem('pc_theme')).toBe('dark');
      await user.click(screen.getByRole('radio', { name: 'System' }));
      expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
      expect(localStorage.getItem('pc_theme')).toBeNull();
    });
  });

  describe('sync', () => {
    const fakeAgentApi = () => ({
      list: vi.fn().mockResolvedValue({ tokens: [], max: 10 }),
      create: vi.fn(),
      revoke: vi.fn(),
    });

    const signedInAuth = (): AuthApi => ({
      restore: vi.fn().mockResolvedValue({ id: 'u1', email: 'anna@example.com' }),
      startEmail: vi.fn(),
      verifyEmail: vi.fn(),
      registerPasskey: vi.fn(),
      signIn: vi.fn(),
      addPasskey: vi.fn(),
      signOut: vi.fn().mockResolvedValue(undefined),
      deleteAccount: vi.fn().mockResolvedValue(undefined),
      security: vi.fn().mockResolvedValue({ passkeys: [], otherSessions: 0 }),
      removePasskey: vi.fn().mockResolvedValue(undefined),
      endOtherSessions: vi.fn().mockResolvedValue(undefined),
    });

    const makeSyncApi = (remote: SyncRecord[] = []) => {
      const pushed: SyncRecord[][] = [];
      const api: SyncApi = {
        push: vi.fn(async (records: SyncRecord[]) => {
          pushed.push(records);
          return { records };
        }),
        pull: vi.fn(async () => ({ records: remote, cursor: remote.length, hasMore: false })),
      };
      return { api, pushed };
    };

    it('shows Local only and makes no sync calls while signed out', async () => {
      const { api } = makeSyncApi();
      const repo = new IndexedDbDayRepository(`app-sync-out-${Math.random().toString(36).slice(2)}`);
      render(<App repository={repo} todayIso="2026-12-04" syncApi={api} />);
      expect(screen.getByRole('status')).toHaveTextContent(/local only/i);
      expect(api.pull).not.toHaveBeenCalled();
      expect(api.push).not.toHaveBeenCalled();
    });

    it('shows Synced after signing in and uploads an edit made in the UI', async () => {
      const user = userEvent.setup();
      const { api, pushed } = makeSyncApi();
      const repo = new IndexedDbDayRepository(`app-sync-in-${Math.random().toString(36).slice(2)}`);
      render(<App repository={repo} todayIso="2026-12-04" auth={signedInAuth()} syncApi={api} />);

      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/^synced$/i));

      await user.click(screen.getByRole('button', { name: /sunday 6 december/i }));
      await user.type(screen.getByLabelText('New due item'), 'Report{enter}');
      await user.click(screen.getByRole('button', { name: /done/i }));

      await waitFor(() => {
        const all = pushed.flat();
        expect(all.some((r) => r.date === '2026-12-06' && r.dueItems.includes('Report') && !r.deleted)).toBe(true);
      });
    });

    it("shows another device's entries pulled from the account", async () => {
      const { api } = makeSyncApi([
        { date: '2026-12-05', dueItems: ['From my phone'], priorities: ['Phone priority'], updatedAt: 5000, deleted: false },
      ]);
      const repo = new IndexedDbDayRepository(`app-sync-pull-${Math.random().toString(36).slice(2)}`);
      render(<App repository={repo} todayIso="2026-12-04" auth={signedInAuth()} syncApi={api} />);
      expect(await screen.findByText('From my phone')).toBeInTheDocument();
      expect(screen.getByText('Phone priority')).toBeInTheDocument();
    });

    it('deleting the account signs out, shows Local only and keeps the entries on screen and in storage', async () => {
      const user = userEvent.setup();
      const { api } = makeSyncApi([
        { date: '2026-12-05', dueItems: ['Keep me'], priorities: [], updatedAt: 5000, deleted: false },
      ]);
      const auth = signedInAuth();
      const dbName = `app-sync-del-${Math.random().toString(36).slice(2)}`;
      const repo = new IndexedDbDayRepository(dbName);
      render(<App repository={repo} todayIso="2026-12-04" auth={auth} syncApi={api} agentTokensApi={fakeAgentApi()} />);
      expect(await screen.findByText('Keep me')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Settings' }));
      await user.click(screen.getByRole('button', { name: /^delete account$/i }));
      await user.type(screen.getByLabelText(/type your email/i), 'anna@example.com');
      await user.click(screen.getByRole('button', { name: /delete my account/i }));

      expect(auth.deleteAccount).toHaveBeenCalledWith('anna@example.com');
      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/local only/i));
      expect(await screen.findByRole('button', { name: /^sign in$/i })).toBeInTheDocument();
      expect(screen.getByText('Keep me')).toBeInTheDocument();

      const stored = await new IndexedDbDayRepository(dbName).loadRange('2026-01-01', '2026-12-31');
      expect(stored['2026-12-05'].dueItems).toEqual(['Keep me']);
    });

    it('clicking the status badge syncs again and shows changes from another device', async () => {
      const user = userEvent.setup();
      const remote: SyncRecord[] = [];
      const api: SyncApi = {
        push: vi.fn(async (records: SyncRecord[]) => ({ records })),
        pull: vi.fn(async (since: number) => ({
          records: remote.filter((_, i) => i >= since),
          cursor: remote.length,
          hasMore: false,
        })),
      };
      const repo = new IndexedDbDayRepository(`app-sync-click-${Math.random().toString(36).slice(2)}`);
      render(<App repository={repo} todayIso="2026-12-04" auth={signedInAuth()} syncApi={api} />);
      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/^synced$/i));
      const pullsBefore = vi.mocked(api.pull).mock.calls.length;

      remote.push({ date: '2026-12-05', dueItems: ['Added elsewhere'], priorities: [], updatedAt: 7000, deleted: false });
      expect(screen.queryByText('Added elsewhere')).toBeNull();
      await user.click(screen.getByRole('button', { name: /^synced$/i }));

      expect(await screen.findByText('Added elsewhere')).toBeInTheDocument();
      expect(vi.mocked(api.pull).mock.calls.length).toBeGreaterThan(pullsBefore);
    });

    it('the badge is not a button while signed out', async () => {
      const repo = new IndexedDbDayRepository(`app-sync-outbtn-${Math.random().toString(36).slice(2)}`);
      render(<App repository={repo} todayIso="2026-12-04" syncApi={makeSyncApi().api} />);
      expect(screen.getByRole('status')).toHaveTextContent(/local only/i);
      expect(screen.queryByRole('button', { name: /local only/i })).toBeNull();
    });

    it('an offline launch stays signed in, shows the entries and keeps edits pending', async () => {
      const failing: SyncApi = {
        push: vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
        pull: vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
      };
      document.cookie = 'pc_signed_in=1; Path=/';
      localStorage.setItem('pc_last_user', JSON.stringify({ id: 'u1', email: 'anna@example.com' }));
      const offlineFetch = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
      const dbName = `app-offline-launch-${Math.random().toString(36).slice(2)}`;
      const seed = new IndexedDbDayRepository(dbName);
      await seed.saveDay({ date: '2026-12-05', dueItems: ['Written offline'], priorities: [] });
      try {
        render(<App repository={new IndexedDbDayRepository(dbName)} todayIso="2026-12-04" syncApi={failing} />);
        expect(await screen.findByRole('button', { name: 'Settings' })).toBeInTheDocument();
        expect(await screen.findByText('Written offline')).toBeInTheDocument();
        await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/offline.*pending/i));
        expect(screen.queryByRole('button', { name: /^sign in$/i })).toBeNull();
      } finally {
        offlineFetch.mockRestore();
        document.cookie = 'pc_signed_in=; Max-Age=0; Path=/';
        localStorage.clear();
      }
    });

    it('keeps the account email out of the header and shows it in the settings sheet', async () => {
      const user = userEvent.setup();
      const { api } = makeSyncApi();
      const repo = new IndexedDbDayRepository(`app-settings-${Math.random().toString(36).slice(2)}`);
      render(<App repository={repo} todayIso="2026-12-04" auth={signedInAuth()} syncApi={api} agentTokensApi={fakeAgentApi()} />);
      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/^synced$/i));

      const header = document.querySelector('header.app-header') as HTMLElement;
      expect(header).not.toHaveTextContent('anna@example.com');
      await user.click(screen.getByRole('button', { name: 'Settings' }));
      expect(screen.getByRole('dialog', { name: 'Settings' })).toHaveTextContent('anna@example.com');
    });

    it('shows Offline · pending when the network is unreachable with unsent edits', async () => {
      const failing: SyncApi = {
        push: vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
        pull: vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
      };
      const dbName = `app-sync-off-${Math.random().toString(36).slice(2)}`;
      const seed = new IndexedDbDayRepository(dbName);
      await seed.saveDay({ date: '2026-12-05', dueItems: ['unsent'], priorities: [] });
      render(<App repository={new IndexedDbDayRepository(dbName)} todayIso="2026-12-04" auth={signedInAuth()} syncApi={failing} />);
      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/offline.*pending/i));
    });
  });
});
