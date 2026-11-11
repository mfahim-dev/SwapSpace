// Change a user's role or account status from the command line.
//
//   npm run account:set -- --email you@cuiatd.edu.pk --role admin
//   npm run account:set -- --email someone@cuiatd.edu.pk --status suspended
//   npm run account:set -- --email someone@cuiatd.edu.pk --status active
//
// Why a command and not an API endpoint? Nobody can make themselves admin through the API,
// so the FIRST admin has to be created by someone who already holds the database
// credentials in api/.env, i.e. the developer. After that, admins manage accounts in the app
// (PATCH /admin/users/:id), which writes an audit row. This command shares the same function
// (changeAccountById: last-admin rule, suspension cancels pending requests) but writes no
// audit row, because whoever runs it already has full database access.
import { parseArgs } from "node:util";
import { z } from "zod";
import { AccountStatus, Role } from "../src/generated/prisma/enums.js";
import { prisma } from "../src/lib/prisma.js";
import { setAccountByEmail } from "../src/services/account.service.js";
import { AppError } from "../src/utils/AppError.js";

const argsSchema = z
  .object({
    email: z.email("--email must be an email address"),
    role: z.enum(Role).optional(),
    status: z.enum(AccountStatus).optional(),
  })
  .refine((args) => args.role || args.status, "Pass --role and/or --status");

async function main() {
  const { values } = parseArgs({
    options: {
      email: { type: "string" },
      role: { type: "string" },
      status: { type: "string" },
    },
  });

  const parsed = argsSchema.safeParse(values);
  if (!parsed.success) {
    console.error("Invalid arguments:");
    for (const issue of parsed.error.issues) console.error(`  - ${issue.message}`);
    console.error(
      `\nUsage: npm run account:set -- --email <email> [--role ${Object.values(Role).join("|")}] [--status ${Object.values(AccountStatus).join("|")}]`,
    );
    process.exitCode = 1;
    return;
  }

  const { email, role, status } = parsed.data;
  const result = await setAccountByEmail({ email, role, accountStatus: status });

  console.log(`Updated ${result.email}`);
  console.log(`  role:   ${result.before.role} -> ${result.after.role}`);
  console.log(`  status: ${result.before.accountStatus} -> ${result.after.accountStatus}`);
  console.log("Takes effect on the user's next request (no need to sign out).");
}

main()
  .catch((err: unknown) => {
    console.error(err instanceof AppError ? `Error: ${err.message}` : err);
    process.exitCode = 1;
  })
  .finally(() => prisma?.$disconnect());
