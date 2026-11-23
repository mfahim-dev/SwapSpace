import type { ExchangeEventType, ExchangeMode } from "../generated/prisma/client.js";
import { reasonLabel } from "./exchangeRules.js";
import { EXCHANGE_MODE_LABELS } from "./listingRules.js";

// Which exchange events send an email, to whom, and in what words (docs/notifications.md).
// Pure functions: no database, no sending. notification.service.ts does those.
//
// User decision 2026-11-19: only "your move" moments, so the emails stay worth opening:
//   - a new request arrived (answer it)
//   - your request was accepted, declined or cancelled (or the exchange was cancelled)
//   - a meeting was suggested (confirm it or suggest another)
//   - the other side confirmed it's done (confirm yours)
// Everything else (started, completed, meeting confirmed, contacts) is visible on the site only.
// Emails never contain contact details, notes or anything from the exchange beyond the
// listing title and the other student's display name.

export type ExchangeParty = "requester" | "owner";

export interface EmailEvent {
  type: ExchangeEventType;
  actorId: string | null;
  reason: string | null;
}

export interface ExchangeForEmail {
  id: string;
  mode: ExchangeMode;
  listingTitle: string;
  requester: { id: string; displayName: string | null };
  owner: { id: string; displayName: string | null };
}

export interface ExchangeEmailPlan {
  recipient: ExchangeParty;
  subject: string;
  lines: string[]; // short paragraphs, plain text
  actionLabel: string; // the button: always opens the exchange page
  tag: string;
}

const other = (party: ExchangeParty): ExchangeParty => (party === "requester" ? "owner" : "requester");

function partyOf(exchange: ExchangeForEmail, userId: string | null): ExchangeParty | null {
  if (userId === exchange.requester.id) return "requester";
  if (userId === exchange.owner.id) return "owner";
  return null;
}

const nameOf = (person: { displayName: string | null }) => person.displayName?.trim() || "A student";

export function exchangeEmailFor(event: EmailEvent, exchange: ExchangeForEmail): ExchangeEmailPlan | null {
  const actor = partyOf(exchange, event.actorId);
  const title = `“${exchange.listingTitle}”`;
  const actorName = actor ? nameOf(exchange[actor]) : "The other student";
  const reason = reasonLabel(event.type, event.reason);
  const reasonLine = reason ? [`Reason: ${reason}.`] : [];
  const tag = `exchange-${event.type.replace(/_/g, "-")}`;

  switch (event.type) {
    case "requested":
      return {
        recipient: "owner",
        subject: `New request for ${title}`,
        lines: [
          `${actorName} sent a request for your listing ${title} (${EXCHANGE_MODE_LABELS[exchange.mode].label}).`,
          "Open it to read their note, then accept or decline. They're waiting for your answer.",
        ],
        actionLabel: "Answer the request",
        tag,
      };
    case "accepted":
      return {
        recipient: "requester",
        subject: `${actorName} accepted your request`,
        lines: [
          `Your request for ${title} was accepted.`,
          "Next: agree where and when to meet. You can also share a contact if you both want to.",
        ],
        actionLabel: "Plan the meeting",
        tag,
      };
    case "rejected":
      return {
        recipient: "requester",
        subject: `Your request for ${title} was declined`,
        lines: [`${actorName} declined your request for ${title}.`, ...reasonLine, "You can look for other listings on SwapSpace."],
        actionLabel: "See the request",
        tag,
      };
    case "withdrawn":
      return {
        recipient: "owner",
        subject: `${actorName} withdrew their request`,
        lines: [`The request for your listing ${title} is closed. You don't need to do anything.`],
        actionLabel: "See the request",
        tag,
      };
    case "cancelled":
      if (!actor) return null;
      return {
        recipient: other(actor),
        subject: `${actorName} cancelled the exchange`,
        lines: [
          `The exchange for ${title} was cancelled.`,
          ...reasonLine,
          "Any contact details you shared are hidden again.",
        ],
        actionLabel: "See the exchange",
        tag,
      };
    case "confirmed":
      if (!actor) return null;
      return {
        recipient: other(actor),
        subject: `Confirm that ${title} is done`,
        lines: [
          `${actorName} confirmed that the exchange for ${title} is done.`,
          "Confirm on your side to complete it, or let them know if something isn't right.",
        ],
        actionLabel: "Confirm it's done",
        tag,
      };
    case "meeting_proposed":
      if (!actor) return null;
      return {
        recipient: other(actor),
        subject: `${actorName} suggested a meeting`,
        lines: [
          `${actorName} suggested where and when to meet for ${title}.`,
          "Check the place and time, then confirm it or suggest another.",
        ],
        actionLabel: "See the meeting",
        tag,
      };
    case "listing_archived":
      return {
        recipient: "requester",
        subject: `Your request for ${title} was cancelled`,
        lines: [`${nameOf(exchange.owner)} archived the listing, so your request was closed.`],
        actionLabel: "See the request",
        tag,
      };
    case "listing_hidden":
      // Never name the moderator; the listing simply isn't available any more.
      return {
        recipient: "requester",
        subject: `Your request for ${title} was cancelled`,
        lines: ["The listing is no longer available, so your request was closed."],
        actionLabel: "See the request",
        tag,
      };
    case "account_suspended":
      // The actor is the suspended student; tell the other side, without the word "suspended".
      if (!actor) return null;
      return {
        recipient: other(actor),
        subject: `Your exchange for ${title} was cancelled`,
        lines: [`${actorName}'s account is no longer active, so the request was closed.`],
        actionLabel: "See the request",
        tag,
      };
    case "account_closing":
      // The actor is leaving SwapSpace (their account will be deleted); tell the other side.
      if (!actor) return null;
      return {
        recipient: other(actor),
        subject: `Your exchange for ${title} was cancelled`,
        lines: [`${actorName} is leaving SwapSpace, so the request was closed.`],
        actionLabel: "See the request",
        tag,
      };
    default:
      // started, completed, meeting_confirmed, contact_shared, contact_removed: site only.
      return null;
  }
}

// ---------------------------------------------------------------------------------------
// Rendering (plain text + simple HTML, no images, no tracking pixels)
// ---------------------------------------------------------------------------------------

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

export function renderExchangeEmail(plan: ExchangeEmailPlan, links: { exchange: string; settings: string }): RenderedEmail {
  const footer = `You get this email because you have an exchange on SwapSpace. Turn these emails off on your profile: ${links.settings}`;
  const text = [...plan.lines, "", `${plan.actionLabel}: ${links.exchange}`, "", "—", footer].join("\n");

  const paragraphs = plan.lines
    .map((line) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.5;color:#14161c">${escapeHtml(line)}</p>`)
    .join("");
  const html = `<!doctype html>
<html lang="en"><body style="margin:0;padding:24px;background:#f4f5f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:20px;padding:28px">
<p style="margin:0 0 20px;font-size:15px;font-weight:600;color:#1f35ff">SwapSpace</p>
${paragraphs}
<p style="margin:22px 0 6px"><a href="${escapeHtml(links.exchange)}" style="display:inline-block;background:#1f35ff;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:999px">${escapeHtml(plan.actionLabel)}</a></p>
</div>
<p style="max-width:520px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#5b606d">You get this email because you have an exchange on SwapSpace. <a href="${escapeHtml(links.settings)}" style="color:#5b606d">Turn these emails off</a> on your profile.</p>
</body></html>`;

  return { subject: plan.subject, text, html };
}
