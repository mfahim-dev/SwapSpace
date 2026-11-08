import { describe, expect, it } from "vitest";
import { shareContactSchema } from "../src/schemas/contact.schema.js";
import { updateMyProfileSchema } from "../src/schemas/profile.schema.js";
import {
  contactWindow,
  instagramContact,
  normaliseInstagram,
  normaliseWhatsapp,
  whatsappContact,
} from "../src/services/contactRules.js";

// All numbers and handles here are made up.

describe("normaliseWhatsapp (Pakistani mobiles -> E.164)", () => {
  it.each([
    "0312 3456789",
    "03123456789",
    "0312-3456789",
    "(0312) 3456789",
    "+92 312 3456789",
    "+923123456789",
    "92 312 3456789",
    "0092 312 3456789",
    "312 3456789",
  ])("%s -> +923123456789", (input) => {
    expect(normaliseWhatsapp(input)).toBe("+923123456789");
  });

  it.each([
    "051 1234567", // landline (Islamabad), not a mobile
    "0312 345678", // one digit short
    "0312 34567890", // one digit too many
    "+44 7911 123456", // not Pakistan
    "0312 345678a",
    "",
  ])("rejects %j", (input) => {
    expect(normaliseWhatsapp(input)).toBeNull();
  });

  it("builds the display form and the wa.me link", () => {
    expect(whatsappContact("+923123456789")).toEqual({
      number: "+923123456789",
      display: "+92 312 3456789",
      url: "https://wa.me/923123456789",
    });
  });
});

describe("normaliseInstagram", () => {
  it.each([
    ["@Sara.K", "sara.k"],
    ["sara_k_2026", "sara_k_2026"],
    ["https://www.instagram.com/sara.k/", "sara.k"],
    ["  @SARA  ", "sara"],
  ])("%j -> %j", (input, expected) => {
    expect(normaliseInstagram(input)).toBe(expected);
  });

  it.each([".sara", "sara.", "sa..ra", "sara k", "sara-k", "a".repeat(31), "@", ""])("rejects %j", (input) => {
    expect(normaliseInstagram(input)).toBeNull();
  });

  it("builds the link", () => {
    expect(instagramContact("sara.k")).toEqual({ handle: "sara.k", display: "@sara.k", url: "https://instagram.com/sara.k" });
  });
});

describe("contactWindow (when shared contacts are visible)", () => {
  const ended = new Date("2026-11-10T12:00:00Z");

  it("visible while accepted or in progress, with no end date yet", () => {
    expect(contactWindow("accepted", null)).toEqual({ visible: true, visibleUntil: null });
    expect(contactWindow("in_progress", null)).toEqual({ visible: true, visibleUntil: null });
  });

  it("visible for 7 days after completion, then hidden", () => {
    const until = new Date("2026-11-17T12:00:00Z");
    expect(contactWindow("completed", ended, new Date("2026-11-17T11:59:00Z"))).toEqual({ visible: true, visibleUntil: until });
    expect(contactWindow("completed", ended, new Date("2026-11-17T12:00:00Z"))).toEqual({ visible: false, visibleUntil: until });
  });

  it("never visible before acceptance or after a cancel/reject", () => {
    for (const status of ["pending", "rejected", "cancelled"] as const) {
      expect(contactWindow(status, ended).visible).toBe(false);
    }
  });
});

describe("shareContactSchema", () => {
  it("normalises what people type", () => {
    expect(shareContactSchema.parse({ whatsapp: "0312 3456789", instagram: "@Sara.K", uniEmail: true })).toEqual({
      whatsapp: "+923123456789",
      instagram: "sara.k",
      uniEmail: true,
    });
  });

  it("needs at least one method, with friendly field errors", () => {
    expect(shareContactSchema.safeParse({}).error?.issues[0]?.message).toMatch(/at least one way/);
    expect(shareContactSchema.safeParse({ uniEmail: false }).success).toBe(false);
    const bad = shareContactSchema.safeParse({ whatsapp: "051 1234567" });
    expect(bad.error?.issues).toEqual([
      expect.objectContaining({ path: ["whatsapp"], message: "Enter a Pakistani mobile number like 0312 3456789" }),
    ]);
  });

  it("rejects fields that aren't part of a share (e.g. someone else's userId)", () => {
    expect(shareContactSchema.safeParse({ uniEmail: true, userId: "x" }).success).toBe(false);
  });
});

describe("PATCH /me saved contacts", () => {
  it("normalises them and lets null clear them", () => {
    expect(updateMyProfileSchema.parse({ whatsapp: "+92 312 3456789", instagram: null })).toEqual({
      whatsapp: "+923123456789",
      instagram: null,
    });
  });
});
