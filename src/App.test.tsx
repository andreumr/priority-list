import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from './App';
import { IndexedDbDayRepository } from './lib/repository';

describe('App integration', () => {
  it('renders timeline, opens day editor on tap, saves entries, and restores them on reload', async () => {
    const user = userEvent.setup();
    const dbName = `app-int-${Math.random().toString(36).slice(2)}`;
    const repo1 = new IndexedDbDayRepository(dbName);

    const { unmount } = render(<App repository={repo1} todayIso="2026-12-04" />);

    expect(screen.getByRole('heading', { name: /priority calendar/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^today$/i })).toBeInTheDocument();

    const dec06 = screen.getByRole('button', { name: /sun\s+06\/12/i });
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
});
