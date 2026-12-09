import type { Env } from './types';

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
}

const SMTP2GO_ENDPOINT = 'https://api.smtp2go.com/v3/email/send';

/**
 * Sends one email through SMTP2GO's HTTP API. Without an API key (local development) the
 * message is logged instead so one-time codes can be read from the console.
 */
export async function sendEmail(
  env: Pick<Env, 'SMTP2GO_API_KEY' | 'EMAIL_FROM'>,
  message: OutgoingEmail,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  if (!env.SMTP2GO_API_KEY) {
    console.log(`[dev email] to=${message.to} subject="${message.subject}"\n${message.text}`);
    return;
  }
  const response = await fetchImpl(SMTP2GO_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Smtp2go-Api-Key': env.SMTP2GO_API_KEY },
    body: JSON.stringify({
      sender: env.EMAIL_FROM,
      to: [message.to],
      subject: message.subject,
      text_body: message.text,
    }),
  });
  if (!response.ok) {
    throw new Error(`SMTP2GO responded with ${response.status}`);
  }
}
