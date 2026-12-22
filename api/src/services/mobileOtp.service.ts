import crypto from "node:crypto";
import { env } from "../config/env.js";
import { isAllowedEmail } from "../lib/auth/emailDomain.js";
import { getMailer, type Mailer } from "../lib/mailer.js";
import { AppError } from "../utils/AppError.js";
import { escapeHtml, type RenderedEmail } from "./notificationRules.js";

// Stateless HMAC-signed 6-digit verification codes for the Flutter mobile app.
// Reuses SwapSpace's live Brevo mailer and clean card email styling without needing
// any Postgres schema changes or Firebase Blaze / Cloud Functions.

const OTP_TTL_MS = 10 * 60_000; // 10 minutes
const OTP_COOLDOWN_MS = 45_000; // 45 seconds between resends per email
const MAX_VERIFY_ATTEMPTS = 5;
const MAX_TRACKED_ENTRIES = 2_000;

interface ChallengePayload {
  cid: string;
  email: string;
  exp: number;
}

interface AttemptEntry {
  attempts: number;
  expiresAt: number;
}

export interface MobileOtpServiceOptions {
  allowedEmailDomains: readonly string[];
  getMailerFn?: () => Mailer | null;
  secret?: string;
  enforceCooldown?: boolean;
  now?: () => number;
}

export interface SendMobileOtpResult {
  challengeToken: string;
  expiresInSeconds: number;
  retryAfterSeconds: number;
}

export interface VerifyMobileOtpResult {
  verified: true;
  email: string;
}

// Fallback random key for local dev / tests when no server secret env var is set.
const processFallbackSecret = crypto.randomBytes(32).toString("hex");

function deriveSigningSecret(explicit?: string): Buffer {
  const source =
    explicit ??
    process.env.MOBILE_OTP_SECRET ??
    env.BREVO_API_KEY ??
    env.SUPABASE_SECRET_KEY ??
    processFallbackSecret;
  return crypto.createHash("sha256").update(`swapspace-mobile-otp:${source}`).digest();
}

export function renderMobileOtpEmail(code: string, displayName?: string | null): RenderedEmail {
  const cleanName = displayName?.trim();
  const greeting = cleanName ? `Hi ${cleanName},` : "Hi there,";
  const subject = `${code} is your SwapSpace verification code`;

  const text = [
    greeting,
    "",
    "Enter this 6-digit code in the SwapSpace app to verify your campus email:",
    "",
    code,
    "",
    "This code expires in 10 minutes. If you didn't request this, you can safely ignore this email.",
    "",
    "— SwapSpace",
  ].join("\n");

  const html = `<!doctype html>
<html lang="en"><body style="margin:0;padding:24px;background:#f4f5f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:20px;padding:28px">
<p style="margin:0 0 20px;font-size:15px;font-weight:600;color:#1f35ff">SwapSpace</p>
<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#14161c">${escapeHtml(greeting)}</p>
<p style="margin:0 0 20px;font-size:16px;line-height:1.5;color:#14161c">Enter this 6-digit code in the SwapSpace app to verify your campus email:</p>
<div style="margin:0 0 20px;padding:18px 16px;background:#f4f5f8;border:1px solid #e2e5ed;border-radius:14px;text-align:center;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#14161c">${escapeHtml(code)}</div>
<p style="margin:0;font-size:13px;line-height:1.5;color:#5b606d">This code expires in 10 minutes. If you didn't sign up for SwapSpace, you can safely ignore this email.</p>
</div>
<p style="max-width:520px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#5b606d;text-align:center">SwapSpace — Campus resource &amp; skill exchange</p>
</body></html>`;

  return { subject, text, html };
}

