import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SyncStatusBadge } from './SyncStatusBadge';
import type { SyncStatus } from '../lib/sync';

describe('SyncStatusBadge', () => {
  it.each<[SyncStatus, RegExp]>([
    ['signed-out', /local only/i],
    ['syncing', /syncing/i],
    ['up-to-date', /^synced$/i],
    ['offline-pending', /offline.*pending/i],
    ['error', /sync error/i],
  ])('shows %s', (status, text) => {
    render(<SyncStatusBadge status={status} />);
    const badge = screen.getByRole('status');
    expect(badge).toHaveTextContent(text);
    expect(badge).toHaveAttribute('data-status', status);
  });

  it.each<SyncStatus>(['syncing', 'up-to-date', 'offline-pending', 'error'])(
    'is a button that syncs now when signed in (%s)',
    async (status) => {
      const user = userEvent.setup();
      const onSync = vi.fn();
      render(<SyncStatusBadge status={status} onSync={onSync} />);
      const button = screen.getByRole('button');
      expect(screen.getByRole('status')).toHaveAttribute('title', expect.stringMatching(/click to sync now/i));
      await user.click(button);
      expect(onSync).toHaveBeenCalledTimes(1);
    },
  );

  it('works from the keyboard', async () => {
    const user = userEvent.setup();
    const onSync = vi.fn();
    render(<SyncStatusBadge status="up-to-date" onSync={onSync} />);
    await user.tab();
    expect(screen.getByRole('button')).toHaveFocus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(onSync).toHaveBeenCalledTimes(2);
  });

  it('stays a plain label when signed out, even with a handler', () => {
    render(<SyncStatusBadge status="signed-out" onSync={vi.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(/local only/i);
  });
});
