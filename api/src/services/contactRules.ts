import type { ExchangeStatus } from "../generated/prisma/enums.js";

// Contact sharing rules in ONE place (spec: docs/exchange-flow.md §3 and §8 "Contact sharing").
// The migration's CHECK constraints mirror the stored formats; change both together.

// After completion, both sides still see each other's contact for this long (user's answer).
export const CONTACT_VISIBLE_DAYS_AFTER_COMPLETION = 7;

// Contacts can be shared (and are visible) only while the exchange is open after acceptance.
export const CONTACT_SHARING_STATUSES: readonly ExchangeStatus[] = ["accepted", "in_progress"];

// ---------------------------------------------------------------------------------------
// WhatsApp: Pakistani mobile numbers, stored as E.164 ("+923123456789")
// ---------------------------------------------------------------------------------------

// Accepts what students actually type: "0312 3456789", "0312-3456789", "+92 312 3456789",
// "92 312 3456789", "0092 312 3456789", "(0312) 3456789". Returns null if it isn't a
// Pakistani mobile number (10 digits starting with 3 after the country code).
export function normaliseWhatsapp(input: string): string | null {
  const compact = input.replace(/[\s\-().]/g, "");
  let national: string;
  if (/^\+92\d+$/.test(compact)) national = compact.slice(3);
  else if (/^0092\d+$/.test(compact)) national = compact.slice(4);
  else if (/^92\d{10}$/.test(compact)) national = compact.slice(2);
  else if (/^0\d{10}$/.test(compact)) national = compact.slice(1);
  else national = compact;
  return /^3\d{9}$/.test(national) ? `+92${national}` : null;
}

// ---------------------------------------------------------------------------------------
// Instagram: 1-30 letters/digits/./_ ; no leading, trailing or double "."
// ---------------------------------------------------------------------------------------

// "@Sara.K" -> "sara.k"; also accepts a pasted profile link. Instagram handles aren't
// case-sensitive, so storing lowercase means one person = one spelling.
export function normaliseInstagram(input: string): string | null {
  let handle = input.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/\/+$/, "");
  handle = handle.replace(/^@/, "").toLowerCase();
  if (!/^[a-z0-9._]{1,30}$/.test(handle)) return null;
  if (handle.startsWith(".") || handle.endsWith(".") || handle.includes("..")) return null;
  return handle;
}

// ---------------------------------------------------------------------------------------
// Ready-made links, so clients never build URLs themselves
// ---------------------------------------------------------------------------------------

export interface WhatsappContact {
  number: string; // "+923123456789"
  display: string; // "+92 312 3456789"
  url: string; // "https://wa.me/923123456789"
}

export interface InstagramContact {
  handle: string; // "sara.k"
  display: string; // "@sara.k"
  url: string; // "https://instagram.com/sara.k"
}

export interface EmailContact {
  address: string;
  url: string; // "mailto:..."
}

export function whatsappContact(e164: string): WhatsappContact {
  const national = e164.slice(3); // "3123456789"
  return {
    number: e164,
    display: `+92 ${national.slice(0, 3)} ${national.slice(3)}`,
    url: `https://wa.me/${e164.slice(1)}`,
  };
}

export function instagramContact(handle: string): InstagramContact {
  return { handle, display: `@${handle}`, url: `https://instagram.com/${handle}` };
}

export function emailContact(address: string): EmailContact {
  return { address, url: `mailto:${address}` };
}

// ---------------------------------------------------------------------------------------
// When are shared contacts visible?
// ---------------------------------------------------------------------------------------

export interface ContactWindow {
  visible: boolean;
  visibleUntil: Date | null; // null while open (no end date yet)
}

// Open (accepted / in progress): visible. Completed: visible for 7 more days. Anything
// else (pending, rejected, cancelled, or completed long ago): not visible.
export function contactWindow(status: ExchangeStatus, endedAt: Date | null, now: Date = new Date()): ContactWindow {
  if (CONTACT_SHARING_STATUSES.includes(status)) return { visible: true, visibleUntil: null };
  if (status === "completed" && endedAt) {
    const until = new Date(endedAt.getTime() + CONTACT_VISIBLE_DAYS_AFTER_COMPLETION * 24 * 60 * 60 * 1000);
    return { visible: now < until, visibleUntil: until };
  }
  return { visible: false, visibleUntil: null };
}
