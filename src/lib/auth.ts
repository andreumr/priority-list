import { startAuthentication, startRegistration } from '@simplewebauthn/browser';

export interface AuthUser {
  id: string;
  email: string;
}

export class AuthError extends Error {
  readonly code: string;
  constructor(code: string, message?: string) {
    super(message ?? code);
    this.name = 'AuthError';
    this.code = code;
  }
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
}

const INDICATOR = 'pc_signed_in=1';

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
      throw new AuthError(code, describe(code));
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
      if (!hasSessionIndicator()) return null;
      try {
        const { user } = await request<{ user: AuthUser }>('/api/me', 'GET');
        return user;
      } catch {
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
      return user;
    },
    async signIn() {
      const { options } = await request<{ options: never }>('/api/auth/login/options', 'POST', {});
      const response = await ceremony(() => startAuthentication({ optionsJSON: options }));
      const { user } = await request<{ user: AuthUser }>('/api/auth/login/verify', 'POST', { response });
      return user;
    },
    async addPasskey() {
      const { options } = await request<{ options: never }>('/api/auth/passkeys/options', 'POST', {});
      const response = await ceremony(() => startRegistration({ optionsJSON: options }));
      await request('/api/auth/passkeys/verify', 'POST', { response });
    },
    async signOut() {
      await request('/api/auth/logout', 'POST', {});
    },
    async deleteAccount(confirmEmail) {
      await request('/api/account/delete', 'POST', { confirmEmail });
    },
  };
}
