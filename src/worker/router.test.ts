// @vitest-environment node
import { SESSION_TTL_MS } from './sessions';
import { createTestDb } from './testing';
import type { Env } from './types';

vi.mock('@simplewebauthn/server', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@simplewebauthn/server')>();
  return {
    ...actual,
    verifyRegistrationResponse: vi.fn(),
    verifyAuthenticationResponse: vi.fn(),
  };
});

import * as swa from '@simplewebauthn/server';
import { handleApi } from './router';

const ORIGIN = 'http://localhost:8787';
const verifyReg = vi.mocked(swa.verifyRegistrationResponse);
const verifyAuth = vi.mocked(swa.verifyAuthenticationResponse);

let env: Env;
let now: number;
let lastCode: string;

beforeEach(() => {
  env = {
    DB: createTestDb(),
    ASSETS: {} as Fetcher,
    ALLOWED_ORIGINS: `https://app.example.dev,${ORIGIN}`,
    EMAIL_FROM: 'Cal <no-reply@example.dev>',
  };
  now = 1_700_000_000_000;
  lastCode = '';
  vi.spyOn(console, 'log').mockImplementation((msg: string) => {
    const m = /code is (\d{6})/.exec(String(msg));
    if (m) lastCode = m[1];
  });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  verifyReg.mockReset();
  verifyAuth.mockReset();
});
afterEach(() => vi.restoreAllMocks());

interface CallOpts {
  method?: string;
  body?: unknown;
  cookie?: string;
  headers?: Record<string, string>;
  csrf?: boolean;
  origin?: string | null;
}

async function call(path: string, opts: CallOpts = {}) {
  const method = opts.method ?? (opts.body === undefined ? 'GET' : 'POST');
  const headers: Record<string, string> = { ...opts.headers };
  if (opts.origin !== null) headers.origin = opts.origin ?? ORIGIN;
  if (opts.csrf !== false && method !== 'GET') headers['x-requested-with'] = 'priority-calendar';
  if (opts.cookie) headers.cookie = opts.cookie;
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  const res = await handleApi(
    new Request(`${ORIGIN}${path}`, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    }),
    env,
    now,
  );
  const text = await res.text();
  return {
    status: res.status,
    body: text ? JSON.parse(text) : null,
    cookies: res.headers.getSetCookie(),
  };
}

const sessionCookieOf = (cookies: string[]) => {
  const c = cookies.find((x) => x.startsWith('pc_session=') && !x.startsWith('pc_session=;'));
  return c ? c.split(';')[0] : undefined;
};

/** A WebAuthn-looking response whose clientDataJSON carries `challenge`. */
const fakeResponse = (challenge: string, id = 'cred-1') => ({
  id,
  rawId: id,
  type: 'public-key',
  response: { clientDataJSON: btoa(JSON.stringify({ challenge })).replace(/=+$/, '') },
});

async function verifiedEnrollToken(email: string): Promise<string> {
  await call('/api/auth/email/start', { body: { email } });
  const res = await call('/api/auth/email/verify', { body: { email, code: lastCode } });
  expect(res.status).toBe(200);
  return res.body.enrollToken;
}

function mockRegistrationSuccess(id: string, counter = 0) {
  verifyReg.mockResolvedValueOnce({
    verified: true,
    registrationInfo: { credential: { id, publicKey: new Uint8Array([1, 2, 3]), counter, transports: ['internal'] } },
  } as never);
}

async function register(email: string, credId = 'cred-1') {
  const enrollToken = await verifiedEnrollToken(email);
  const opts = await call('/api/auth/register/options', { body: { enrollToken } });
  expect(opts.status).toBe(200);
  mockRegistrationSuccess(credId);
  const res = await call('/api/auth/register/verify', {
    body: { enrollToken, response: fakeResponse(opts.body.options.challenge, credId) },
  });
  return { res, enrollToken, challenge: opts.body.options.challenge as string };
}

