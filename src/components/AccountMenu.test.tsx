import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { AccountMenu } from './AccountMenu';
import { AuthError } from '../lib/auth';
import type { AuthApi, AuthUser } from '../lib/auth';

function makeApi(overrides: Partial<AuthApi> = {}): AuthApi {
  return {
    restore: vi.fn().mockResolvedValue(null),
    startEmail: vi.fn().mockResolvedValue(undefined),
    verifyEmail: vi.fn().mockResolvedValue('enroll-token'),
    registerPasskey: vi.fn().mockResolvedValue({ id: 'u1', email: 'anna@example.com' }),
    signIn: vi.fn().mockResolvedValue({ id: 'u1', email: 'anna@example.com' }),
    addPasskey: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function Harness({ api, initial = null }: { api: AuthApi; initial?: AuthUser | null }) {
  const [user, setUser] = useState<AuthUser | null>(initial);
  return <AccountMenu api={api} user={user} onUserChange={setUser} />;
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
    expect(screen.getByRole('button', { name: 'anna@example.com' })).toBeInTheDocument();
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
    expect(await screen.findByRole('button', { name: 'anna@example.com' })).toBeInTheDocument();
  });

  it('adds a passkey and signs out from the signed-in menu', async () => {
    const user = userEvent.setup();
    const api = makeApi();
    render(<Harness api={api} initial={{ id: 'u1', email: 'anna@example.com' }} />);

    await user.click(screen.getByRole('button', { name: 'anna@example.com' }));
    await user.click(screen.getByRole('button', { name: /add a passkey/i }));
    expect(api.addPasskey).toHaveBeenCalled();
    expect(await screen.findByRole('status')).toHaveTextContent(/passkey added/i);

    await user.click(screen.getByRole('button', { name: /sign out/i }));
    expect(api.signOut).toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: /^sign in$/i })).toBeInTheDocument();
  });
});
