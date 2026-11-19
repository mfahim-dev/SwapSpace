import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EmailMessage, Mailer } from "../src/lib/mailer.js";
import { notifyExchange, sendExchangeEmails } from "../src/services/notification.service.js";

const { db } = vi.hoisted(() => ({ db: { exchangeRequest: { findMany: vi.fn() } } }));
vi.mock("../src/lib/prisma.js", () => ({ prisma: db }));

const ALI = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const SARA = "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11";
const EXCHANGE_ID = "6b5a4c3d-2e1f-4a0b-9c8d-7e6f5a4b3c2d";

const person = (id: string, email: string, displayName: string, over: object = {}) => ({
  id,
  email,
  displayName,
  accountStatus: "active",
  emailNotifications: true,
  ...over,
});
const row = (over: { requester?: object; owner?: object } = {}) => ({
  id: EXCHANGE_ID,
  mode: "lend",
  listing: { title: "Database Systems textbook" },
  requester: person(ALI, "ali.test@cuiatd.edu.pk", "Ali R.", over.requester),
  owner: person(SARA, "sara.test@cuiatd.edu.pk", "Sara K.", over.owner),
});

let sent: EmailMessage[] = [];
const mailer: Mailer = {
  send: vi.fn(async (message: EmailMessage) => {
    sent.push(message);
  }),
};

beforeEach(() => {
  sent = [];
  db.exchangeRequest.findMany.mockReset().mockResolvedValue([row()]);
});

const requested = { exchangeId: EXCHANGE_ID, type: "requested" as const, actorId: ALI, reason: null };

describe("sendExchangeEmails", () => {
  it("sends the owner the new-request email, with a link to the exchange", async () => {
    expect(await sendExchangeEmails([requested], mailer)).toBe(1);

    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: { email: "sara.test@cuiatd.edu.pk", name: "Sara K." },
      subject: "New request for “Database Systems textbook”",
      tag: "exchange-requested",
    });
    expect(sent[0]!.text).toContain(`/exchanges/${EXCHANGE_ID}`);
    // One query for every notice: only what the email needs, never contacts or notes.
    expect(db.exchangeRequest.findMany.mock.calls[0]![0].select).not.toHaveProperty("note");
  });

  it("respects the profile switch and never emails suspended accounts", async () => {
    db.exchangeRequest.findMany.mockResolvedValueOnce([row({ owner: { emailNotifications: false } })]);
    expect(await sendExchangeEmails([requested], mailer)).toBe(0);

    db.exchangeRequest.findMany.mockResolvedValueOnce([row({ owner: { accountStatus: "suspended" } })]);
    expect(await sendExchangeEmails([requested], mailer)).toBe(0);
    expect(sent).toHaveLength(0);
  });

  it("sends nothing for events that are site-only", async () => {
    expect(await sendExchangeEmails([{ ...requested, type: "completed" }], mailer)).toBe(0);
  });

  it("one failed email doesn't stop the others (and doesn't throw)", async () => {
    const OTHER = "7c6b5a4d-3e2f-4a1b-8c9d-0e1f2a3b4c5d";
    db.exchangeRequest.findMany.mockResolvedValueOnce([row(), { ...row(), id: OTHER }]);
    vi.mocked(mailer.send).mockRejectedValueOnce(new Error("Brevo answered 500"));
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});

    const count = await sendExchangeEmails([requested, { ...requested, exchangeId: OTHER }], mailer);

    expect(count).toBe(1);
    expect(errors.mock.calls[0]!.join(" ")).not.toContain("@"); // no address in the log
    errors.mockRestore();
  });
});

describe("notifyExchange", () => {
  it("does nothing at all when emails aren't configured (no key in tests)", () => {
    notifyExchange([requested]);
    expect(db.exchangeRequest.findMany).not.toHaveBeenCalled();
  });
});
