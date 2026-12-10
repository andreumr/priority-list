// @vitest-environment node
import { CODE_TTL_MS, EMAIL_DAILY_LIMIT, FAILED_CODE_LIMIT, MAX_CODE_ATTEMPTS, issueCode, normalizeEmail, verifyCode } from './codes';
import { sendEmail } from './email';
import { createTestDb } from './testing';
import type { Env } from './types';

function makeEnv(overrides: Partial<Env> = {}): Env {
  return {
    DB: createTestDb(),
    ASSETS: {} as Fetcher,
    ALLOWED_ORIGINS: 'http://localhost:8787',
    EMAIL_FROM: 'Priority Calendar <no-reply@example.dev>',
    ...overrides,
  };
}

/** Captures the emailed code from the dev console fallback. */
function captureCode(): { read: () => string } {
  let last = '';
  vi.spyOn(console, 'log').mockImplementation((msg: string) => {
    const m = /code is (\d{6})/.exec(String(msg));
    if (m) last = m[1];
  });
  return { read: () => last };
}

afterEach(() => vi.restoreAllMocks());

describe('normalizeEmail', () => {
  it('trims, lowercases and rejects malformed addresses', () => {
    expect(normalizeEmail('  Anna@Example.COM ')).toBe('anna@example.com');
    expect(normalizeEmail('nope')).toBeNull();
    expect(normalizeEmail(42)).toBeNull();
  });
});

