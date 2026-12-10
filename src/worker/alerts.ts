import { sendEmail } from './email';
import type { Env } from './types';

export type SecurityAlert =
  | { kind: 'passkey_added'; device: string | null }
  | { kind: 'account_recovered'; device: string | null }
  | { kind: 'token_created'; name: string; scope: 'read' | 'write' };

function compose(alert: SecurityAlert, email: string, when: string): { subject: string; text: string } {
  const device = (d: string | null) => (d ? ` (${d})` : '');
  switch (alert.kind) {
    case 'passkey_added':
      return {
        subject: 'A passkey was added to your Priority Calendar account',
        text:
          `A new passkey${device(alert.device)} was added to ${email} on ${when}.\n\n` +
          'If this was you, there is nothing to do.\n\n' +
          'If it was not: open Priority Calendar, go to Settings > Account, remove the passkey you do not ' +
          'recognise and choose "Sign out other devices". If you can no longer sign in, recover the account ' +
          'with an email code; that signs out every other device.',
      };
    case 'account_recovered':
      return {
        subject: 'Your Priority Calendar account was recovered with an email code',
        text:
          `Your account ${email} was recovered with an email code on ${when}. A new passkey` +
          `${device(alert.device)} was added and every other device was signed out.\n\n` +
          'If this was you, there is nothing to do.\n\n' +
          'If it was not, someone can read your email. Secure your email account first (change its password), ' +
          'then recover your Priority Calendar account with a new email code, which signs them out.',
      };
    case 'token_created':
      return {
        subject: 'An agent access token was created for your Priority Calendar account',
        text:
          `An agent access token named "${alert.name}" with ` +
          `${alert.scope === 'write' ? 'read and write' : 'read-only'} access was created for ${email} on ${when}.\n\n` +
          'If this was you, there is nothing to do.\n\n' +
          'If it was not: open Priority Calendar, go to Settings > Agent access and revoke it, then choose ' +
          '"Sign out other devices" in the Account section.',
      };
  }
}

/** Emails the account owner about a security-relevant change. Throws only if sending fails. */
export async function sendSecurityAlert(
  env: Pick<Env, 'SMTP2GO_API_KEY' | 'EMAIL_FROM'>,
  email: string,
  alert: SecurityAlert,
  now: number,
  fetchImpl?: typeof fetch,
): Promise<void> {
  const { subject, text } = compose(alert, email, new Date(now).toUTCString());
  await sendEmail(env, { to: email, subject, text }, fetchImpl);
}
