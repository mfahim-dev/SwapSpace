import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { z } from "zod";
import { env } from "../config/env.js";
import type { Mailer } from "../lib/mailer.js";
import { tooMany } from "../middleware/rateLimit.js";
import { createMobileOtpService } from "../services/mobileOtp.service.js";
import { parseInput } from "../utils/validation.js";

const sendOtpSchema = z
  .object({
    email: z.string().trim().email("Enter a valid email address"),
    displayName: z.string().trim().max(80).optional(),
  })
  .strict();

const verifyOtpSchema = z
  .object({
    email: z.string().trim().email("Enter a valid email address"),
    code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code"),
    challengeToken: z.string().trim().min(10, "Verification session is missing — tap Resend"),
  })
  .strict();

interface MobileOtpRouterOptions {
  allowedEmailDomains: readonly string[];
  getMailerFn?: () => Mailer | null;
  enforceCooldown?: boolean;
}

// Public endpoints for mobile app campus email verification via SwapSpace's Brevo mailer.
// Strictly rate-limited per IP and per email (45s cooldown) and restricted to allowedEmailDomains.
export function createMobileOtpRouter({
  allowedEmailDomains,
  getMailerFn,
  enforceCooldown,
}: MobileOtpRouterOptions) {
  const router = Router();
  const service = createMobileOtpService({
    allowedEmailDomains,
    getMailerFn,
    enforceCooldown,
  });

  const otpLimiter = rateLimit({
    windowMs: 15 * 60_000, // 15 minutes
    limit: 20, // generous for a campus Wi-Fi NAT while blocking automated abuse
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: () => env.NODE_ENV === "test",
    keyGenerator: (req) => `otp-ip:${ipKeyGenerator(req.ip ?? "unknown")}`,
    handler: (_req, res) => {
      res.status(429).json(tooMany("Too many verification requests. Please wait a few minutes and try again."));
    },
  });

  router.post("/send", otpLimiter, async (req, res, next) => {
    try {
      const body = parseInput(sendOtpSchema, req.body);
      const result = await service.sendCode(body.email, body.displayName);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post("/verify", otpLimiter, (req, res, next) => {
    try {
      const body = parseInput(verifyOtpSchema, req.body);
      const result = service.verifyCode(body.email, body.code, body.challengeToken);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
