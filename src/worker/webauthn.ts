import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import type {
  AuthenticationResponseJSON,
  AuthenticatorTransport,
  RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { base64UrlToBytes, bytesToBase64Url, sha256Hex } from './crypto';
import type { RpContext } from './origin';

const RP_NAME = 'Priority Calendar';
export const CHALLENGE_TTL_MS = 5 * 60 * 1000;

const encoder = new TextEncoder();

/** Reads the challenge the browser signed out of a WebAuthn response. */
export function challengeFromResponse(response: {
  response?: { clientDataJSON?: unknown };
}): string | null {
  const raw = response?.response?.clientDataJSON;
  if (typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(new TextDecoder().decode(base64UrlToBytes(raw))) as { challenge?: unknown };
    return typeof parsed.challenge === 'string' ? parsed.challenge : null;
  } catch {
    return null;
  }
}

async function takeChallenge(
  db: D1Database,
  key: string,
  kind: 'reg' | 'auth',
  now: number,
): Promise<{ email: string | null; user_id: string | null; data: string | null } | null> {
  const row = await db
    .prepare('SELECT email, user_id, data, expires_at FROM challenges WHERE key = ? AND kind = ?')
    .bind(key, kind)
    .first<{ email: string | null; user_id: string | null; data: string | null; expires_at: number }>();
  // Single use: consumed whether or not verification later succeeds.
  await db.prepare('DELETE FROM challenges WHERE key = ?').bind(key).run();
  if (!row || row.expires_at <= now) return null;
  return row;
}

/** Creates a short-lived, single-use enrollment token proving control of `email`. */
export async function createEnrollToken(db: D1Database, email: string, token: string, now: number): Promise<void> {
  await db
    .prepare('INSERT INTO challenges (key, kind, email, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256Hex(token), 'enroll', email, now + 10 * 60 * 1000)
    .run();
}

export async function readEnrollToken(
  db: D1Database,
  token: string,
  now: number,
): Promise<{ key: string; email: string } | null> {
  const key = await sha256Hex(token);
  const row = await db
    .prepare("SELECT email, expires_at FROM challenges WHERE key = ? AND kind = 'enroll'")
    .bind(key)
    .first<{ email: string; expires_at: number }>();
  if (!row || row.expires_at <= now) return null;
  return { key, email: row.email };
}

export async function beginRegistration(
  db: D1Database,
  rp: RpContext,
  target: { userId: string; email: string; enrollKey: string | null },
  now: number,
): Promise<unknown> {
  const existing = await db
    .prepare('SELECT id, transports FROM credentials WHERE user_id = ?')
    .bind(target.userId)
    .all<{ id: string; transports: string | null }>();
  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: rp.rpID,
    userName: target.email,
    userID: encoder.encode(target.userId),
    attestationType: 'none',
    excludeCredentials: existing.results.map((c) => ({
      id: c.id,
      transports: c.transports ? (JSON.parse(c.transports) as AuthenticatorTransport[]) : undefined,
    })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
  });
  await db
    .prepare('INSERT INTO challenges (key, kind, email, user_id, data, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(options.challenge, 'reg', target.email, target.userId, target.enrollKey, now + CHALLENGE_TTL_MS)
    .run();
  return options;
}

export interface VerifiedRegistration {
  credentialId: string;
  publicKey: string;
  counter: number;
  transports: string | null;
  email: string;
  userId: string;
  enrollKey: string | null;
}

/**
 * Verifies a registration response against the stored single-use challenge. Returns null on
 * any failure (unknown/expired/reused challenge, bad attestation, wrong origin).
 */
export async function finishRegistration(
  db: D1Database,
  rp: RpContext,
  response: RegistrationResponseJSON,
  now: number,
): Promise<VerifiedRegistration | null> {
  const challenge = challengeFromResponse(response);
  if (!challenge) return null;
  const row = await takeChallenge(db, challenge, 'reg', now);
  if (!row || !row.email || !row.user_id) return null;
  try {
    const result = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.rpID,
    });
    if (!result.verified) return null;
    const { credential } = result.registrationInfo;
    return {
      credentialId: credential.id,
      publicKey: bytesToBase64Url(credential.publicKey),
      counter: credential.counter,
      transports: credential.transports ? JSON.stringify(credential.transports) : null,
      email: row.email,
      userId: row.user_id,
      enrollKey: row.data,
    };
  } catch {
    return null;
  }
}

export async function beginAuthentication(db: D1Database, rp: RpContext, now: number): Promise<unknown> {
  const options = await generateAuthenticationOptions({ rpID: rp.rpID, userVerification: 'preferred' });
  await db
    .prepare('INSERT INTO challenges (key, kind, expires_at) VALUES (?, ?, ?)')
    .bind(options.challenge, 'auth', now + CHALLENGE_TTL_MS)
    .run();
  return options;
}

/**
 * Verifies a passkey assertion. On success stores the new signature counter and returns the
 * owning user id; returns null on any failure so no session is created.
 */
export async function finishAuthentication(
  db: D1Database,
  rp: RpContext,
  response: AuthenticationResponseJSON,
  now: number,
): Promise<string | null> {
  const challenge = challengeFromResponse(response);
  if (!challenge || typeof response.id !== 'string') return null;
  const row = await takeChallenge(db, challenge, 'auth', now);
  if (!row) return null;
  const cred = await db
    .prepare('SELECT id, user_id, public_key, counter, transports FROM credentials WHERE id = ?')
    .bind(response.id)
    .first<{ id: string; user_id: string; public_key: string; counter: number; transports: string | null }>();
  if (!cred) return null;
  try {
    const result = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.rpID,
      credential: {
        id: cred.id,
        publicKey: base64UrlToBytes(cred.public_key),
        counter: cred.counter,
        transports: cred.transports ? (JSON.parse(cred.transports) as AuthenticatorTransport[]) : undefined,
      },
    });
    if (!result.verified) return null;
    await db
      .prepare('UPDATE credentials SET counter = ?, last_used_at = ? WHERE id = ?')
      .bind(result.authenticationInfo.newCounter, now, cred.id)
      .run();
    return cred.user_id;
  } catch {
    return null;
  }
}
