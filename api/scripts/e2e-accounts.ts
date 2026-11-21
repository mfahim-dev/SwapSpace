// Two throwaway accounts for the end-to-end test (e2e/). Fictional people on a reserved domain
// (example.com never receives mail), so nothing here is real student data.
//
//   npm run e2e:accounts -- setup --out <file>   clean first, then create both accounts and
//                                                write { storageKey, giver, taker } with a
//                                                signed-in session for each to <file>
//   npm run e2e:accounts -- clean                delete both accounts and EVERYTHING they made
//
// The live API refuses these accounts (example.com isn't in its ALLOWED_EMAIL_DOMAINS); only the
// API the e2e test starts on its own port lets them in. Sessions come from the Auth admin API
// (magic link verified server-side), because the log-in form needs a CAPTCHA a robot can't pass.
import { writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { env } from "../src/config/env.js";
import { prisma } from "../src/lib/prisma.js";

const db = prisma!;

export const E2E_ACCOUNTS = {
  giver: { email: "e2e-giver@example.com", displayName: "E2E Giver" },
  taker: { email: "e2e-taker@example.com", displayName: "E2E Taker" },
} as const;
const EMAILS: string[] = Object.values(E2E_ACCOUNTS).map((account) => account.email);

function authSetup() {
  const key = env.SUPABASE_SECRET_KEY;
  if (!env.SUPABASE_URL || !key) throw new Error("Set SUPABASE_URL and SUPABASE_SECRET_KEY in api/.env first.");
  const base = `${env.SUPABASE_URL.replace(/\/$/, "")}/auth/v1`;
  const headers: Record<string, string> = key.startsWith("sb_")
    ? { apikey: key, "Content-Type": "application/json" }
    : { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  // supabase-js keeps the session under this localStorage key (sb-<project ref>-auth-token)
  const storageKey = `sb-${new URL(env.SUPABASE_URL).hostname.split(".")[0]}-auth-token`;
  return { base, headers, storageKey };
}

async function call<T>(url: string, init: RequestInit, what: string): Promise<T> {
  const response = await fetch(url, init);
  const text = await response.text();
  if (!response.ok) throw new Error(`${what} failed (${response.status}): ${text}`);
  return (text ? JSON.parse(text) : null) as T;
}

type AuthUser = { id: string; email?: string };

// Auth users with our two emails (also strays from a run that crashed before its profile existed)
async function findAuthUsers(): Promise<AuthUser[]> {
  const { base, headers } = authSetup();
  const found: AuthUser[] = [];
  for (let page = 1; page <= 50; page++) {
    const { users } = await call<{ users: AuthUser[] }>(
      `${base}/admin/users?page=${page}&per_page=200`,
      { headers },
      "Listing Auth users",
    );
    found.push(...users.filter((user) => user.email && EMAILS.includes(user.email.toLowerCase())));
    if (users.length < 200) break;
  }
  return found;
}

async function clean(): Promise<void> {
  const authUsers = await findAuthUsers();
  const profiles = await db.profile.findMany({ where: { email: { in: EMAILS } }, select: { id: true } });
  const ids = [...new Set([...authUsers.map((user) => user.id), ...profiles.map((profile) => profile.id)])];

  if (ids.length > 0) {
    const exchanges = await db.exchangeRequest.findMany({
      where: { OR: [{ requesterId: { in: ids } }, { ownerId: { in: ids } }] },
      select: { id: true },
    });
    const exchangeIds = exchanges.map((exchange) => exchange.id);
    const listings = await db.listing.findMany({ where: { ownerId: { in: ids } }, select: { id: true } });
    const needs = await db.need.findMany({ where: { ownerId: { in: ids } }, select: { id: true } });
    const listingIds = listings.map((listing) => listing.id);
    const needIds = needs.map((need) => need.id);

    // Children before parents, in one transaction (all or nothing)
    const [reports, , events, removedExchanges, , removedListings, removedNeeds] = await db.$transaction([
      db.report.deleteMany({
        where: {
          OR: [
            { reporterId: { in: ids } },
            { userId: { in: ids } },
            { listingId: { in: listingIds } },
            { needId: { in: needIds } },
            { exchangeId: { in: exchangeIds } },
          ],
        },
      }),
      db.contactShare.deleteMany({ where: { OR: [{ exchangeId: { in: exchangeIds } }, { userId: { in: ids } }] } }),
      db.exchangeEvent.deleteMany({ where: { OR: [{ exchangeId: { in: exchangeIds } }, { actorId: { in: ids } }] } }),
      db.exchangeRequest.deleteMany({ where: { id: { in: exchangeIds } } }),
      db.matchDismissal.deleteMany({ where: { OR: [{ listingId: { in: listingIds } }, { needId: { in: needIds } }] } }),
      db.listing.deleteMany({ where: { id: { in: listingIds } } }),
      db.need.deleteMany({ where: { id: { in: needIds } } }),
      db.profilePhoto.deleteMany({ where: { userId: { in: ids } } }),
      db.profile.deleteMany({ where: { id: { in: ids } } }),
    ]);
    console.error(
      `Removed ${removedListings.count} listing(s), ${removedNeeds.count} need(s), ` +
        `${removedExchanges.count} exchange(s) (${events.count} event(s)), ${reports.count} report(s), ` +
        `${profiles.length} profile(s).`,
    );
  }

  // The Auth users last: never leave an Auth user behind without its profile or the other way round
  const { base, headers } = authSetup();
  for (const user of authUsers) {
    await call(`${base}/admin/users/${user.id}`, { method: "DELETE", headers }, `Deleting Auth user ${user.email}`);
  }
  console.error(`Removed ${authUsers.length} e2e Auth user(s).`);
}

type Session = { access_token: string; refresh_token: string; expires_at: number; user: AuthUser };

async function createAccount(email: string, displayName: string, campusId: string) {
  const { base, headers } = authSetup();
  const user = await call<AuthUser>(
    `${base}/admin/users`,
    {
      method: "POST",
      headers,
      // A random password nobody knows: the test signs in with the session below, never the form
      body: JSON.stringify({ email, password: randomBytes(24).toString("base64url"), email_confirm: true }),
    },
    `Creating ${email}`,
  );
  // A complete profile (display name + campus), so posting and requesting are allowed.
  // No exchange emails: the addresses can't receive mail anyway.
  await db.profile.create({ data: { id: user.id, email, displayName, campusId, emailNotifications: false } });

  // A session without the log-in form: an admin magic link, verified straight away (sends no email)
  const link = await call<{ hashed_token: string }>(
    `${base}/admin/generate_link`,
    { method: "POST", headers, body: JSON.stringify({ type: "magiclink", email }) },
    `Making a sign-in link for ${email}`,
  );
  const session = await call<Session>(
    `${base}/verify`,
    { method: "POST", headers, body: JSON.stringify({ type: "magiclink", token_hash: link.hashed_token }) },
    `Signing in ${email}`,
  );
  return { id: user.id, email, displayName, session };
}

async function setup(out: string): Promise<void> {
  await clean(); // leftovers from a run that stopped half-way
  const campus = await db.campus.findFirst({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true } });
  if (!campus) throw new Error("No active campus in the database.");
  const giver = await createAccount(E2E_ACCOUNTS.giver.email, E2E_ACCOUNTS.giver.displayName, campus.id);
  const taker = await createAccount(E2E_ACCOUNTS.taker.email, E2E_ACCOUNTS.taker.displayName, campus.id);
  writeFileSync(out, JSON.stringify({ storageKey: authSetup().storageKey, giver, taker }), { mode: 0o600 });
  console.error(`Created ${giver.email} and ${taker.email}.`);
}

const { positionals, values } = parseArgs({ allowPositionals: true, options: { out: { type: "string" } } });
const command = positionals[0];

try {
  if (command === "setup" && values.out) await setup(values.out);
  else if (command === "clean") await clean();
  else {
    console.error("Usage: npm run e2e:accounts -- setup --out <file> | clean");
    process.exitCode = 1;
  }
} finally {
  await db.$disconnect();
}