describe('registration (email code then passkey)', () => {
  it('creates an account and signs the device in', async () => {
    const { res } = await register('Anna@Example.com');
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('anna@example.com');
    const session = sessionCookieOf(res.cookies);
    expect(session).toBeTruthy();
    expect(res.cookies.join(' ')).toMatch(/HttpOnly/);
    const me = await call('/api/me', { cookie: session });
    expect(me.body.user.email).toBe('anna@example.com');
  });

  it('does not create an account without a valid emailed code', async () => {
    await call('/api/auth/email/start', { body: { email: 'a@b.co' } });
    const wrong = lastCode === '000000' ? '000001' : '000000';
    const res = await call('/api/auth/email/verify', { body: { email: 'a@b.co', code: wrong } });
    expect(res.status).toBe(400);
    const opts = await call('/api/auth/register/options', { body: { enrollToken: 'guess' } });
    expect(opts.status).toBe(400);
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>()).toEqual({ n: 0 });
  });

  it('answers identically for known and unknown addresses', async () => {
    await register('known@b.co');
    const a = await call('/api/auth/email/start', { body: { email: 'known@b.co' } });
    const b = await call('/api/auth/email/start', { body: { email: 'unknown@b.co' } });
    expect(a).toEqual(b);
  });

  it('creates nothing when the attestation fails verification', async () => {
    const enrollToken = await verifiedEnrollToken('a@b.co');
    const opts = await call('/api/auth/register/options', { body: { enrollToken } });
    verifyReg.mockRejectedValueOnce(new Error('bad attestation'));
    const res = await call('/api/auth/register/verify', {
      body: { enrollToken, response: fakeResponse(opts.body.options.challenge) },
    });
    expect(res.status).toBe(400);
    expect(sessionCookieOf(res.cookies)).toBeUndefined();
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>()).toEqual({ n: 0 });
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM credentials').first<{ n: number }>()).toEqual({ n: 0 });
  });

  it('cannot replay a registration challenge', async () => {
    const { enrollToken, challenge } = await register('a@b.co');
    // The enrollment token and challenge were both consumed.
    mockRegistrationSuccess('cred-2');
    const again = await call('/api/auth/register/verify', {
      body: { enrollToken, response: fakeResponse(challenge, 'cred-2') },
    });
    expect(again.status).toBe(400);
  });

  it('recovery: a verified email adds a new passkey to the existing account', async () => {
    const first = await register('a@b.co', 'cred-1');
    const enrollToken = await verifiedEnrollToken('a@b.co');
    const opts = await call('/api/auth/register/options', { body: { enrollToken } });
    mockRegistrationSuccess('cred-new');
    const res = await call('/api/auth/register/verify', {
      body: { enrollToken, response: fakeResponse(opts.body.options.challenge, 'cred-new') },
    });
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(first.res.body.user.id);
    const creds = await env.DB.prepare('SELECT COUNT(*) AS n FROM credentials').first<{ n: number }>();
    expect(creds).toEqual({ n: 2 });
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>()).toEqual({ n: 1 });
  });
});

