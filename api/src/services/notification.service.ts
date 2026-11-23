import { env } from "../config/env.js";
import type { ExchangeEventType } from "../generated/prisma/client.js";
import { reportError } from "../lib/errorTracking.js";
import { getMailer, type Mailer } from "../lib/mailer.js";
import { requireDatabase } from "./profile.service.js";
import { exchangeEmailFor, renderExchangeEmail, type ExchangeForEmail } from "./notificationRules.js";

// Sends the exchange emails (docs/notifications.md). Called AFTER the change is saved, and
// never awaited by the request: the student's click doesn't wait for Brevo, and a failed
// email never undoes or fails the action (it's logged; the site still shows everything).
// No outbox/retry table for the pilot: an email lost to an outage is not resent.

export interface ExchangeNotice {
  exchangeId: string;
  type: ExchangeEventType;
  actorId: string | null;
  reason: string | null;
}

// Fire and forget. Does nothing (not even a database read) when emails are switched off.
export function notifyExchange(notices: ExchangeNotice[]): void {
  const mailer = getMailer();
  if (!mailer || notices.length === 0) return;
  sendExchangeEmails(notices, mailer).catch((err) => {
    console.error("Exchange emails failed:", err instanceof Error ? err.message : err);
    reportError(err, { where: "exchange-emails" });
  });
}

const person = {
  select: { id: true, email: true, displayName: true, accountStatus: true, deletionDueAt: true, deletedAt: true, emailNotifications: true },
};

// Returns how many emails were sent (for tests). One failed email doesn't stop the others.
export async function sendExchangeEmails(notices: ExchangeNotice[], mailer: Mailer): Promise<number> {
  const ids = [...new Set(notices.map((n) => n.exchangeId))];
  const rows = await requireDatabase().exchangeRequest.findMany({
    where: { id: { in: ids } },
    select: { id: true, mode: true, listing: { select: { title: true } }, requester: person, owner: person },
  });
  const byId = new Map(rows.map((row) => [row.id, row]));
  const origin = env.WEB_ORIGIN.replace(/\/$/, "");

  let sent = 0;
  for (const notice of notices) {
    const row = byId.get(notice.exchangeId);
    if (!row) continue;
    const exchange: ExchangeForEmail = {
      id: row.id,
      mode: row.mode,
      listingTitle: row.listing.title,
      requester: row.requester,
      owner: row.owner,
    };
    const plan = exchangeEmailFor(notice, exchange);
    if (!plan) continue;
    const to = row[plan.recipient];
    // Their choice (profile switch), and never to a suspended account.
    if (!to.emailNotifications || to.accountStatus !== "active" || to.deletionDueAt || to.deletedAt) continue;

    const email = renderExchangeEmail(plan, {
      exchange: `${origin}/exchanges/${row.id}`,
      settings: `${origin}/profile#notifications`,
    });
    try {
      await mailer.send({ to: { email: to.email, name: to.displayName ?? undefined }, ...email, tag: plan.tag });
      sent += 1;
    } catch (err) {
      // The address stays out of the log; the exchange id is enough to look into it.
      console.error(`Exchange email (${notice.type}) for ${row.id} failed:`, err instanceof Error ? err.message : err);
      reportError(err, { where: "exchange-email", route: notice.type }); // e.g. Brevo refused the sender
    }
  }
  return sent;
}
