// Test data for trying the site with two of your own accounts (fictional posts, never real
// student data). Every row has a FIXED id, so "remove" deletes exactly what "add" created.
//
//   npm run testdata -- add --a <profile id> --b <profile id>
//   npm run testdata -- remove
//
// Student A gets CS-flavoured posts, student B posts that fit them, so each sees suggestions
// from the other, including one verified mutual match. "add" also creates one pending
// request from A to B. Remove before real users arrive (M7).
//
// "remove" also deletes any exchange that involves a test listing (including ones you made
// while trying it out), with its history and shared contacts.
import { parseArgs } from "node:util";
import { prisma } from "../src/lib/prisma.js";

const db = prisma!;
const id = (n: number) => `7e570000-0000-4000-8000-${String(n).padStart(12, "0")}`; // "7e57" = test

const LISTINGS = [id(1), id(2), id(3), id(4), id(5)] as const;
const NEEDS = [id(11), id(12), id(13), id(14)] as const;
const EXCHANGE = id(21);

async function categoryId(slug: string) {
  return (await db.category.findUniqueOrThrow({ where: { slug }, select: { id: true } })).id;
}

const weekdayEvenings = ["mon_evening", "tue_evening", "wed_evening", "thu_evening", "fri_evening"] as const;
const weekendMornings = ["sat_morning", "sun_morning"] as const;

async function add(a: string, b: string) {
  for (const who of [a, b]) {
    const p = await db.profile.findUnique({ where: { id: who }, select: { displayName: true } });
    if (!p) throw new Error(`No profile ${who}. Sign in once with that account first.`);
    if (!p.displayName) throw new Error(`Profile ${who} has no display name yet.`);
  }
  const [programming, databases, maths, electronics] = await Promise.all([
    categoryId("programming"),
    categoryId("databases"),
    categoryId("mathematics"),
    categoryId("electrical-electronics"),
  ]);
  const now = new Date();

  await db.$transaction([
    // ---- Student A: offers ----
    db.listing.create({
      data: {
        id: LISTINGS[0], ownerId: a, categoryId: programming, type: "skill",
        title: "Python basics for first semester",
        description: "Loops, functions, lists and dictionaries, with small practice problems. One hour at a time, in person or online.",
        exchangeModes: ["free_help", "skill_exchange"], availability: [...weekdayEvenings],
      },
    }),
    db.listing.create({
      data: {
        id: LISTINGS[1], ownerId: a, categoryId: programming, type: "digital_resource",
        title: "My Data Structures notes (stacks, queues, trees)",
        description: "My own handwritten notes from last semester, scanned to PDF, with worked examples for every topic before the midterm.",
        exchangeModes: ["swap", "give_away"], rightsDeclaredAt: now,
      },
    }),
    // ---- Student A: needs ----
    db.need.create({
      data: {
        id: NEEDS[0], ownerId: a, categoryId: databases,
        title: "Help with SQL joins before the DB quiz",
        description: "I keep mixing up LEFT and INNER joins. Looking for someone to go through a few practice queries with me this week.",
        desiredTypes: ["skill"], acceptableModes: ["free_help", "skill_exchange"], availability: [...weekdayEvenings],
      },
    }),
    db.need.create({
      data: {
        id: NEEDS[1], ownerId: a, categoryId: maths,
        title: "Linear Algebra textbook for this semester",
        description: "Any edition of Lay's Linear Algebra, or good notes covering vector spaces and eigenvalues. I can return it at the end of term.",
        desiredTypes: ["physical_resource", "digital_resource"], acceptableModes: ["lend", "swap"],
      },
    }),
    // ---- Student B: offers (fit A's needs) ----
    db.listing.create({
      data: {
        id: LISTINGS[2], ownerId: b, categoryId: databases, type: "skill",
        title: "SQL help: joins, GROUP BY and normalisation",
        description: "I got an A in Database Systems. Happy to explain joins with examples and check your practice queries.",
        exchangeModes: ["skill_exchange", "free_help"], availability: ["tue_evening", "thu_evening", ...weekendMornings],
      },
    }),
    db.listing.create({
      data: {
        id: LISTINGS[3], ownerId: b, categoryId: maths, type: "physical_resource",
        title: "Linear Algebra and Its Applications (Lay, 5th ed.)",
        description: "Clean copy with a few pencil notes in chapter 2. Can lend it for the semester.",
        exchangeModes: ["lend"], condition: "good",
      },
    }),
    db.listing.create({
      data: {
        id: LISTINGS[4], ownerId: b, categoryId: electronics, type: "physical_resource",
        title: "Arduino Uno starter kit",
        description: "Board, breadboard, jumper wires, LEDs and sensors. All parts work. Good for the embedded systems lab.",
        exchangeModes: ["lend", "swap"], condition: "like_new", availability: [...weekendMornings],
      },
    }),
    // ---- Student B: needs (A's offers fit them: the mutual match) ----
    db.need.create({
      data: {
        id: NEEDS[2], ownerId: b, categoryId: programming,
        title: "Someone to explain Python loops and functions",
        description: "Taking Programming Fundamentals as an elective. I'd swap for SQL help.",
        desiredTypes: ["skill"], acceptableModes: ["skill_exchange", "free_help"], availability: ["tue_evening", "thu_evening"],
      },
    }),
    db.need.create({
      data: {
        id: NEEDS[3], ownerId: b, categoryId: programming,
        title: "Data Structures notes for the midterm",
        description: "Notes on trees and graphs would help most. Digital is fine.",
        desiredTypes: ["digital_resource"], acceptableModes: ["swap", "give_away"],
      },
    }),
    // ---- A pending request from A to B, so B has something to answer ----
    db.exchangeRequest.create({
      data: {
        id: EXCHANGE, listingId: LISTINGS[4], requesterId: a, ownerId: b, mode: "lend",
        note: "Hi! I need it for the embedded systems lab next week. I'd return it by the date below, all parts included.",
        returnDueOn: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 14)),
        events: { create: { actorId: a, type: "requested", toStatus: "pending" } },
      },
    }),
  ]);
  console.log("Added 5 listings, 4 needs and 1 pending request (test data).");
}

