import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { App } from './App';
import { IndexedDbDayRepository } from './lib/repository';
import type { AuthApi } from './lib/auth';

// axe probes a canvas for icon fonts; jsdom has none.
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;

// jsdom cannot compute colours or layout, so contrast and target size are checked by the browser audit.
async function violations(container: Element = document.body) {
  const result = await axe.run(container, {
    rules: { 'color-contrast': { enabled: false }, 'target-size': { enabled: false } },
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
  });
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

function makeAuth(email: string | null): AuthApi {
  return {
    restore: vi.fn(async () => (email ? { id: 'u1', email } : null)),
    signIn: vi.fn(),
    startEmail: vi.fn(),
    verifyEmail: vi.fn(),
    registerPasskey: vi.fn(),
    addPasskey: vi.fn(),
    signOut: vi.fn(),
    deleteAccount: vi.fn(),
    security: vi.fn().mockResolvedValue({
      passkeys: [
        { id: 'p1', label: 'Chrome on Android', createdAt: 0, lastUsedAt: 0 },
        { id: 'p2', label: null, createdAt: 0, lastUsedAt: null },
      ],
      otherSessions: 1,
    }),
    removePasskey: vi.fn().mockResolvedValue(undefined),
    endOtherSessions: vi.fn().mockResolvedValue(undefined),
  } as unknown as AuthApi;
}

function newRepo() {
  return new IndexedDbDayRepository(`a11y-${Math.random().toString(36).slice(2)}`);
}

describe('accessibility', () => {
  it('timeline has no axe violations and exactly one banner and one main landmark', async () => {
    render(<App repository={newRepo()} todayIso="2026-12-04" auth={makeAuth(null)} />);
    expect(screen.getAllByRole('banner')).toHaveLength(1);
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(await violations()).toEqual([]);
  });

  it('day editor has no violations and adds no second banner', async () => {
    const user = userEvent.setup();
    render(<App repository={newRepo()} todayIso="2026-12-04" auth={makeAuth(null)} />);
    await user.click(screen.getByRole('button', { name: /sunday 6 december/i }));
    expect(screen.getAllByRole('banner', { hidden: true })).toHaveLength(1);
    expect(await violations()).toEqual([]);
  });

  it('settings and sign-in dialogs have no violations', async () => {
    const user = userEvent.setup();
    render(<App repository={newRepo()} todayIso="2026-12-04" auth={makeAuth(null)} />);
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    expect(await violations()).toEqual([]);
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    await user.click(await screen.findByRole('button', { name: /^sign in$/i }));
    expect(await violations()).toEqual([]);
  });

  it('signed-in settings with passkeys and devices has no violations', async () => {
    const user = userEvent.setup();
    render(<App repository={newRepo()} todayIso="2026-12-04" auth={makeAuth('anna@example.com')} />);
    await user.click(await screen.findByRole('button', { name: 'Settings' }));
    expect(await screen.findByText('Chrome on Android')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /sign out other devices/i }));
    expect(await violations()).toEqual([]);
  });

  it('delete-account view has no violations', async () => {
    const user = userEvent.setup();
    render(<App repository={newRepo()} todayIso="2026-12-04" auth={makeAuth('anna@example.com')} />);
    await user.click(await screen.findByRole('button', { name: 'Settings' }));
    await user.click(await screen.findByRole('button', { name: /^delete account$/i }));
    expect(await violations()).toEqual([]);
  });

  it('closes dialogs on Escape and returns focus to the control that opened them', async () => {
    const user = userEvent.setup();
    render(<App repository={newRepo()} todayIso="2026-12-04" auth={makeAuth(null)} />);

    const gear = screen.getByRole('button', { name: 'Settings' });
    await user.click(gear);
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeInTheDocument();
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(gear).toHaveFocus();

    const row = screen.getByRole('button', { name: /sunday 6 december/i });
    await user.click(row);
    await user.type(screen.getByLabelText('New priority'), 'Unsaved on purpose');
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(row).toHaveFocus();
    // Escape saves what was typed, like Done does.
    expect(await screen.findByText('Unsaved on purpose')).toBeInTheDocument();
  });

  it('marks today as the current date and names rows with their entries', async () => {
    const repo = newRepo();
    await repo.saveDay({ date: '2026-12-05', dueItems: ['A', 'B'], priorities: ['C'] });
    render(<App repository={repo} todayIso="2026-12-04" auth={makeAuth(null)} />);
    const today = screen.getByRole('button', { name: /friday 4 december, today/i });
    expect(today).toHaveAttribute('aria-current', 'date');
    expect(
      await screen.findByRole('button', { name: 'Sat 05/12, Saturday 5 December. 2 due items: A; B. 1 priority: C.' }),
    ).not.toHaveAttribute('aria-current');
  });

});
