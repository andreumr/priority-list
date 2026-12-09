import { render, screen } from '@testing-library/react';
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
});
