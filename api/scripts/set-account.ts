// Change a user's role or account status from the command line.
//
//   npm run account:set -- --email you@cuiatd.edu.pk --role admin
//   npm run account:set -- --email someone@cuiatd.edu.pk --status suspended
//   npm run account:set -- --email someone@cuiatd.edu.pk --status active
//   npm run account:set -- --email you@cuiatd.edu.pk --super-admin
//
// --super-admin makes the account THE super admin (an active admin who manages the other
// admins and can't be demoted or suspended), taking the flag from whoever had it. Use it
// once to set up the first super admin, and for recovery if that account is ever lost.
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
import { setAccountByEmail, setSuperAdminByEmail } from "../src/services/account.service.js";
import { AppError } from "../src/utils/AppError.js";

const argsSchema = z
  .object({
    email: z.email("--email must be an email address"),
    role: z.enum(Role).optional(),
    status: z.enum(AccountStatus).optional(),
    "super-admin": z.boolean().optional(),
  })
  .refine((args) => args.role || args.status || args["super-admin"], "Pass --role, --status or --super-admin")
  .refine((args) => !(args["super-admin"] && (args.role || args.status)), "--super-admin can't be combined with --role or --status");

async function main() {
  const { values } = parseArgs({
    options: {
      email: { type: "string" },
      role: { type: "string" },
      status: { type: "string" },
      "super-admin": { type: "boolean" },
    },
  });

  const parsed = argsSchema.safeParse(values);
  if (!parsed.success) {
    console.error("Invalid arguments:");
    for (const issue of parsed.error.issues) console.error(`  - ${issue.message}`);
    console.error(
      `\nUsage: npm run account:set -- --email <email> [--role ${Object.values(Role).join("|")}] [--status ${Object.values(AccountStatus).join("|")}] | [--super-admin]`,
    );
    process.exitCode = 1;
    return;
  }

  const { email, role, status } = parsed.data;
  const result = parsed.data["super-admin"]
    ? await setSuperAdminByEmail(email)
    : await setAccountByEmail({ email, role, accountStatus: status });

  console.log(`Updated ${result.email}`);
  console.log(`  role:   ${result.before.role} -> ${result.after.role}`);
  console.log(`  status: ${result.before.accountStatus} -> ${result.after.accountStatus}`);
  console.log(`  super admin: ${result.before.isSuperAdmin} -> ${result.after.isSuperAdmin}`);
  console.log("Takes effect on the user's next request (no need to sign out).");
}

main()
  .catch((err: unknown) => {
    console.error(err instanceof AppError ? `Error: ${err.message}` : err);
    process.exitCode = 1;
  })
  .finally(() => prisma?.$disconnect());
