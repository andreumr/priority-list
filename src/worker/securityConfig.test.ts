// @vitest-environment node
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { handleApi } from './router';
import { createTestDb } from './testing';

const read = (path: string) => readFileSync(path, 'utf8');

describe('security headers', () => {
  it('allows exactly the inline theme script by its hash', () => {
    const scripts = [...read('index.html').matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    expect(scripts).toHaveLength(1);
    const hash = createHash('sha256').update(scripts[0]).digest('base64');
    expect(read('public/_headers')).toContain(`'sha256-${hash}'`);
  });

  it('sets the expected headers for every path', () => {
    const headers = read('public/_headers');
    expect(headers).toMatch(/^\/\*$/m);
    for (const name of [
      'Content-Security-Policy',
      'Strict-Transport-Security',
      'X-Content-Type-Options: nosniff',
      'Referrer-Policy: strict-origin-when-cross-origin',
      'Permissions-Policy',
    ]) {
      expect(headers).toContain(name);
    }
    expect(headers).toContain("frame-ancestors 'none'");
    expect(headers).not.toContain('unsafe-inline');
  });
});

describe('production origins', () => {
  const config = JSON.parse(read('wrangler.jsonc')) as { vars: { ALLOWED_ORIGINS: string; EMAIL_FROM: string } };

  it('trusts only the production origin', () => {
    expect(config.vars.ALLOWED_ORIGINS).toBe('https://prioritycalendar.andreumoran.dev');
  });

  it('refuses a localhost origin with the production configuration', async () => {
    const env = { DB: createTestDb(), ASSETS: {} as Fetcher, ...config.vars };
    const response = await handleApi(
      new Request('https://prioritycalendar.andreumoran.dev/api/auth/logout', {
        method: 'POST',
        headers: { origin: 'http://localhost:5173', 'x-requested-with': 'priority-calendar' },
      }),
      env,
    );
    expect(response.status).toBe(403);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });
});