export function createMobileOtpService({
  allowedEmailDomains,
  getMailerFn = getMailer,
  secret,
  enforceCooldown = env.NODE_ENV !== "test",
  now = () => Date.now(),
}: MobileOtpServiceOptions) {
  const signingKey = deriveSigningSecret(secret);
  const cooldownByEmail = new Map<string, number>();
  const attemptsByChallenge = new Map<string, AttemptEntry>();
  const usedChallenges = new Map<string, number>();

  function pruneMaps(currentTime: number): void {
    if (cooldownByEmail.size > MAX_TRACKED_ENTRIES) {
      for (const [key, until] of cooldownByEmail) {
        if (until <= currentTime) cooldownByEmail.delete(key);
      }
    }
    if (attemptsByChallenge.size > MAX_TRACKED_ENTRIES) {
      for (const [key, entry] of attemptsByChallenge) {
        if (entry.expiresAt <= currentTime) attemptsByChallenge.delete(key);
      }
    }
    if (usedChallenges.size > MAX_TRACKED_ENTRIES) {
      for (const [key, expiresAt] of usedChallenges) {
        if (expiresAt <= currentTime) usedChallenges.delete(key);
      }
    }
  }

  function sign(payloadB64: string, code: string): Buffer {
    return crypto.createHmac("sha256", signingKey).update(`${payloadB64}.${code}`).digest();
  }

  async function sendCode(email: string, displayName?: string | null): Promise<SendMobileOtpResult> {
    const normalizedEmail = email.trim().toLowerCase();
    if (!isAllowedEmail(normalizedEmail, allowedEmailDomains)) {
      const domainList = allowedEmailDomains.map((d) => `@${d}`).join(" or ");
      throw new AppError(
        403,
        "EMAIL_DOMAIN_NOT_ALLOWED",
        `Use your campus email (${domainList}) to verify your SwapSpace account.`,
      );
    }

    const currentTime = now();
    pruneMaps(currentTime);

    if (enforceCooldown) {
      const blockedUntil = cooldownByEmail.get(normalizedEmail);
      if (blockedUntil && blockedUntil > currentTime) {
        const retryAfterSeconds = Math.max(1, Math.ceil((blockedUntil - currentTime) / 1000));
        throw new AppError(
          429,
          "OTP_COOLDOWN",
          `Please wait ${retryAfterSeconds} seconds before requesting another code.`,
          { retryAfterSeconds },
        );
      }
    }

    const mailer = getMailerFn();
    if (!mailer) {
      throw new AppError(
        503,
        "EMAIL_NOT_CONFIGURED",
        "Verification emails are temporarily unavailable. Please try again shortly.",
      );
    }

    const code = String(crypto.randomInt(100_000, 1_000_000));
    const expiresAt = currentTime + OTP_TTL_MS;
    const payload: ChallengePayload = {
      cid: crypto.randomUUID(),
      email: normalizedEmail,
      exp: expiresAt,
    };
    const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    const macB64 = sign(payloadB64, code).toString("base64url");
    const challengeToken = `${payloadB64}.${macB64}`;

    const rendered = renderMobileOtpEmail(code, displayName);
    await mailer.send({
      to: { email: normalizedEmail, name: displayName?.trim() || undefined },
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      tag: "mobile-email-otp",
    });

    if (enforceCooldown) {
      cooldownByEmail.set(normalizedEmail, currentTime + OTP_COOLDOWN_MS);
    }

    return {
      challengeToken,
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      retryAfterSeconds: Math.floor(OTP_COOLDOWN_MS / 1000),
    };
  }

  function verifyCode(email: string, code: string, challengeToken: string): VerifyMobileOtpResult {
    const normalizedEmail = email.trim().toLowerCase();
    const cleanCode = code.trim();
    const parts = challengeToken.split(".");
    const payloadB64 = parts[0];
    const macB64 = parts[1];
    if (parts.length !== 2 || !payloadB64 || !macB64) {
      throw new AppError(400, "INVALID_OTP", "That code is invalid. Request a new code and try again.");
    }

    let payload: ChallengePayload;
    try {
      const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as Partial<ChallengePayload>;
      if (
        typeof parsed.cid !== "string" ||
        typeof parsed.email !== "string" ||
        typeof parsed.exp !== "number"
      ) {
        throw new Error("bad payload");
      }
      payload = { cid: parsed.cid, email: parsed.email, exp: parsed.exp };
    } catch {
      throw new AppError(400, "INVALID_OTP", "That code is invalid. Request a new code and try again.");
    }

    const currentTime = now();
    pruneMaps(currentTime);

    if (payload.email !== normalizedEmail) {
      throw new AppError(400, "INVALID_OTP", "That code doesn't match this email address.");
    }

    if (usedChallenges.has(payload.cid)) {
      throw new AppError(400, "OTP_ALREADY_USED", "This code was already used. Request a new code if needed.");
    }

    if (currentTime > payload.exp) {
      throw new AppError(400, "OTP_EXPIRED", "This code has expired. Tap Resend to get a fresh 6-digit code.");
    }

    const tracked = attemptsByChallenge.get(payload.cid);
    if (tracked && tracked.attempts >= MAX_VERIFY_ATTEMPTS) {
      throw new AppError(
        429,
        "OTP_TOO_MANY_ATTEMPTS",
        "Too many wrong tries for this code. Tap Resend to get a new 6-digit code.",
      );
    }

    const expectedMac = sign(payloadB64, cleanCode);
    const providedMac = Buffer.from(macB64, "base64url");
    const valid =
      providedMac.length === expectedMac.length && crypto.timingSafeEqual(providedMac, expectedMac);

    if (!valid) {
      const nextAttempts = (tracked?.attempts ?? 0) + 1;
      attemptsByChallenge.set(payload.cid, { attempts: nextAttempts, expiresAt: payload.exp });
      if (nextAttempts >= MAX_VERIFY_ATTEMPTS) {
        throw new AppError(
          429,
          "OTP_TOO_MANY_ATTEMPTS",
          "Too many wrong tries for this code. Tap Resend to get a new 6-digit code.",
        );
      }
      const remaining = MAX_VERIFY_ATTEMPTS - nextAttempts;
      throw new AppError(
        400,
        "INVALID_OTP",
        `That 6-digit code is incorrect (${remaining} ${remaining === 1 ? "try" : "tries"} left).`,
      );
    }

    attemptsByChallenge.delete(payload.cid);
    usedChallenges.set(payload.cid, payload.exp);
    return { verified: true, email: normalizedEmail };
  }

  return { sendCode, verifyCode };
}