describe('passkey sign-in', () => {
  async function loginOptions() {
    const res = await call('/api/auth/login/options', { body: {} });
    expect(res.status).toBe(200);
    return res.body.options.challenge as string;
  }

  it('signs in with a valid assertion and stores the new signature counter', async () => {
    await register('a@b.co', 'cred-1');
    const challenge = await loginOptions();
    verifyAuth.mockResolvedValueOnce({ verified: true, authenticationInfo: { newCounter: 7 } } as never);
    const res = await call('/api/auth/login/verify', { body: { response: fakeResponse(challenge, 'cred-1') } });
    expect(res.status).toBe(200);
    expect(sessionCookieOf(res.cookies)).toBeTruthy();
    expect(await env.DB.prepare('SELECT counter FROM credentials').first()).toEqual({ counter: 7 });
  });

  it('passes the stored counter to verification and refuses when it rejects a regression', async () => {
    await register('a@b.co', 'cred-1');
    // First login moves the counter to 5.
    verifyAuth.mockResolvedValueOnce({ verified: true, authenticationInfo: { newCounter: 5 } } as never);
    await call('/api/auth/login/verify', { body: { response: fakeResponse(await loginOptions(), 'cred-1') } });

    verifyAuth.mockRejectedValueOnce(new Error('counter went backwards'));
    const res = await call('/api/auth/login/verify', { body: { response: fakeResponse(await loginOptions(), 'cred-1') } });
    expect(res.status).toBe(401);
    expect(sessionCookieOf(res.cookies)).toBeUndefined();
    expect(verifyAuth.mock.calls[1][0].credential.counter).toBe(5);
    expect(await env.DB.prepare('SELECT counter FROM credentials').first()).toEqual({ counter: 5 });
  });

  it('creates no session when the assertion fails verification', async () => {
    await register('a@b.co', 'cred-1');
    verifyAuth.mockResolvedValueOnce({ verified: false } as never);
    const res = await call('/api/auth/login/verify', { body: { response: fakeResponse(await loginOptions(), 'cred-1') } });
    expect(res.status).toBe(401);
    expect(sessionCookieOf(res.cookies)).toBeUndefined();
  });

  it('rejects unknown credentials and replayed challenges', async () => {
    await register('a@b.co', 'cred-1');
    const challenge = await loginOptions();
    const unknown = await call('/api/auth/login/verify', { body: { response: fakeResponse(challenge, 'nope') } });
    expect(unknown.status).toBe(401);
    // Challenge was consumed by the attempt above.
    verifyAuth.mockResolvedValueOnce({ verified: true, authenticationInfo: { newCounter: 1 } } as never);
    const replay = await call('/api/auth/login/verify', { body: { response: fakeResponse(challenge, 'cred-1') } });
    expect(replay.status).toBe(401);
  });

  it('rejects an expired challenge', async () => {
    await register('a@b.co', 'cred-1');
    const challenge = await loginOptions();
    now += 6 * 60 * 1000;
    verifyAuth.mockResolvedValueOnce({ verified: true, authenticationInfo: { newCounter: 1 } } as never);
    const res = await call('/api/auth/login/verify', { body: { response: fakeResponse(challenge, 'cred-1') } });
    expect(res.status).toBe(401);
  });
});

describe('adding a passkey while signed in', () => {
  it('requires a session', async () => {
    expect((await call('/api/auth/passkeys/options', { body: {} })).status).toBe(401);
  });

  it('adds a second passkey to the signed-in account', async () => {
    const { res } = await register('a@b.co', 'cred-1');
    const cookie = sessionCookieOf(res.cookies);
    const opts = await call('/api/auth/passkeys/options', { body: {}, cookie });
    expect(opts.status).toBe(200);
    mockRegistrationSuccess('cred-2');
    const done = await call('/api/auth/passkeys/verify', {
      body: { response: fakeResponse(opts.body.options.challenge, 'cred-2') },
      cookie,
    });
    expect(done.status).toBe(200);
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM credentials WHERE user_id = ?').bind(res.body.user.id).first()).toEqual({ n: 2 });
  });

  it("one account cannot register a passkey using another account's challenge", async () => {
    const a = await register('a@b.co', 'cred-a');
    const b = await register('b@b.co', 'cred-b');
    const cookieA = sessionCookieOf(a.res.cookies);
    const cookieB = sessionCookieOf(b.res.cookies);
    const optsA = await call('/api/auth/passkeys/options', { body: {}, cookie: cookieA });
    mockRegistrationSuccess('stolen');
    const res = await call('/api/auth/passkeys/verify', {
      body: { response: fakeResponse(optsA.body.options.challenge, 'stolen') },
      cookie: cookieB,
    });
    expect(res.status).toBe(400);
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM credentials WHERE id = 'stolen'").first()).toEqual({ n: 0 });
  });
});

