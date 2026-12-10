import { startAuthentication, startRegistration } from '@simplewebauthn/browser';

export interface AuthUser {
  id: string;
  email: string;
}

export class AuthError extends Error {
  readonly code: string;
  /** HTTP status of the failed response, when the server answered. */
  readonly status?: number;
  constructor(code: string, message?: string, status?: number) {
    super(message ?? code);
    this.name = 'AuthError';
    this.code = code;
    this.status = status;
  }
}

export interface PasskeyInfo {
  id: string;
  /** Browser and OS it was created on, such as "Chrome on Android"; null when unknown. */
  label: string | null;
  createdAt: number;
  lastUsedAt: number | null;
}

export interface AccountSecurity {
  passkeys: PasskeyInfo[];
  /** Other devices with an active session for this account. */
  otherSessions: number;
}

export interface AuthApi {
  /** Resolves the current session. Makes no network request when no session indicator exists. */
  restore(): Promise<AuthUser | null>;
  startEmail(email: string): Promise<void>;
  /** Exchanges the emailed code for a single-use enrollment token. */
  verifyEmail(email: string, code: string): Promise<string>;
  /** Creates a passkey for a verified email (new account or recovery) and signs in. */
  registerPasskey(enrollToken: string): Promise<AuthUser>;
  signIn(): Promise<AuthUser>;
  addPasskey(): Promise<void>;
  signOut(): Promise<void>;
  /** Permanently deletes the signed-in account and its server-side data. */
  deleteAccount(confirmEmail: string): Promise<void>;
  /** The account's passkeys and how many other devices are signed in. */
  security(): Promise<AccountSecurity>;
  removePasskey(id: string): Promise<void>;
  /** Signs out every other device; this one stays signed in. */
  endOtherSessions(): Promise<void>;
}

const INDICATOR = 'pc_signed_in=1';
const LAST_USER_KEY = 'pc_last_user';

/** The last signed-in user, remembered so an offline launch can keep showing the account. */
function readStoredUser(): AuthUser | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(LAST_USER_KEY) ?? 'null') as Partial<AuthUser> | null;
    return parsed && typeof parsed.id === 'string' && typeof parsed.email === 'string'
      ? { id: parsed.id, email: parsed.email }
      : null;
  } catch {
    return null;
  }
}

function storeUser(user: AuthUser | null): void {
  try {
    if (user) localStorage.setItem(LAST_USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(LAST_USER_KEY);
  } catch {
    // Storage unavailable: the offline fallback is simply not available.
  }
}

function hasSessionIndicator(): boolean {
  return typeof document !== 'undefined' && document.cookie.split(';').some((c) => c.trim() === INDICATOR);
}

function describe(code: string): string {
  switch (code) {
    case 'invalid_code':
      return 'That code is wrong or has expired.';
    case 'invalid_email':
      return 'Enter a valid email address.';
    case 'rate_limited':
      return 'Too many attempts. Try again later.';
    case 'verification_failed':
      return 'Passkey verification failed. Try again.';
    case 'confirmation_mismatch':
      return 'That email does not match your account.';
    case 'invalid_enrollment':
      return 'Your email verification expired. Start again.';
    case 'last_passkey':
      return 'You cannot remove your only passkey.';
    case 'not_found':
      return 'That passkey no longer exists.';
    default:
      return 'Something went wrong. Try again.';
  }
}

export function createAuthApi(fetchImpl: typeof fetch = (...args) => fetch(...args)): AuthApi {
  async function request<T>(path: string, method: 'GET' | 'POST', body?: unknown): Promise<T> {
    const res = await fetchImpl(path, {
      method,
      credentials: 'same-origin',
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(method === 'POST' ? { 'x-requested-with': 'priority-calendar' } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
    if (!res.ok) {
      const code = data.error ?? 'unknown';
      throw new AuthError(code, describe(code), res.status);
    }
    return data;
  }

  /** Runs a WebAuthn ceremony, translating cancellation into a friendly error. */
  async function ceremony<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (error instanceof AuthError) throw error;
      throw new AuthError('passkey_cancelled', 'The passkey prompt was cancelled or is not available.');
    }
  }

  return {
    async restore() {
      if (!hasSessionIndicator()) {
        storeUser(null);
        return null;
      }
      try {
        const { user } = await request<{ user: AuthUser }>('/api/me', 'GET');
        storeUser(user);
        return user;
      } catch (error) {
        // Only an answer from the server that rejects the session ends the signed-in state. With no
        // network (or a server error) keep the last known user so an offline launch stays signed in.
        const unreachable = !(error instanceof AuthError) || (error.status ?? 0) >= 500;
        if (unreachable) return readStoredUser();
        storeUser(null);
        return null;
      }
    },
    async startEmail(email) {
      await request('/api/auth/email/start', 'POST', { email });
    },
    async verifyEmail(email, code) {
      const { enrollToken } = await request<{ enrollToken: string }>('/api/auth/email/verify', 'POST', {
        email,
        code,
      });
      return enrollToken;
    },
    async registerPasskey(enrollToken) {
      const { options } = await request<{ options: never }>('/api/auth/register/options', 'POST', {
        enrollToken,
      });
      const response = await ceremony(() => startRegistration({ optionsJSON: options }));
      const { user } = await request<{ user: AuthUser }>('/api/auth/register/verify', 'POST', {
        enrollToken,
        response,
      });
      storeUser(user);
      return user;
    },
    async signIn() {
      const { options } = await request<{ options: never }>('/api/auth/login/options', 'POST', {});
      const response = await ceremony(() => startAuthentication({ optionsJSON: options }));
      const { user } = await request<{ user: AuthUser }>('/api/auth/login/verify', 'POST', { response });
      storeUser(user);
      return user;
    },
    async addPasskey() {
      const { options } = await request<{ options: never }>('/api/auth/passkeys/options', 'POST', {});
      const response = await ceremony(() => startRegistration({ optionsJSON: options }));
      await request('/api/auth/passkeys/verify', 'POST', { response });
    },
    async signOut() {
      await request('/api/auth/logout', 'POST', {});
      storeUser(null);
    },
    async deleteAccount(confirmEmail) {
      await request('/api/account/delete', 'POST', { confirmEmail });
      storeUser(null);
    },
    async security() {
      return request<AccountSecurity>('/api/account/security', 'GET');
    },
    async removePasskey(id) {
      await request('/api/account/passkeys/remove', 'POST', { id });
    },
    async endOtherSessions() {
      await request('/api/account/sessions/end-others', 'POST', {});
    },
  };
}
