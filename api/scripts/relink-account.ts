// Recovery: gives a SwapSpace profile its sign-in back after the Supabase Auth user was
// deleted (dashboard -> Authentication -> Users -> Delete) and the student signed up again.
//
//   npm run account:relink -- --email you@cuiatd.edu.pk
//
// Why this is needed: a profile's id IS the Supabase Auth user's id (the token's "sub").
// Deleting the Auth user doesn't delete the profile (it owns posts, exchanges and audit rows),
// and signing up again creates an Auth user with a NEW id. The email is then held by the old
// profile, so the API answers 409 EMAIL_IN_USE ("This email is linked to another profile").
//
// What it does: deletes the new, empty Auth user and creates it again with the OLD id, so the
// profile and everything attached to it (role, posts, exchanges, audit history) is untouched.
// Supabase can't copy a password from one user to another, so the command asks for one.
// Safe to run again: if the Auth user is already missing, it only creates it.
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { z } from "zod";
import { env } from "../src/config/env.js";
import { prisma } from "../src/lib/prisma.js";

const MIN_PASSWORD_LENGTH = 8;

// Asks questions without showing what is typed (so the password isn't left on screen).
// One reader for all questions: a second reader would lose input the first already buffered.
function hiddenPrompt() {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const lines = rl[Symbol.asyncIterator](); // answers in order, also when input is piped
  let muted = false;
  const output = rl as unknown as { _writeToOutput: (text: string) => void };
  const write = output._writeToOutput.bind(rl);
  output._writeToOutput = (text) => {
    if (!muted) write(text);
  };
  return {
    async ask(question: string): Promise<string> {
      muted = false;
      process.stdout.write(question);
      muted = true;
      const { value } = await lines.next();
      muted = false;
      process.stdout.write("\n");
      return typeof value === "string" ? value : "";
    },
    close: () => rl.close(),
  };
}

async function main() {
  const { values } = parseArgs({ options: { email: { type: "string" } } });
  const parsed = z.email().safeParse(values.email);
  if (!parsed.success) {
    console.error("Usage: npm run account:relink -- --email <email>");
    process.exitCode = 1;
    return;
  }
  const email = parsed.data.toLowerCase();

  const key = env.SUPABASE_SECRET_KEY;
  if (!prisma || !env.SUPABASE_URL || !key) {
    console.error("Set DATABASE_URL, SUPABASE_URL and SUPABASE_SECRET_KEY in api/.env first.");
    process.exitCode = 1;
    return;
  }
  const authAdmin = `${env.SUPABASE_URL.replace(/\/$/, "")}/auth/v1/admin/users`;
  const headers: Record<string, string> = key.startsWith("sb_")
    ? { apikey: key, "Content-Type": "application/json" }
    : { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

  const profile = await prisma.profile.findUnique({ where: { email }, select: { id: true, displayName: true } });
  if (!profile) {
    console.error(`No profile uses ${email}. Nothing to relink: just sign in.`);
    process.exitCode = 1;
    return;
  }

  // Read-only look at Supabase's own users table (all changes go through its admin API).
  const authUsers = await prisma.$queryRaw<{ id: string }[]>`
    select id::text from auth.users where lower(email) = ${email}`;
  if (authUsers.some((user) => user.id === profile.id)) {
    console.log(`${email} already signs in to its own profile. Nothing to do.`);
    return;
  }
  const stray = authUsers[0]; // the re-created sign-in with the new id (the email is unique there)
  if (stray && (await prisma.profile.findUnique({ where: { id: stray.id }, select: { id: true } }))) {
    console.error("The new sign-in already has a profile of its own. Not touching anything.");
    process.exitCode = 1;
    return;
  }

  console.log(`Profile:  ${profile.displayName ?? "(no name)"} <${email}>  id ${profile.id}`);
  console.log(stray ? `Sign-in:  id ${stray.id} (new, no profile) -> will be replaced` : "Sign-in:  missing -> will be created");

  const prompt = hiddenPrompt();
  const password = await prompt.ask(`New password for ${email} (at least ${MIN_PASSWORD_LENGTH} characters): `);
  const repeated = password.length >= MIN_PASSWORD_LENGTH ? await prompt.ask("Type it again: ") : "";
  prompt.close();
  if (password.length < MIN_PASSWORD_LENGTH) {
    console.error("Too short. Nothing was changed.");
    process.exitCode = 1;
    return;
  }
  if (repeated !== password) {
    console.error("The two passwords differ. Nothing was changed.");
    process.exitCode = 1;
    return;
  }

  if (stray) {
    // The email must be free before a user with the old id can be created.
    const removed = await fetch(`${authAdmin}/${stray.id}`, { method: "DELETE", headers });
    if (!removed.ok) {
      console.error(`Couldn't delete the new sign-in (${removed.status}): ${await removed.text()}`);
      process.exitCode = 1;
      return;
    }
  }

  const created = await fetch(authAdmin, {
    method: "POST",
    headers,
    // email_confirm: the address was already confirmed by the code sent at sign-up.
    body: JSON.stringify({ id: profile.id, email, password, email_confirm: true }),
  });
  if (!created.ok) {
    console.error(`Couldn't create the sign-in (${created.status}): ${await created.text()}`);
    console.error("Run the same command again to retry (the profile is untouched).");
    process.exitCode = 1;
    return;
  }
  const user = (await created.json()) as { id: string };
  if (user.id !== profile.id) {
    console.error(`Supabase created the sign-in with a different id (${user.id}). Tell the developer.`);
    process.exitCode = 1;
    return;
  }
  console.log(`Done. ${email} signs in to its old profile again with the new password.`);
}

try {
  await main();
} finally {
  await prisma?.$disconnect();
}