describe('sessions and request guards', () => {
  it('rejects data requests without a valid session', async () => {
    const res = await call('/api/me');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'unauthorized' });
    expect((await call('/api/me', { cookie: 'pc_session=garbage' })).status).toBe(401);
  });

  it('expires sessions', async () => {
    const { res } = await register('a@b.co');
    const cookie = sessionCookieOf(res.cookies);
    expect((await call('/api/me', { cookie })).status).toBe(200);
    now += SESSION_TTL_MS + 1;
    expect((await call('/api/me', { cookie })).status).toBe(401);
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM sessions').first()).toEqual({ n: 0 });
  });

  it('slides the expiry and re-issues the cookie once half the lifetime has passed', async () => {
    const { res } = await register('a@b.co');
    const cookie = sessionCookieOf(res.cookies);
    const early = await call('/api/me', { cookie });
    expect(early.cookies).toEqual([]);
    now += SESSION_TTL_MS * 0.6;
    const later = await call('/api/me', { cookie });
    expect(later.cookies.join(' ')).toMatch(/pc_session=/);
    now += SESSION_TTL_MS * 0.6; // would have expired without the renewal
    expect((await call('/api/me', { cookie })).status).toBe(200);
  });

  it('sign-out ends the session and clears the cookies', async () => {
    const { res } = await register('a@b.co');
    const cookie = sessionCookieOf(res.cookies);
    const out = await call('/api/auth/logout', { body: {}, cookie });
    expect(out.status).toBe(200);
    expect(out.cookies.join(' ')).toMatch(/pc_session=;.*Max-Age=0/);
    expect((await call('/api/me', { cookie })).status).toBe(401);
  });

  it('refuses mutating requests without the CSRF header or from a foreign origin', async () => {
    expect((await call('/api/auth/email/start', { body: { email: 'a@b.co' }, csrf: false })).status).toBe(403);
    expect(
      (await call('/api/auth/email/start', { body: { email: 'a@b.co' }, origin: 'https://evil.example' })).status,
    ).toBe(403);
  });

  it('returns 404 for unknown routes and 405 for wrong methods', async () => {
    expect((await call('/api/nope')).status).toBe(404);
    expect((await call('/api/me', { method: 'POST', body: {} })).status).toBe(405);
  });
});

