import { render, screen, waitFor } from '@testing-library/react';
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
});
