// @vitest-environment node
import { canCreateAccount } from './signup';

describe('canCreateAccount', () => {
  it('is open when no allowlist is configured', () => {
    expect(canCreateAccount({}, 'anyone@example.com')).toBe(true);
    expect(canCreateAccount({ SIGNUP_ALLOWLIST: '  ' }, 'anyone@example.com')).toBe(true);
  });

  it('allows only listed addresses, ignoring case, spaces and separators', () => {
    const env = { SIGNUP_ALLOWLIST: ' Owner@Example.com,\nfriend@example.org ' };
    expect(canCreateAccount(env, 'owner@example.com')).toBe(true);
    expect(canCreateAccount(env, 'FRIEND@example.org')).toBe(true);
    expect(canCreateAccount(env, 'stranger@example.com')).toBe(false);
    expect(canCreateAccount(env, 'not-an-email')).toBe(false);
  });
});
