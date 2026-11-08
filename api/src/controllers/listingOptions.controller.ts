import type { RequestHandler } from "express";
import {
  AVAILABILITY_LABELS,
  CONDITION_LABELS,
  EXCHANGE_MODE_LABELS,
  LISTING_LIMITS,
  LISTING_TYPE_RULES,
} from "../services/listingRules.js";

// { a: {label...}, b: {...} } -> [{ value: "a", label... }, { value: "b", ... }]
function toOptions<T extends object>(labels: Record<string, T>) {
  return Object.entries(labels).map(([value, option]) => ({ value, ...option }));
}

// Built once: the rules are constants, so the response never changes while running.
const listingOptions = {
  types: toOptions(LISTING_TYPE_RULES),
  exchangeModes: toOptions(EXCHANGE_MODE_LABELS),
  conditions: toOptions(CONDITION_LABELS),
  availability: toOptions(AVAILABILITY_LABELS),
  limits: LISTING_LIMITS,
};

// GET /api/v1/listing-options (public)
// Everything a client needs to build the "create listing" form and show labels, so
// business meaning (which modes fit which type, what needs a condition) is never
// hard-coded in the website or a future Flutter app.
export const getListingOptions: RequestHandler = (_req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.status(200).json(listingOptions);
};
