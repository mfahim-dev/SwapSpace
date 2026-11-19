import { describe, expect, it } from "vitest";
import type { ExchangeEventType } from "../src/generated/prisma/client.js";
import {
  escapeHtml,
  exchangeEmailFor,
  renderExchangeEmail,
  type ExchangeForEmail,
} from "../src/services/notificationRules.js";

// Fictional people: Ali asks for Sara's textbook.
const ALI = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const SARA = "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11";
const exchange: ExchangeForEmail = {
  id: "6b5a4c3d-2e1f-4a0b-9c8d-7e6f5a4b3c2d",
  mode: "lend",
  listingTitle: "Database Systems textbook",
  requester: { id: ALI, displayName: "Ali R." },
  owner: { id: SARA, displayName: "Sara K." },
};
const plan = (type: ExchangeEventType, actorId: string | null, reason: string | null = null) =>
  exchangeEmailFor({ type, actorId, reason }, exchange);

describe("exchangeEmailFor: who gets which email (only 'your move' moments)", () => {
  it.each([
    ["requested", ALI, "owner", "New request for “Database Systems textbook”"],
    ["accepted", SARA, "requester", "Sara K. accepted your request"],
    ["rejected", SARA, "requester", "Your request for “Database Systems textbook” was declined"],
    ["withdrawn", ALI, "owner", "Ali R. withdrew their request"],
    ["cancelled", ALI, "owner", "Ali R. cancelled the exchange"],
    ["cancelled", SARA, "requester", "Sara K. cancelled the exchange"],
    ["confirmed", SARA, "requester", "Confirm that “Database Systems textbook” is done"],
    ["meeting_proposed", ALI, "owner", "Ali R. suggested a meeting"],
    ["listing_archived", SARA, "requester", "Your request for “Database Systems textbook” was cancelled"],
    ["listing_hidden", SARA, "requester", "Your request for “Database Systems textbook” was cancelled"],
    ["account_suspended", SARA, "requester", "Your exchange for “Database Systems textbook” was cancelled"],
    ["account_suspended", ALI, "owner", "Your exchange for “Database Systems textbook” was cancelled"],
  ] as const)("%s by %s → %s: %s", (type, actor, recipient, subject) => {
    expect(plan(type, actor)).toMatchObject({ recipient, subject });
  });

  it.each(["started", "completed", "meeting_confirmed", "contact_shared", "contact_removed"] as const)(
    "%s sends no email (visible on the site only)",
    (type) => {
      expect(plan(type, ALI)).toBeNull();
    },
  );

  it("never emails the person who acted", () => {
    for (const type of ["cancelled", "confirmed", "meeting_proposed"] as const) {
      expect(plan(type, ALI)!.recipient).toBe("owner");
      expect(plan(type, SARA)!.recipient).toBe("requester");
    }
  });

  it("adds the reason label for a decline or a cancel", () => {
    expect(plan("rejected", SARA, "not_available")!.lines).toContain("Reason: It's no longer available.");
    expect(plan("rejected", SARA)!.lines.join(" ")).not.toContain("Reason");
  });

  it("names the mode on a new request, and never the moderator or the word suspended", () => {
    expect(plan("requested", ALI)!.lines[0]).toBe("Ali R. sent a request for your listing “Database Systems textbook” (Lend).");
    expect(plan("listing_hidden", SARA)!.lines.join(" ")).not.toMatch(/moderator/i);
    const suspended = plan("account_suspended", SARA)!;
    expect([suspended.subject, ...suspended.lines].join(" ")).not.toMatch(/suspend/i); // what the student reads
  });

  it("skips actor-relative emails when the actor isn't a participant", () => {
    expect(plan("cancelled", "someone-else")).toBeNull();
  });
});

describe("renderExchangeEmail", () => {
  const links = { exchange: "https://swapspace.page/exchanges/abc", settings: "https://swapspace.page/profile#notifications" };

  it("gives a text and an HTML version with the button link and the way to turn emails off", () => {
    const email = renderExchangeEmail(plan("requested", ALI)!, links);

    expect(email.subject).toBe("New request for “Database Systems textbook”");
    expect(email.text).toContain("Answer the request: https://swapspace.page/exchanges/abc");
    expect(email.text).toContain("https://swapspace.page/profile#notifications");
    expect(email.html).toContain('href="https://swapspace.page/exchanges/abc"');
    expect(email.html).toContain("Turn these emails off");
  });

  it("escapes what students typed (titles and names) in the HTML", () => {
    const hostile = { ...exchange, listingTitle: '<img src=x onerror="alert(1)">' };
    const email = renderExchangeEmail(exchangeEmailFor({ type: "requested", actorId: ALI, reason: null }, hostile)!, links);
    expect(email.html).not.toContain("<img");
    expect(email.html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });

  it("escapeHtml covers the five special characters", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
});
