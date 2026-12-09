import type { SyncStatus } from '../lib/sync';
import './SyncStatusBadge.css';

const LABELS: Record<SyncStatus, { text: string; title: string }> = {
  'signed-out': { text: 'Local only', title: 'Signed out: entries are stored on this device only' },
  syncing: { text: 'Syncing…', title: 'Syncing with your account' },
  'up-to-date': { text: 'Synced', title: 'All changes are saved to your account' },
  'offline-pending': { text: 'Offline · pending', title: 'Offline: changes will sync when you are back online' },
  error: { text: 'Sync error', title: 'Sync failed. Your entries are safe on this device and it will retry' },
};

export function SyncStatusBadge({ status }: { status: SyncStatus }) {
  const label = LABELS[status];
  return (
    <span className="sync-status" role="status" data-status={status} title={label.title}>
      {label.text}
    </span>
  );
}
