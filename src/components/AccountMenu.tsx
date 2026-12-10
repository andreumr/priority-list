import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { AuthError } from '../lib/auth';
import { Dialog } from './Dialog';
import { AgentAccessSection } from './AgentAccessSection';
import type { AgentTokensApi } from '../lib/agentTokens';
import type { AccountSecurity, AuthApi, AuthUser } from '../lib/auth';
import type { ThemePreference } from '../lib/theme';
import './AccountMenu.css';

type View = 'closed' | 'choose' | 'code' | 'passkey' | 'menu' | 'delete';
/** Where a message is shown: next to the control that caused it, not at the bottom of the sheet. */
type Place = 'form' | 'passkeys' | 'devices' | 'account';

/** Where visitors ask for an account while new accounts are invite-only. */
const CONTACT_EMAIL = 'andreu@andreumoran.dev';

const formatDate = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export interface AccountMenuProps {
  api: AuthApi;
  user: AuthUser | null;
  onUserChange: (user: AuthUser | null) => void;
  /** Called after the account was deleted on the server, before the user is cleared. */
  onAccountDeleted?: () => Promise<void> | void;
  /** When given, the settings sheet includes the Agent access section. */
  agentTokens?: AgentTokensApi;
  /** When given, the settings sheet includes the Appearance section (available signed in or out). */
  appearance?: { value: ThemePreference; onChange: (value: ThemePreference) => void };
}

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string }> = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export function AccountMenu({ api, user, onUserChange, onAccountDeleted, agentTokens, appearance }: AccountMenuProps) {
  const [view, setView] = useState<View>('closed');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [enrollToken, setEnrollToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [place, setPlace] = useState<Place>('form');
  const [security, setSecurity] = useState<AccountSecurity | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [confirmEndOthers, setConfirmEndOthers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState('');

  const close = () => {
    setView('closed');
    setError(null);
    setNotice(null);
    setPlace('form');
    setConfirmRemove(null);
    setConfirmEndOthers(false);
    setCode('');
    setEnrollToken('');
    setConfirmEmail('');
  };

  const run = async (action: () => Promise<void>, at: Place = 'form') => {
    setBusy(true);
    setError(null);
    setNotice(null);
    setPlace(at);
    try {
      await action();
    } catch (e) {
      setError(e instanceof AuthError ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignIn = () =>
    run(async () => {
      onUserChange(await api.signIn());
      close();
    });

  const handleSendCode = (e: FormEvent) => {
    e.preventDefault();
    return run(async () => {
      await api.startEmail(email.trim());
      setView('code');
    });
  };

  const handleVerifyCode = (e: FormEvent) => {
    e.preventDefault();
    return run(async () => {
      setEnrollToken(await api.verifyEmail(email.trim(), code.trim()));
      setView('passkey');
    });
  };

  const handleCreatePasskey = () =>
    run(async () => {
      onUserChange(await api.registerPasskey(enrollToken));
      close();
    });

  const loadSecurity = useCallback(async () => {
    try {
      setSecurity(await api.security());
    } catch {
      setSecurity(null);
    }
  }, [api]);

  const showSettings = view === 'menu' && !!user;
  useEffect(() => {
    if (showSettings) void loadSecurity();
  }, [showSettings, loadSecurity]);

  const handleAddPasskey = () =>
    run(async () => {
      await api.addPasskey();
      await loadSecurity();
      setNotice('Passkey added to your account.');
    }, 'passkeys');

  const handleRemovePasskey = (id: string) =>
    run(async () => {
      await api.removePasskey(id);
      setConfirmRemove(null);
      await loadSecurity();
      setNotice('Passkey removed.');
    }, 'passkeys');

  const handleEndOthers = () =>
    run(async () => {
      await api.endOtherSessions();
      setConfirmEndOthers(false);
      await loadSecurity();
      setNotice('Other devices are signed out.');
    }, 'devices');

  const handleSignOut = () =>
    run(async () => {
      await api.signOut();
      onUserChange(null);
      close();
    }, 'account');

  const handleDeleteAccount = (e: FormEvent) => {
    e.preventDefault();
    return run(async () => {
      await api.deleteAccount(confirmEmail.trim());
      await onAccountDeleted?.();
      onUserChange(null);
      close();
    });
  };

  const isSettings = view === 'menu' || view === 'delete';
  const feedback = (at: Place) =>
    place === at && (
      <>
        {notice && <p role="status" className="account-notice">{notice}</p>}
        {error && (
          <p role="alert" className="account-error">
            {error}
          </p>
        )}
      </>
    );
  const otherSessions = security?.otherSessions ?? 0;
  const emailMatches = !!user && confirmEmail.trim().toLowerCase() === user.email.toLowerCase();

  return (
    <>
      {!user && (
        <button type="button" className="account-button" onClick={() => setView('choose')}>
          Sign in
        </button>
      )}
      <button
        type="button"
        className="settings-button"
        onClick={() => setView(isSettings ? 'closed' : 'menu')}
        aria-haspopup="dialog"
        aria-label="Settings"
        title="Settings"
      >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
          <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </g>
        </svg>
      </button>

      {view !== 'closed' && (
        <Dialog labelledBy="account-dialog-title" onClose={close} focusKey={view}>
          <div className="sheet-panel account-panel">
            <div className="sheet-header">
              <h2 className="sheet-title" id="account-dialog-title">
                {isSettings ? 'Settings' : 'Account'}
              </h2>
              <button type="button" className="sheet-done-button" onClick={close}>
                Close
              </button>
            </div>
            <div className="sheet-body account-body">
              {view === 'choose' && (
                <>
                  <button type="button" className="account-primary" disabled={busy} onClick={handleSignIn}>
                    Sign in with a passkey
                  </button>
                  <form onSubmit={handleSendCode} className="account-form">
                    <h3 className="sheet-section-title">New here, or lost your passkeys?</h3>
                    <label className="account-label">
                      Email
                      <input
                        type="email"
                        className="sheet-input"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        autoComplete="email"
                        required
                      />
                    </label>
                    <button type="submit" className="account-secondary" disabled={busy}>
                      Email me a code
                    </button>
                  </form>
                  <p className="account-invite-note">
                    New accounts are invite-only for now. You can use everything on this device without an account.
                    Want one? Get in touch at{' '}
                    <a className="account-inline-link" href={`mailto:${CONTACT_EMAIL}`}>
                      {CONTACT_EMAIL}
                    </a>
                    .
                  </p>
                </>
              )}

              {view === 'code' && (
                <form onSubmit={handleVerifyCode} className="account-form">
                  <p>
                    We sent a 6-digit code to <strong>{email}</strong>. It expires in 10 minutes.
                  </p>
                  <label className="account-label">
                    Verification code
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      className="sheet-input"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      autoComplete="one-time-code"
                      required
                    />
                  </label>
                  <button type="submit" className="account-primary" disabled={busy}>
                    Verify
                  </button>
                </form>
              )}

              {view === 'passkey' && (
                <>
                  <p>
                    Email verified. Create a passkey to finish — you will use it to sign in on this device.
                  </p>
                  <p className="account-warning">
                    If you ever lose every passkey and access to this email, the account cannot be recovered.
                  </p>
                  <button type="button" className="account-primary" disabled={busy} onClick={handleCreatePasskey}>
                    Create passkey
                  </button>
                </>
              )}

              {view === 'menu' && user && (
                <section className="settings-section" aria-labelledby="settings-account-title">
                  <h3 className="sheet-section-title" id="settings-account-title">
                    Account
                  </h3>
                  <p className="settings-email">
                    Signed in as <strong>{user.email}</strong>
                  </p>

                  <h4 className="settings-subtitle">Passkeys</h4>
                  {security && (
                    <ul className="passkey-list">
                      {security.passkeys.map((passkey) => (
                        <li key={passkey.id} className="passkey-item">
                          <div className="passkey-text">
                            <span className="passkey-label">{passkey.label ?? 'Passkey'}</span>
                            <span className="passkey-meta">
                              Added {formatDate(passkey.createdAt)} ·{' '}
                              {passkey.lastUsedAt ? `last used ${formatDate(passkey.lastUsedAt)}` : 'not used to sign in yet'}
                            </span>
                          </div>
                          {security.passkeys.length > 1 &&
                            (confirmRemove === passkey.id ? (
                              <span className="inline-confirm">
                                <button
                                  type="button"
                                  className="account-danger-small"
                                  disabled={busy}
                                  onClick={() => handleRemovePasskey(passkey.id)}
                                >
                                  Confirm remove
                                </button>
                                <button type="button" className="account-link" onClick={() => setConfirmRemove(null)}>
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="account-link"
                                aria-label={`Remove passkey ${passkey.label ?? 'Passkey'}, added ${formatDate(passkey.createdAt)}`}
                                disabled={busy}
                                onClick={() => setConfirmRemove(passkey.id)}
                              >
                                Remove
                              </button>
                            ))}
                        </li>
                      ))}
                    </ul>
                  )}
                  <button type="button" className="account-secondary" disabled={busy} onClick={handleAddPasskey}>
                    Add a passkey
                  </button>
                  {feedback('passkeys')}

                  <h4 className="settings-subtitle">Devices</h4>
                  {security && (
                    <p className="settings-devices">
                      {otherSessions === 0
                        ? 'No other devices are signed in.'
                        : `Signed in on ${otherSessions} other ${otherSessions === 1 ? 'device' : 'devices'}.`}
                    </p>
                  )}
                  {otherSessions > 0 &&
                    (confirmEndOthers ? (
                      <div className="inline-confirm-block">
                        <p className="account-warning">
                          This device stays signed in. Agent access tokens keep working; revoke any you do not
                          recognise in Agent access.
                        </p>
                        <span className="inline-confirm">
                          <button type="button" className="account-danger-small" disabled={busy} onClick={handleEndOthers}>
                            Confirm sign out
                          </button>
                          <button type="button" className="account-link" onClick={() => setConfirmEndOthers(false)}>
                            Cancel
                          </button>
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="account-secondary"
                        disabled={busy}
                        onClick={() => setConfirmEndOthers(true)}
                      >
                        Sign out other devices
                      </button>
                    ))}
                  {feedback('devices')}

                  <button type="button" className="account-secondary account-signout" disabled={busy} onClick={handleSignOut}>
                    Sign out
                  </button>
                  {feedback('account')}
                  <button
                    type="button"
                    className="account-danger-link"
                    disabled={busy}
                    onClick={() => {
                      setError(null);
                      setNotice(null);
                      setView('delete');
                    }}
                  >
                    Delete account
                  </button>
                </section>
              )}

              {view === 'menu' && appearance && (
                <section className="settings-section" aria-labelledby="settings-appearance-title">
                  <h3 className="sheet-section-title" id="settings-appearance-title">
                    Appearance
                  </h3>
                  <div className="theme-options" role="radiogroup" aria-labelledby="settings-appearance-title">
                    {THEME_OPTIONS.map((option) => (
                      <label key={option.value} className="theme-option">
                        <input
                          type="radio"
                          name="theme"
                          value={option.value}
                          checked={appearance.value === option.value}
                          onChange={() => appearance.onChange(option.value)}
                        />
                        <span>{option.label}</span>
                      </label>
                    ))}
                  </div>
                </section>
              )}

              {view === 'menu' && user && agentTokens && <AgentAccessSection api={agentTokens} />}

              {view === 'delete' && user && (
                <form onSubmit={handleDeleteAccount} className="account-form">
                  <h3 className="sheet-section-title">Delete account</h3>
                  <p>
                    This permanently deletes <strong>{user.email}</strong>, its passkeys and everything synced to the
                    server. It cannot be undone.
                  </p>
                  <p className="account-warning">
                    The entries on your devices are kept. Other signed-in devices will be signed out the next time
                    they sync.
                  </p>
                  <label className="account-label">
                    Type your email to confirm
                    <input
                      type="email"
                      className="sheet-input"
                      value={confirmEmail}
                      onChange={(e) => setConfirmEmail(e.target.value)}
                      autoComplete="off"
                    />
                  </label>
                  <button type="submit" className="account-danger" disabled={busy || !emailMatches}>
                    Delete my account
                  </button>
                  <button type="button" className="account-secondary" disabled={busy} onClick={() => setView('menu')}>
                    Cancel
                  </button>
                </form>
              )}

              {feedback('form')}
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
