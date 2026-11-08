// Manage campus meeting places from the command line (until the admin screens in M6).
//
//   npm run spots -- list
//   npm run spots -- add --name "Library entrance" --description "Main doors, ground floor" --order 1
//   npm run spots -- hide --name "Library entrance"
//   npm run spots -- show --name "Library entrance"
//
// Real, public places on campus only (never invented). Spots are hidden, never deleted,
// because exchanges keep pointing to the place they used.
import { parseArgs } from "node:util";
import { prisma } from "../src/lib/prisma.js";
import { addSpot, listAllSpots, setSpotActive, spotInputSchema } from "../src/services/campusSpot.service.js";
import { AppError } from "../src/utils/AppError.js";

const USAGE = `Usage:
  npm run spots -- list
  npm run spots -- add --name "<name>" [--description "<text>"] [--order <0-999>]
  npm run spots -- hide --name "<name>"
  npm run spots -- show --name "<name>"`;

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { name: { type: "string" }, description: { type: "string" }, order: { type: "string" } },
  });
  const command = positionals[0];

  if (command === "list") {
    const spots = await listAllSpots();
    if (spots.length === 0) console.log("No campus spots yet. Add one with: npm run spots -- add --name \"...\"");
    for (const s of spots) {
      console.log(`${s.isActive ? "  " : "x "}${String(s.sortOrder).padStart(3)}  ${s.name}${s.description ? ` - ${s.description}` : ""}${s.isActive ? "" : "  (hidden)"}`);
    }
    return;
  }

  if (command === "add") {
    const parsed = spotInputSchema.safeParse({ name: values.name, description: values.description, sortOrder: values.order });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) console.error(`  - ${issue.path.join(".") || "input"}: ${issue.message}`);
      console.error(`\n${USAGE}`);
      process.exitCode = 1;
      return;
    }
    const spot = await addSpot(parsed.data);
    console.log(`Added "${spot.name}" (order ${spot.sortOrder}). Students can choose it now.`);
    return;
  }

  if ((command === "hide" || command === "show") && values.name) {
    const spot = await setSpotActive(values.name, command === "show");
    console.log(`"${spot.name}" is now ${spot.isActive ? "visible" : "hidden"} in the meeting place picker.`);
    return;
  }

  console.error(USAGE);
  process.exitCode = 1;
}

main()
  .catch((err: unknown) => {
    console.error(err instanceof AppError ? `Error: ${err.message}` : err);
    process.exitCode = 1;
  })
  .finally(() => prisma?.$disconnect());