describe('email codes', () => {
  const now = 1_000_000;

  it('accepts the right code once and refuses reuse', async () => {
    const env = makeEnv();
    const cap = captureCode();
    expect(await issueCode(env, 'a@b.co', '1.1.1.1', now)).toBe(true);
    const code = cap.read();
    expect(code).toMatch(/^\d{6}$/);
    expect(await verifyCode(env.DB, 'a@b.co', code, now + 1000)).toBe(true);
    expect(await verifyCode(env.DB, 'a@b.co', code, now + 2000)).toBe(false);
  });

  it('rejects a wrong code', async () => {
    const env = makeEnv();
    const cap = captureCode();
    await issueCode(env, 'a@b.co', '1.1.1.1', now);
    const wrong = cap.read() === '000000' ? '000001' : '000000';
    expect(await verifyCode(env.DB, 'a@b.co', wrong, now + 1000)).toBe(false);
  });

  it('rejects an expired code', async () => {
    const env = makeEnv();
    const cap = captureCode();
    await issueCode(env, 'a@b.co', '1.1.1.1', now);
    expect(await verifyCode(env.DB, 'a@b.co', cap.read(), now + CODE_TTL_MS + 1)).toBe(false);
  });

  it('locks the code after too many wrong attempts, even for the right code', async () => {
    const env = makeEnv();
    const cap = captureCode();
    await issueCode(env, 'a@b.co', '1.1.1.1', now);
    const right = cap.read();
    const wrong = right === '000000' ? '000001' : '000000';
    for (let i = 0; i < MAX_CODE_ATTEMPTS; i += 1) {
      expect(await verifyCode(env.DB, 'a@b.co', wrong, now + i)).toBe(false);
    }
    expect(await verifyCode(env.DB, 'a@b.co', right, now + 100)).toBe(false);
  });

  it('a new code replaces the old one', async () => {
    const env = makeEnv();
    const cap = captureCode();
    await issueCode(env, 'a@b.co', '1.1.1.1', now);
    const first = cap.read();
    await issueCode(env, 'a@b.co', '1.1.1.1', now + 1);
    const second = cap.read();
    if (first !== second) expect(await verifyCode(env.DB, 'a@b.co', first, now + 2)).toBe(false);
    expect(await verifyCode(env.DB, 'a@b.co', second, now + 3)).toBe(true);
  });

  it('rate limits per address and per IP without emailing', async () => {
    const env = makeEnv();
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    for (let i = 0; i < 5; i += 1) expect(await issueCode(env, 'a@b.co', `9.9.9.${i}`, now)).toBe(true);
    const sent = spy.mock.calls.length;
    expect(await issueCode(env, 'a@b.co', '9.9.9.9', now)).toBe(false);
    expect(spy.mock.calls.length).toBe(sent);

    const env2 = makeEnv();
    for (let i = 0; i < 20; i += 1) expect(await issueCode(env2, `u${i}@b.co`, '2.2.2.2', now)).toBe(true);
    expect(await issueCode(env2, 'late@b.co', '2.2.2.2', now)).toBe(false);
  });

  it('allows again after the rate-limit window passes', async () => {
    const env = makeEnv();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    for (let i = 0; i < 5; i += 1) await issueCode(env, 'a@b.co', '3.3.3.3', now);
    expect(await issueCode(env, 'a@b.co', '3.3.3.3', now)).toBe(false);
    expect(await issueCode(env, 'a@b.co', '3.3.3.3', now + 60 * 60 * 1000 + 1)).toBe(true);
  });

  it('refuses every code for an address after too many wrong codes across codes, for 24 hours', async () => {
    const env = makeEnv();
    const cap = captureCode();
    const hour = 60 * 60 * 1000;
    let t = now;
    for (let failed = 0; failed < FAILED_CODE_LIMIT; ) {
      await issueCode(env, 'a@b.co', '4.4.4.4', t);
      const wrong = cap.read() === '000000' ? '000001' : '000000';
      for (let i = 0; i < MAX_CODE_ATTEMPTS && failed < FAILED_CODE_LIMIT; i += 1, failed += 1) {
        expect(await verifyCode(env.DB, 'a@b.co', wrong, (t += 1))).toBe(false);
      }
    }
    // A fresh, correct code is refused the same way as a wrong one.
    await issueCode(env, 'a@b.co', '4.4.4.4', (t += hour));
    expect(await verifyCode(env.DB, 'a@b.co', cap.read(), (t += 1))).toBe(false);

    // Once the 24-hour window has passed, a new code works again.
    await issueCode(env, 'a@b.co', '4.4.4.4', now + 24 * hour + 1);
    expect(await verifyCode(env.DB, 'a@b.co', cap.read(), now + 24 * hour + 2)).toBe(true);
  });

  it('sends at most the daily number of codes per address, silently', async () => {
    const env = makeEnv();
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const hour = 60 * 60 * 1000;
    for (let i = 0; i < EMAIL_DAILY_LIMIT; i += 1) {
      const at = now + Math.floor(i / 5) * (hour + 1);
      expect(await issueCode(env, 'a@b.co', `5.5.5.${i}`, at)).toBe(true);
    }
    const sent = spy.mock.calls.length;
    expect(await issueCode(env, 'a@b.co', '5.5.5.99', now + 2 * (hour + 1))).toBe(false);
    expect(spy.mock.calls.length).toBe(sent);
    expect(await issueCode(env, 'a@b.co', '5.5.5.98', now + 24 * hour + 1)).toBe(true);
  });
});

describe('sendEmail (SMTP2GO)', () => {
  const message = { to: 'a@b.co', subject: 'S', text: 'T' };

  it('posts to the SMTP2GO API with the key header and expected body', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    await sendEmail(
      { SMTP2GO_API_KEY: 'api-key', EMAIL_FROM: 'Cal <no-reply@x.dev>' },
      message,
      fetchImpl as unknown as typeof fetch,
    );
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.smtp2go.com/v3/email/send');
    expect(init.headers['X-Smtp2go-Api-Key']).toBe('api-key');
    expect(JSON.parse(init.body)).toEqual({
      sender: 'Cal <no-reply@x.dev>',
      to: ['a@b.co'],
      subject: 'S',
      text_body: 'T',
    });
  });

  it('throws when SMTP2GO rejects the request', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('no', { status: 401 }));
    await expect(
      sendEmail({ SMTP2GO_API_KEY: 'k', EMAIL_FROM: 'x' }, message, fetchImpl as unknown as typeof fetch),
    ).rejects.toThrow(/401/);
  });

  it('logs instead of sending when no API key is configured', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const fetchImpl = vi.fn();
    await sendEmail({ EMAIL_FROM: 'x' }, message, fetchImpl as unknown as typeof fetch);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalled();
  });
});
