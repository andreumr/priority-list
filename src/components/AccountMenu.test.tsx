import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { AccountMenu } from './AccountMenu';
import { AuthError } from '../lib/auth';
import type { AuthApi, AuthUser } from '../lib/auth';
import type { AgentTokensApi } from '../lib/agentTokens';
import type { ThemePreference } from '../lib/theme';

function makeApi(overrides: Partial<AuthApi> = {}): AuthApi {
  return {
    restore: vi.fn().mockResolvedValue(null),
    startEmail: vi.fn().mockResolvedValue(undefined),
    verifyEmail: vi.fn().mockResolvedValue('enroll-token'),
    registerPasskey: vi.fn().mockResolvedValue({ id: 'u1', email: 'anna@example.com' }),
    signIn: vi.fn().mockResolvedValue({ id: 'u1', email: 'anna@example.com' }),
    addPasskey: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    deleteAccount: vi.fn().mockResolvedValue(undefined),
    security: vi.fn().mockResolvedValue({ passkeys: [], otherSessions: 0 }),
    removePasskey: vi.fn().mockResolvedValue(undefined),
    endOtherSessions: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function Harness({
  api,
  initial = null,
  onAccountDeleted,
  agentTokens,
  appearance,
}: {
  api: AuthApi;
  initial?: AuthUser | null;
  onAccountDeleted?: () => Promise<void> | void;
  agentTokens?: AgentTokensApi;
  appearance?: { value: ThemePreference; onChange: (value: ThemePreference) => void };
}) {
  const [user, setUser] = useState<AuthUser | null>(initial);
  return (
    <AccountMenu
      api={api}
      user={user}
      onUserChange={setUser}
      onAccountDeleted={onAccountDeleted}
      agentTokens={agentTokens}
      appearance={appearance}
    />
  );
}

describe('AccountMenu', () => {
  it('registers: email, emailed code, then passkey creation signs the user in', async () => {
    const user = userEvent.setup();
    const api = makeApi();
    render(<Harness api={api} />);

    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    await user.type(screen.getByLabelText('Email'), 'anna@example.com');
    await user.click(screen.getByRole('button', { name: /email me a code/i }));
    expect(api.startEmail).toHaveBeenCalledWith('anna@example.com');

    await user.type(screen.getByLabelText(/verification code/i), '123456');
    await user.click(screen.getByRole('button', { name: /^verify$/i }));
    expect(api.verifyEmail).toHaveBeenCalledWith('anna@example.com', '123456');

    expect(screen.getByText(/cannot be recovered/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /create passkey/i }));
    expect(api.registerPasskey).toHaveBeenCalledWith('enroll-token');

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
  });

  it('shows an error and stays on the code step when the code is wrong', async () => {
    const user = userEvent.setup();
    const api = makeApi({
      verifyEmail: vi.fn().mockRejectedValue(new AuthError('invalid_code', 'That code is wrong or has expired.')),
    });
    render(<Harness api={api} />);

    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    await user.type(screen.getByLabelText('Email'), 'anna@example.com');
    await user.click(screen.getByRole('button', { name: /email me a code/i }));
    await user.type(screen.getByLabelText(/verification code/i), '000000');
    await user.click(screen.getByRole('button', { name: /^verify$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/wrong or has expired/i);
    expect(screen.getByLabelText(/verification code/i)).toBeInTheDocument();
    expect(api.registerPasskey).not.toHaveBeenCalled();
  });

  it('shows the passkey error and stays signed out when passkey sign-in is cancelled', async () => {
    const user = userEvent.setup();
    const api = makeApi({
      signIn: vi.fn().mockRejectedValue(new AuthError('passkey_cancelled', 'The passkey prompt was cancelled.')),
    });
    render(<Harness api={api} />);

    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    await user.click(screen.getByRole('button', { name: /sign in with a passkey/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/cancelled/i);
    expect(screen.getByRole('button', { name: /sign in with a passkey/i })).toBeInTheDocument();
  });

  it('signs in with an existing passkey', async () => {
    const user = userEvent.setup();
    const api = makeApi();
    render(<Harness api={api} />);
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    await user.click(screen.getByRole('button', { name: /sign in with a passkey/i }));
    expect(await screen.findByRole('button', { name: 'Settings' })).toBeInTheDocument();
  });

  it('adds a passkey and signs out from the signed-in menu', async () => {
    const user = userEvent.setup();
    const api = makeApi();
    render(<Harness api={api} initial={{ id: 'u1', email: 'anna@example.com' }} />);

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: /add a passkey/i }));
    expect(api.addPasskey).toHaveBeenCalled();
    expect(await screen.findByRole('status')).toHaveTextContent(/passkey added/i);

    await user.click(screen.getByRole('button', { name: /sign out/i }));
    expect(api.signOut).toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: /^sign in$/i })).toBeInTheDocument();
  });

  describe('delete account', () => {
    const signedIn = { id: 'u1', email: 'anna@example.com' };

    it('keeps the delete button disabled until the typed email matches, then deletes and signs out', async () => {
      const user = userEvent.setup();
      const api = makeApi();
      const onAccountDeleted = vi.fn().mockResolvedValue(undefined);
      render(<Harness api={api} initial={signedIn} onAccountDeleted={onAccountDeleted} />);

      await user.click(screen.getByRole('button', { name: 'Settings' }));
      await user.click(screen.getByRole('button', { name: /^delete account$/i }));
      expect(screen.getByText(/entries on your devices are kept/i)).toBeInTheDocument();

      const confirm = screen.getByRole('button', { name: /delete my account/i });
      expect(confirm).toBeDisabled();
      await user.type(screen.getByLabelText(/type your email/i), 'other@example.com');
      expect(confirm).toBeDisabled();

      await user.clear(screen.getByLabelText(/type your email/i));
      await user.type(screen.getByLabelText(/type your email/i), 'Anna@Example.com');
      expect(confirm).toBeEnabled();
      await user.click(confirm);

      expect(api.deleteAccount).toHaveBeenCalledWith('Anna@Example.com');
      await waitFor(() => expect(screen.getByRole('button', { name: /^sign in$/i })).toBeInTheDocument());
      expect(onAccountDeleted).toHaveBeenCalledTimes(1);
      expect(api.signOut).not.toHaveBeenCalled();
    });

    it('stays signed in and shows the error when the server refuses', async () => {
      const user = userEvent.setup();
      const api = makeApi({
        deleteAccount: vi.fn().mockRejectedValue(new AuthError('confirmation_mismatch', 'That email does not match your account.')),
        security: vi.fn().mockResolvedValue({ passkeys: [], otherSessions: 0 }),
        removePasskey: vi.fn().mockResolvedValue(undefined),
        endOtherSessions: vi.fn().mockResolvedValue(undefined),
      });
      const onAccountDeleted = vi.fn();
      render(<Harness api={api} initial={signedIn} onAccountDeleted={onAccountDeleted} />);

      await user.click(screen.getByRole('button', { name: 'Settings' }));
      await user.click(screen.getByRole('button', { name: /^delete account$/i }));
      await user.type(screen.getByLabelText(/type your email/i), 'anna@example.com');
      await user.click(screen.getByRole('button', { name: /delete my account/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent(/does not match/i);
      expect(onAccountDeleted).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: /delete my account/i })).toBeInTheDocument();
    });

    it('cancel returns to the account menu without deleting', async () => {
      const user = userEvent.setup();
      const api = makeApi();
      render(<Harness api={api} initial={signedIn} />);
      await user.click(screen.getByRole('button', { name: 'Settings' }));
      await user.click(screen.getByRole('button', { name: /^delete account$/i }));
      await user.click(screen.getByRole('button', { name: /^cancel$/i }));
      expect(screen.getByRole('button', { name: /sign out/i })).toBeInTheDocument();
      expect(api.deleteAccount).not.toHaveBeenCalled();
    });
  });

  describe('header entry points and settings sheet', () => {
    const signedIn = { id: 'u1', email: 'anna.with.a.rather.long.address@example.com' };

    it('signed out: shows both Sign in and a Settings button, Sign in first', () => {
      render(<Harness api={makeApi()} />);
      const signIn = screen.getByRole('button', { name: /^sign in$/i });
      const settings = screen.getByRole('button', { name: 'Settings' });
      expect(signIn.compareDocumentPosition(settings) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('signed in: the header shows a Settings button and not the email', () => {
      render(<Harness api={makeApi()} initial={signedIn} />);
      expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute('aria-haspopup', 'dialog');
      expect(screen.queryByText(signedIn.email)).toBeNull();
      expect(screen.queryByRole('button', { name: /^sign in$/i })).toBeNull();
    });

    it('opens a Settings sheet with an Account section that shows the email and the account actions', async () => {
      const user = userEvent.setup();
      render(<Harness api={makeApi()} initial={signedIn} />);
      await user.click(screen.getByRole('button', { name: 'Settings' }));

      const dialog = screen.getByRole('dialog', { name: 'Settings' });
      expect(dialog).toHaveTextContent(/signed in as/i);
      expect(dialog).toHaveTextContent(signedIn.email);
      expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Account' })).toBeInTheDocument();
      for (const name of [/add a passkey/i, /sign out/i, /^delete account$/i]) {
        expect(screen.getByRole('button', { name })).toBeInTheDocument();
      }
    });

    describe('Appearance section', () => {
      const appearanceProps = (value: ThemePreference = 'system') => ({ value, onChange: vi.fn() });
      const agentApi = (): AgentTokensApi => ({
        list: vi.fn().mockResolvedValue({ tokens: [], max: 10 }),
        create: vi.fn(),
        revoke: vi.fn(),
      });

      it('signed out: Settings opens a sheet with only the Appearance section', async () => {
        const user = userEvent.setup();
        render(<Harness api={makeApi()} appearance={appearanceProps()} agentTokens={agentApi()} />);
        await user.click(screen.getByRole('button', { name: 'Settings' }));
        const dialog = screen.getByRole('dialog', { name: 'Settings' });
        expect(screen.getByRole('heading', { name: 'Appearance' })).toBeInTheDocument();
        expect(screen.queryByRole('heading', { name: 'Account' })).toBeNull();
        expect(screen.queryByRole('heading', { name: 'Agent access' })).toBeNull();
        expect(dialog).not.toHaveTextContent(/signed in as/i);
      });

      it('shows System, Light and Dark with the current choice selected', async () => {
        const user = userEvent.setup();
        render(<Harness api={makeApi()} initial={signedIn} appearance={appearanceProps('light')} />);
        await user.click(screen.getByRole('button', { name: 'Settings' }));
        expect(screen.getByRole('radio', { name: 'System' })).not.toBeChecked();
        expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked();
        expect(screen.getByRole('radio', { name: 'Dark' })).not.toBeChecked();
      });

      it('choosing Dark reports it immediately', async () => {
        const user = userEvent.setup();
        const appearance = appearanceProps();
        render(<Harness api={makeApi()} appearance={appearance} />);
        await user.click(screen.getByRole('button', { name: 'Settings' }));
        await user.click(screen.getByRole('radio', { name: 'Dark' }));
        expect(appearance.onChange).toHaveBeenCalledWith('dark');
      });

      it('can be changed from the keyboard', async () => {
        const user = userEvent.setup();
        const appearance = appearanceProps();
        render(<Harness api={makeApi()} appearance={appearance} />);
        await user.click(screen.getByRole('button', { name: 'Settings' }));
        screen.getByRole('radio', { name: 'System' }).focus();
        await user.keyboard('{ArrowRight}');
        expect(appearance.onChange).toHaveBeenCalledWith('light');
      });

      it('signed in: Appearance sits after Account and before Agent access', async () => {
        const user = userEvent.setup();
        render(<Harness api={makeApi()} initial={signedIn} appearance={appearanceProps()} agentTokens={agentApi()} />);
        await user.click(screen.getByRole('button', { name: 'Settings' }));
        const headings = (await screen.findAllByRole('heading', { level: 3 })).map((h) => h.textContent);
        expect(headings.indexOf('Account')).toBeLessThan(headings.indexOf('Appearance'));
        expect(headings.indexOf('Appearance')).toBeLessThan(headings.indexOf('Agent access'));
      });
    });

    it('closes the sheet from Close and leaves the header unchanged', async () => {
      const user = userEvent.setup();
      render(<Harness api={makeApi()} initial={signedIn} />);
      await user.click(screen.getByRole('button', { name: 'Settings' }));
      await user.click(screen.getByRole('button', { name: /^close$/i }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
    });

    it('signing out from settings closes the sheet and shows Sign in', async () => {
      const user = userEvent.setup();
      const api = makeApi();
      render(<Harness api={api} initial={signedIn} />);
      await user.click(screen.getByRole('button', { name: 'Settings' }));
      await user.click(screen.getByRole('button', { name: /sign out/i }));
      expect(api.signOut).toHaveBeenCalled();
      await waitFor(() => expect(screen.getByRole('button', { name: /^sign in$/i })).toBeInTheDocument());
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  describe('agent access in settings', () => {
    const signedIn = { id: 'u1', email: 'anna@example.com' };
    const agentApi = (): AgentTokensApi => ({
      list: vi.fn().mockResolvedValue({ tokens: [], max: 10 }),
      create: vi.fn(),
      revoke: vi.fn(),
    });

    it('shows the Agent access section in the settings sheet, below the Account section', async () => {
      const user = userEvent.setup();
      render(<Harness api={makeApi()} initial={signedIn} agentTokens={agentApi()} />);
      await user.click(screen.getByRole('button', { name: 'Settings' }));
      const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
      expect(headings.indexOf('Account')).toBeLessThan(headings.indexOf('Agent access'));
      expect(await screen.findByRole('button', { name: /create token/i })).toBeInTheDocument();
    });

    it('offers no agent controls when signed out', async () => {
      const user = userEvent.setup();
      const tokens = agentApi();
      render(<Harness api={makeApi()} agentTokens={tokens} />);
      await user.click(screen.getByRole('button', { name: /^sign in$/i }));
      expect(screen.queryByRole('heading', { name: 'Agent access' })).toBeNull();
      expect(tokens.list).not.toHaveBeenCalled();
    });
  });

  describe('passkeys and devices', () => {
    const signedIn = { id: 'u1', email: 'anna@example.com' };
    const twoPasskeys = {
      passkeys: [
        { id: 'p1', label: 'Chrome on Android', createdAt: Date.UTC(2026, 11, 1), lastUsedAt: Date.UTC(2026, 11, 9) },
        { id: 'p2', label: null, createdAt: Date.UTC(2026, 11, 3), lastUsedAt: null },
      ],
      otherSessions: 2,
    };

    it('lists passkeys and removes one after confirmation, then refreshes', async () => {
      const user = userEvent.setup();
      const security = vi
        .fn()
        .mockResolvedValueOnce(twoPasskeys)
        .mockResolvedValue({ passkeys: [twoPasskeys.passkeys[0]], otherSessions: 2 });
      const api = makeApi({ security });
      render(<Harness api={api} initial={signedIn} />);
      await user.click(screen.getByRole('button', { name: 'Settings' }));

      expect(await screen.findByText('Chrome on Android')).toBeInTheDocument();
      expect(screen.getByText('Passkey')).toBeInTheDocument();
      expect(screen.getByText(/not used to sign in yet/i)).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /remove passkey passkey, added/i }));
      expect(api.removePasskey).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button', { name: /confirm remove/i }));
      expect(api.removePasskey).toHaveBeenCalledWith('p2');
      expect(await screen.findByText('Passkey removed.')).toBeInTheDocument();
      // Only one passkey left: it cannot be removed.
      await waitFor(() => expect(screen.queryByRole('button', { name: /remove passkey/i })).toBeNull());
    });

    it('signs out other devices after confirmation', async () => {
      const user = userEvent.setup();
      const security = vi.fn().mockResolvedValueOnce(twoPasskeys).mockResolvedValue({ ...twoPasskeys, otherSessions: 0 });
      const api = makeApi({ security });
      render(<Harness api={api} initial={signedIn} />);
      await user.click(screen.getByRole('button', { name: 'Settings' }));

      expect(await screen.findByText('Signed in on 2 other devices.')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /sign out other devices/i }));
      expect(screen.getByText(/agent access tokens keep working/i)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /confirm sign out/i }));
      expect(api.endOtherSessions).toHaveBeenCalled();
      expect(await screen.findByText('No other devices are signed in.')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /sign out other devices/i })).toBeNull();
    });

    it('shows a passkey error right under Add a passkey, not at the bottom of the sheet', async () => {
      const user = userEvent.setup();
      const api = makeApi({
        security: vi.fn().mockResolvedValue(twoPasskeys),
        addPasskey: vi.fn().mockRejectedValue(new AuthError('passkey_cancelled', 'The passkey prompt was cancelled or is not available.')),
      });
      render(<Harness api={api} initial={signedIn} />);
      await user.click(screen.getByRole('button', { name: 'Settings' }));
      await screen.findByText('Chrome on Android');
      await user.click(screen.getByRole('button', { name: /add a passkey/i }));

      const alert = await screen.findByRole('alert');
      const add = screen.getByRole('button', { name: /add a passkey/i });
      const devices = screen.getByRole('heading', { name: 'Devices' });
      // Document order: Add a passkey, then the error, then the Devices heading.
      expect(add.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(alert.compareDocumentPosition(devices) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
  });

  it('tells visitors that new accounts are invite-only, with a contact mail link', async () => {
    const user = userEvent.setup();
    render(<Harness api={makeApi()} />);
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(screen.getByText(/new accounts are invite-only/i)).toBeInTheDocument();
    expect(screen.getByText(/use everything on this device without an account/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'andreu@andreumoran.dev' })).toHaveAttribute(
      'href',
      'mailto:andreu@andreumoran.dev',
    );
  });
});