async function remove() {
  const exchanges = await db.exchangeRequest.findMany({
    where: { OR: [{ id: EXCHANGE }, { listingId: { in: [...LISTINGS] } }, { offeredListingId: { in: [...LISTINGS] } }] },
    select: { id: true },
  });
  const exchangeIds = exchanges.map((e) => e.id);
  // Reports on the fictional posts go first (they point at them). Staff audit rows about them
  // stay: moderation_actions is insert-only by design and has no foreign key to the posts.
  const [, , , ex, , ls, ns] = await db.$transaction([
    db.report.deleteMany({
      where: { OR: [{ listingId: { in: [...LISTINGS] } }, { needId: { in: [...NEEDS] } }, { exchangeId: { in: exchangeIds } }] },
    }),
    db.contactShare.deleteMany({ where: { exchangeId: { in: exchangeIds } } }),
    db.exchangeEvent.deleteMany({ where: { exchangeId: { in: exchangeIds } } }),
    db.exchangeRequest.deleteMany({ where: { id: { in: exchangeIds } } }),
    db.matchDismissal.deleteMany({ where: { OR: [{ listingId: { in: [...LISTINGS] } }, { needId: { in: [...NEEDS] } }] } }),
    db.listing.deleteMany({ where: { id: { in: [...LISTINGS] } } }),
    db.need.deleteMany({ where: { id: { in: [...NEEDS] } } }),
  ]);
  console.log(`Removed ${ls.count} listings, ${ns.count} needs and ${ex.count} exchanges (test data).`);
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { a: { type: "string" }, b: { type: "string" } },
  });
  if (positionals[0] === "add" && values.a && values.b) return add(values.a, values.b);
  if (positionals[0] === "remove") return remove();
  console.log("Usage:\n  npm run testdata -- add --a <profile id> --b <profile id>\n  npm run testdata -- remove");
  process.exitCode = 1;
}

main()
  .catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
