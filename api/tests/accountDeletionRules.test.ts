import { describe, expect, it } from "vitest";
import { passwordTimestamp } from "../src/lib/auth/tokenVerifier.js";
import {
  anonymisedEmail,
  codeMatches,
  codeStillVerified,
  codeUsable,
  deletionCodeEmail,
  deletionDueAt,
  deletionScheduledEmail,
  DELETION_LIMITS,
  generateCode,
  hashCode,
  nextWindow,
  passwordRecent,
  sendBlock,
  type CodeRow,
} from "../src/services/accountDeletionRules.js";

const SARA = "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11";
const NOW = new Date("2026-11-23T10:00:00.000Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const MIN = 60_000;
const row = (over: Partial<CodeRow> = {}): CodeRow => ({
  sentAt: ago(5 * MIN),
  expiresAt: new Date(NOW.getTime() + 10 * MIN),
  attempts: 0,
  verifiedAt: null,
  windowStartedAt: ago(5 * MIN),
  sentInWindow: 1,
  ...over,
});

describe("the emailed code", () => {
  it("is always 6 digits, and only its hash (salted with the user id) is kept", () => {
    for (let i = 0; i < 50; i++) expect(generateCode()).toMatch(/^[0-9]{6}$/);
    const hash = hashCode(SARA, "012345");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain("012345");
    expect(hashCode("another-user", "012345")).not.toBe(hash);
    expect(codeMatches(SARA, "012345", hash)).toBe(true);
    expect(codeMatches(SARA, "012346", hash)).toBe(false);
  });

  it("can be resent after a minute, at most 5 times a day", () => {
    expect(sendBlock(null, NOW)).toBeNull();
    expect(sendBlock(row({ sentAt: ago(30_000) }), NOW)).toBe("CODE_RECENTLY_SENT");
    expect(sendBlock(row({ sentAt: ago(2 * MIN), sentInWindow: 4 }), NOW)).toBeNull();
    expect(sendBlock(row({ sentAt: ago(2 * MIN), sentInWindow: 5 }), NOW)).toBe("TOO_MANY_CODES");
    // A new day: the window starts again.
    expect(sendBlock(row({ sentAt: ago(25 * 60 * MIN), windowStartedAt: ago(25 * 60 * MIN), sentInWindow: 5 }), NOW)).toBeNull();
    expect(nextWindow(row({ sentInWindow: 2 }), NOW)).toEqual({ windowStartedAt: ago(5 * MIN), sentInWindow: 3 });
    expect(nextWindow(row({ windowStartedAt: ago(25 * 60 * MIN) }), NOW)).toEqual({ windowStartedAt: NOW, sentInWindow: 1 });
  });

  it("works for 15 minutes and 5 tries; once verified it stays good for 15 minutes", () => {
    expect(codeUsable(row(), NOW)).toBe(true);
    expect(codeUsable(row({ expiresAt: ago(1) }), NOW)).toBe(false);
    expect(codeUsable(row({ attempts: DELETION_LIMITS.maxAttempts }), NOW)).toBe(false);
    expect(codeStillVerified(row(), NOW)).toBe(false);
    expect(codeStillVerified(row({ verifiedAt: ago(14 * MIN) }), NOW)).toBe(true);
    expect(codeStillVerified(row({ verifiedAt: ago(16 * MIN) }), NOW)).toBe(false);
  });

  it("the email shows the code and how long it works", () => {
    const email = deletionCodeEmail("482913");
    expect(email.subject).toContain("482913");
    expect(email.text).toContain("Your code is 482913.");
    expect(email.text).toContain("15 minutes");
    expect(email.html).toContain("482913");
  });
});

describe("the password check (amr claim)", () => {
  it("reads the latest password time from Supabase's amr list and ignores anything else", () => {
    expect(passwordTimestamp(undefined)).toBeNull();
    expect(passwordTimestamp("password")).toBeNull();
    expect(passwordTimestamp([{ method: "otp", timestamp: 1700000000 }])).toBeNull();
    expect(
      passwordTimestamp([
        { method: "password", timestamp: 1700000000 },
        { method: "otp", timestamp: 1800000000 },
        { method: "password", timestamp: 1700000500 },
      ]),
    ).toBe(1700000500);
  });

  it("counts only a password typed in the last 10 minutes", () => {
    const seconds = (date: Date) => Math.floor(date.getTime() / 1000);
    expect(passwordRecent(undefined, NOW)).toBe(false);
    expect(passwordRecent(seconds(ago(9 * MIN)), NOW)).toBe(true);
    expect(passwordRecent(seconds(ago(11 * MIN)), NOW)).toBe(false);
    expect(passwordRecent(seconds(new Date(NOW.getTime() + 10 * MIN)), NOW)).toBe(false); // far future: forged clock
  });
});

describe("the grace period and what's left afterwards", () => {
  it("ends 7 days after the request, and the email names the day in campus time", () => {
    const due = deletionDueAt(NOW);
    expect(due.toISOString()).toBe("2026-11-30T10:00:00.000Z");
    const email = deletionScheduledEmail(due, "https://swapspace.page/login");
    expect(email.text).toContain("Monday, 30 November 2026");
    expect(email.text).toContain("Keep my account");
    expect(email.html).toContain('href="https://swapspace.page/login"');
  });

  it("replaces the email with one no inbox can have", () => {
    expect(anonymisedEmail(SARA)).toBe(`deleted-${SARA}@deleted.invalid`);
  });
});