describe('account safety', () => {
  const ANDROID_UA =
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

  /** Subjects of the emails "sent" (logged in development) to `to`. */
  const subjectsSentTo = (to: string) =>
    vi
      .mocked(console.log)
      .mock.calls.map((c) => String(c[0]))
      .filter((m) => m.startsWith(`[dev email] to=${to} `))
      .map((m) => /subject="([^"]*)"/.exec(m)?.[1]);

  async function signIn(credId: string) {
    const opts = await call('/api/auth/login/options', { body: {} });
    verifyAuth.mockResolvedValueOnce({ verified: true, authenticationInfo: { newCounter: 1 } } as never);
    const res = await call('/api/auth/login/verify', {
      body: { response: fakeResponse(opts.body.options.challenge, credId) },
    });
    return res;
  }

  async function addPasskey(cookie: string | undefined, credId: string, ua = ANDROID_UA) {
    const opts = await call('/api/auth/passkeys/options', { body: {}, cookie });
    mockRegistrationSuccess(credId);
    return call('/api/auth/passkeys/verify', {
      body: { response: fakeResponse(opts.body.options.challenge, credId) },
      cookie,
      headers: { 'user-agent': ua },
    });
  }

  it('lists passkeys with label, added and last use, and counts other sessions', async () => {
    const { res } = await register('a@b.co', 'cred-1');
    const cookie = sessionCookieOf(res.cookies);
    expect((await addPasskey(cookie, 'cred-2')).status).toBe(200);
    now += 1000;
    const other = await signIn('cred-2');
    expect(other.status).toBe(200);

    const security = await call('/api/account/security', { cookie });
    expect(security.status).toBe(200);
    expect(security.body.otherSessions).toBe(1);
    expect(security.body.passkeys).toEqual([
      { id: 'cred-1', label: null, createdAt: expect.any(Number), lastUsedAt: null },
      { id: 'cred-2', label: 'Chrome on Android', createdAt: expect.any(Number), lastUsedAt: now },
    ]);
  });

  it('requires a session for the new routes', async () => {
    expect((await call('/api/account/security')).status).toBe(401);
    expect((await call('/api/account/passkeys/remove', { body: { id: 'x' } })).status).toBe(401);
    expect((await call('/api/account/sessions/end-others', { body: {} })).status).toBe(401);
  });

  it('removes a passkey so it can no longer sign in, but keeps the last one', async () => {
    const { res } = await register('a@b.co', 'cred-1');
    const cookie = sessionCookieOf(res.cookies);
    await addPasskey(cookie, 'cred-2');

    expect((await call('/api/account/passkeys/remove', { body: { id: 'cred-2' }, cookie })).status).toBe(200);
    expect((await signIn('cred-2')).status).toBe(401);

    const last = await call('/api/account/passkeys/remove', { body: { id: 'cred-1' }, cookie });
    expect(last.status).toBe(409);
    expect(last.body.error).toBe('last_passkey');
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM credentials WHERE id = 'cred-1'").first()).toEqual({ n: 1 });
  });

  it("cannot remove another account's passkey, and does not reveal it exists", async () => {
    const a = await register('a@b.co', 'cred-a');
    await addPasskey(sessionCookieOf(a.res.cookies), 'cred-a2');
    const b = await register('b@b.co', 'cred-b');
    const res = await call('/api/account/passkeys/remove', { body: { id: 'cred-a2' }, cookie: sessionCookieOf(b.res.cookies) });
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('not_found');
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM credentials WHERE id = 'cred-a2'").first()).toEqual({ n: 1 });
  });

  it('signs out other devices and keeps this one', async () => {
    const { res } = await register('a@b.co', 'cred-1');
    const here = sessionCookieOf(res.cookies);
    const phone = sessionCookieOf((await signIn('cred-1')).cookies);
    const laptop = sessionCookieOf((await signIn('cred-1')).cookies);
    const other = await register('b@b.co', 'cred-b');

    const ended = await call('/api/account/sessions/end-others', { body: {}, cookie: here });
    expect(ended.body).toEqual({ ended: 2 });
    expect((await call('/api/me', { cookie: here })).status).toBe(200);
    expect((await call('/api/me', { cookie: phone })).status).toBe(401);
    expect((await call('/api/me', { cookie: laptop })).status).toBe(401);
    // Other accounts are untouched.
    expect((await call('/api/me', { cookie: sessionCookieOf(other.res.cookies) })).status).toBe(200);
  });

  it('recovery on an existing account signs out every other device and sends an alert', async () => {
    const first = await register('a@b.co', 'cred-1');
    const oldDevice = sessionCookieOf(first.res.cookies);
    expect(subjectsSentTo('a@b.co').some((s) => s?.includes('recovered'))).toBe(false);

    const recovered = await register('a@b.co', 'cred-new');
    expect(recovered.res.status).toBe(200);
    expect((await call('/api/me', { cookie: oldDevice })).status).toBe(401);
    expect((await call('/api/me', { cookie: sessionCookieOf(recovered.res.cookies) })).status).toBe(200);
    expect(subjectsSentTo('a@b.co')).toContain('Your Priority Calendar account was recovered with an email code');
  });

  it('alerts when a passkey is added or an agent token created, but not on sign-in', async () => {
    const { res } = await register('a@b.co', 'cred-1');
    const cookie = sessionCookieOf(res.cookies);
    const before = subjectsSentTo('a@b.co').length;

    await signIn('cred-1');
    expect(subjectsSentTo('a@b.co')).toHaveLength(before);

    await addPasskey(cookie, 'cred-2');
    expect(subjectsSentTo('a@b.co')).toContain('A passkey was added to your Priority Calendar account');

    const token = await call('/api/agent-tokens', { body: { name: 'Laptop', scope: 'write' }, cookie });
    expect(token.status).toBe(201);
    expect(subjectsSentTo('a@b.co')).toContain('An agent access token was created for your Priority Calendar account');
    const tokenMail = vi
      .mocked(console.log)
      .mock.calls.map((c) => String(c[0]))
      .find((m) => m.includes('agent access token named'));
    expect(tokenMail).toContain('"Laptop" with read and write access');
  });

  it('still completes the action when the alert cannot be sent', async () => {
    const { res } = await register('a@b.co', 'cred-1');
    const cookie = sessionCookieOf(res.cookies);
    env.SMTP2GO_API_KEY = 'key';
    const failingFetch = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('provider down'));
    const added = await addPasskey(cookie, 'cred-2');
    expect(added.status).toBe(200);
    expect(failingFetch).toHaveBeenCalled();
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM credentials WHERE id = 'cred-2'").first()).toEqual({ n: 1 });
    expect(console.error).toHaveBeenCalledWith('failed to send security alert', expect.any(Error));
  });
});

