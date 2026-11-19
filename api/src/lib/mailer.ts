import { env } from "../config/env.js";

// A tiny client for Brevo's transactional email API (https://api.brevo.com/v3/smtp/email).
// Plain fetch, so no extra dependency. The API key stays on the server (api/.env).

export interface EmailMessage {
  to: { email: string; name?: string };
  subject: string;
  text: string;
  html: string;
  tag: string; // groups emails in Brevo's statistics, e.g. "exchange-requested"
}

export interface Mailer {
  send(message: EmailMessage): Promise<void>;
}

const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

export function createBrevoMailer(apiKey: string, from: { email: string; name: string }): Mailer {
  return {
    async send(message) {
      const res = await fetch(BREVO_URL, {
        method: "POST",
        headers: { "api-key": apiKey, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({
          sender: from,
          to: [message.to],
          subject: message.subject,
          textContent: message.text,
          htmlContent: message.html,
          tags: [message.tag],
        }),
        // Never let a slow email service hold a request open for long.
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        // Brevo's error body names the problem ("sender not verified"...); it contains no secrets.
        const body = await res.text().catch(() => "");
        throw new Error(`Brevo answered ${res.status}: ${body.slice(0, 200)}`);
      }
    },
  };
}

// null = emails are switched off (no key or no sender configured).
let configured: Mailer | null | undefined;

export function getMailer(): Mailer | null {
  if (configured === undefined) {
    configured =
      env.BREVO_API_KEY && env.EMAIL_FROM_ADDRESS
        ? createBrevoMailer(env.BREVO_API_KEY, { email: env.EMAIL_FROM_ADDRESS, name: env.EMAIL_FROM_NAME })
        : null;
  }
  return configured;
}
