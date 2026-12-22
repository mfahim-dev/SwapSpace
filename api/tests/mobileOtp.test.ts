import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { EmailMessage, Mailer } from "../src/lib/mailer.js";
import { createMobileOtpService, renderMobileOtpEmail } from "../src/services/mobileOtp.service.js";

function createFakeMailer() {
  const sent: EmailMessage[] = [];
  const mailer: Mailer = {
    async send(message) {
      sent.push(message);
    },
  };
  return { mailer, sent };
}

describe("POST /api/v1/mobile-otp", () => {
  it("rejects non-campus email domains with 403", async () => {
    const { mailer, sent } = createFakeMailer();
    const app = createApp({
      allowedEmailDomains: ["cuiatd.edu.pk"],
      getMailerFn: () => mailer,
      supportEmail: null,
    });

    const res = await request(app)
      .post("/api/v1/mobile-otp/send")
      .send({ email: "student@gmail.com", displayName: "Ali" });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("EMAIL_DOMAIN_NOT_ALLOWED");
    expect(sent).toHaveLength(0);
  });

  it("sends a branded 6-digit email and verifies the code once", async () => {
    const { mailer, sent } = createFakeMailer();
    const app = createApp({
      allowedEmailDomains: ["cuiatd.edu.pk"],
      getMailerFn: () => mailer,
      supportEmail: null,
    });

    const sendRes = await request(app)
      .post("/api/v1/mobile-otp/send")
      .send({ email: "FA22-BCS-001@cuiatd.edu.pk", displayName: "Ayesha" });

    expect(sendRes.status).toBe(200);
    expect(sendRes.body.challengeToken).toEqual(expect.any(String));
    expect(sendRes.body.expiresInSeconds).toBe(600);
    expect(sent).toHaveLength(1);
    const firstEmail = sent[0]!;
    expect(firstEmail.to.email).toBe("fa22-bcs-001@cuiatd.edu.pk");
    expect(firstEmail.tag).toBe("mobile-email-otp");
    expect(firstEmail.html).toContain("SwapSpace");
    expect(firstEmail.html).toContain("Hi Ayesha,");

    const codeMatch = firstEmail.text.match(/\b(\d{6})\b/);
    expect(codeMatch?.[1]).toBeDefined();
    const code = codeMatch![1]!;

    // Wrong code fails with 400.
    const wrongCode = code === "000000" ? "111111" : "000000";
    const badRes = await request(app).post("/api/v1/mobile-otp/verify").send({
      email: "fa22-bcs-001@cuiatd.edu.pk",
      code: wrongCode,
      challengeToken: sendRes.body.challengeToken,
    });
    expect(badRes.status).toBe(400);
    expect(badRes.body.error.code).toBe("INVALID_OTP");

    // Correct code succeeds.
    const okRes = await request(app).post("/api/v1/mobile-otp/verify").send({
      email: "FA22-BCS-001@cuiatd.edu.pk",
      code,
      challengeToken: sendRes.body.challengeToken,
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body).toEqual({ verified: true, email: "fa22-bcs-001@cuiatd.edu.pk" });

    // Replaying the same challenge token is rejected.
    const replayRes = await request(app).post("/api/v1/mobile-otp/verify").send({
      email: "fa22-bcs-001@cuiatd.edu.pk",
      code,
      challengeToken: sendRes.body.challengeToken,
    });
    expect(replayRes.status).toBe(400);
    expect(replayRes.body.error.code).toBe("OTP_ALREADY_USED");
  });

  it("returns 503 when Brevo mailer is not configured", async () => {
    const app = createApp({
      allowedEmailDomains: ["cuiatd.edu.pk"],
      getMailerFn: () => null,
      supportEmail: null,
    });

    const res = await request(app)
      .post("/api/v1/mobile-otp/send")
      .send({ email: "fa22-bcs-001@cuiatd.edu.pk" });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("EMAIL_NOT_CONFIGURED");
  });

  it("enforces resend cooldown, expiry, and max attempts in the service", async () => {
    const { mailer, sent } = createFakeMailer();
    let clock = 1_700_000_000_000;
    const service = createMobileOtpService({
      allowedEmailDomains: ["cuiatd.edu.pk"],
      getMailerFn: () => mailer,
      secret: "test-secret",
      enforceCooldown: true,
      now: () => clock,
    });

    const first = await service.sendCode("fa22-bcs-010@cuiatd.edu.pk", "Fahim");
    await expect(service.sendCode("fa22-bcs-010@cuiatd.edu.pk")).rejects.toMatchObject({
      statusCode: 429,
      code: "OTP_COOLDOWN",
    });

    const realCode = sent[0]!.text.match(/\b(\d{6})\b/)![1]!;
    const wrongCode = realCode === "999999" ? "888888" : "999999";
    for (let i = 0; i < 4; i++) {
      expect(() =>
        service.verifyCode("fa22-bcs-010@cuiatd.edu.pk", wrongCode, first.challengeToken),
      ).toThrow(/incorrect/);
    }
    // 5th wrong try locks out the challenge.
    expect(() =>
      service.verifyCode("fa22-bcs-010@cuiatd.edu.pk", wrongCode, first.challengeToken),
    ).toThrow(/Too many wrong tries/);

    // Advance past cooldown and send a fresh challenge, then expire it.
    clock += 46_000;
    const second = await service.sendCode("fa22-bcs-010@cuiatd.edu.pk");
    const secondCode = sent[1]!.text.match(/\b(\d{6})\b/)![1]!;
    clock += 11 * 60_000;
    expect(() =>
      service.verifyCode("fa22-bcs-010@cuiatd.edu.pk", secondCode, second.challengeToken),
    ).toThrow(/expired/);
  });

  it("escapes HTML in displayName when rendering the branded OTP email", () => {
    const rendered = renderMobileOtpEmail("482910", "<script>alert(1)</script>");
    expect(rendered.subject).toBe("482910 is your SwapSpace verification code");
    expect(rendered.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(rendered.html).not.toContain("<script>");
  });
});