describe('invite-only sign-ups', () => {
  const codeEmailsTo = (to: string) =>
    vi
      .mocked(console.log)
      .mock.calls.map((c) => String(c[0]))
      .filter((m) => m.startsWith(`[dev email] to=${to} `) && m.includes('Your Priority Calendar code')).length;

  it('lets a listed address create an account', async () => {
    env.SIGNUP_ALLOWLIST = 'Owner@Example.com, friend@example.org';
    const { res } = await register('owner@example.com', 'cred-owner');
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('owner@example.com');
  });

  it('sends no code to a new unlisted address, with the same response', async () => {
    env.SIGNUP_ALLOWLIST = 'owner@example.com';
    const listed = await call('/api/auth/email/start', { body: { email: 'owner@example.com' } });
    const unlisted = await call('/api/auth/email/start', { body: { email: 'stranger@example.com' } });
    expect(unlisted.status).toBe(listed.status);
    expect(unlisted.body).toEqual(listed.body);
    expect(codeEmailsTo('owner@example.com')).toBe(1);
    expect(codeEmailsTo('stranger@example.com')).toBe(0);
  });

  it('refuses to create an account for an unlisted address even with a valid enrollment', async () => {
    // Enrollment obtained while sign-ups were open, then the list was set.
    const enrollToken = await verifiedEnrollToken('stranger@example.com');
    env.SIGNUP_ALLOWLIST = 'owner@example.com';
    const opts = await call('/api/auth/register/options', { body: { enrollToken } });
    expect(opts.status).toBe(400);
    expect(opts.body.error).toBe('invalid_enrollment');
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE email = 'stranger@example.com'").first()).toEqual({ n: 0 });
  });

  it('refuses at the final registration step too', async () => {
    const enrollToken = await verifiedEnrollToken('stranger@example.com');
    const opts = await call('/api/auth/register/options', { body: { enrollToken } });
    env.SIGNUP_ALLOWLIST = 'owner@example.com';
    mockRegistrationSuccess('cred-stranger');
    const res = await call('/api/auth/register/verify', {
      body: { enrollToken, response: fakeResponse(opts.body.options.challenge, 'cred-stranger') },
    });
    expect(res.status).toBe(400);
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE email = 'stranger@example.com'").first()).toEqual({ n: 0 });
  });

  it('lets an existing account recover even when it is not on the list', async () => {
    await register('early@example.com', 'cred-early');
    env.SIGNUP_ALLOWLIST = 'owner@example.com';
    const recovered = await register('early@example.com', 'cred-early-2');
    expect(recovered.res.status).toBe(200);
    expect(codeEmailsTo('early@example.com')).toBe(2);
  });

  it('is open when no list is configured', async () => {
    delete env.SIGNUP_ALLOWLIST;
    const { res } = await register('anyone@example.com', 'cred-any');
    expect(res.status).toBe(200);
  });
});
