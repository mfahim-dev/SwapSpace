import type { RequestHandler } from "express";
import { CONTACT_VISIBLE_DAYS_AFTER_COMPLETION } from "../services/contactRules.js";
import {
  CAMPUS_TIME_ZONE,
  CANCEL_REASONS,
  DECLINE_REASONS,
  EXCHANGE_EVENT_TEXT,
  EXCHANGE_LIMITS,
  EXCHANGE_STATUS_LABELS,
  MEETING_LIMITS,
} from "../services/exchangeRules.js";

const toOptions = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));

// Built once: everything here is a constant.
const exchangeOptions = {
  statuses: toOptions(EXCHANGE_STATUS_LABELS), // e.g. rejected -> "Declined"
  // Timeline wording: "you" when the viewer did it, "other" with {name} = the other person.
  events: Object.entries(EXCHANGE_EVENT_TEXT).map(([value, text]) => ({ value, ...text })),
  declineReasons: toOptions(DECLINE_REASONS),
  cancelReasons: toOptions(CANCEL_REASONS),
  meetingFormats: [
    { value: "in_person", label: "In person", description: "At one of the campus meeting places" },
    {
      value: "online_arranged",
      label: "Online, arranged between you",
      description: "You arrange the call yourselves. No links are stored.",
    },
  ],
  limits: {
    note: { min: EXCHANGE_LIMITS.noteMin, max: EXCHANGE_LIMITS.noteMax },
    lendMaxDays: EXCHANGE_LIMITS.lendMaxDays,
    maxPendingSent: EXCHANGE_LIMITS.maxPendingSent,
    meeting: { ...MEETING_LIMITS, timeZone: CAMPUS_TIME_ZONE },
    contactVisibleDaysAfterCompletion: CONTACT_VISIBLE_DAYS_AFTER_COMPLETION,
  },
};

// GET /api/v1/exchange-options (public)
// Labels, reasons and limits for the exchange screens, so clients never hard-code
// status words, help-text numbers or reason lists (CLAUDE.md "keep it app-ready").
export const getExchangeOptions: RequestHandler = (_req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.status(200).json(exchangeOptions);
};
