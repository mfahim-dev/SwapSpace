import { z } from "zod";
import type { CampusSpot } from "../generated/prisma/client.js";
import { collapseWhitespace, CONTROL_CHARS } from "../schemas/text.js";
import { AppError } from "../utils/AppError.js";
import { requireDatabase } from "./profile.service.js";

// Campus meeting places. Students only ever see ACTIVE spots, in display order.
// Admins manage them with `npm run spots` until the admin screens arrive (M6).

export interface PublicCampusSpot {
  id: string;
  name: string;
  description: string | null;
}

export function toPublicSpot(spot: Pick<CampusSpot, "id" | "name" | "description">): PublicCampusSpot {
  return { id: spot.id, name: spot.name, description: spot.description };
}

// GET /campus-spots. A handful of places, so no pagination.
export async function listActiveSpots(): Promise<PublicCampusSpot[]> {
  const spots = await requireDatabase().campusSpot.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return spots.map(toPublicSpot);
}

// ---------------------------------------------------------------------------------------
// Admin (used by scripts/campus-spots.ts; the M6 admin endpoints will reuse these)
// ---------------------------------------------------------------------------------------

export const spotInputSchema = z.object({
  name: z
    .string()
    .trim()
    .overwrite(collapseWhitespace)
    .min(3, "Name must be at least 3 characters")
    .max(60, "Name can be at most 60 characters")
    .refine((v) => !CONTROL_CHARS.test(v), "Name contains characters that aren't allowed"),
  description: z
    .string()
    .trim()
    .overwrite(collapseWhitespace)
    .max(200, "Description can be at most 200 characters")
    .optional()
    .transform((v) => v || null),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export type SpotInput = z.output<typeof spotInputSchema>;

async function findByName(name: string): Promise<CampusSpot | null> {
  // Case-insensitive, so "library entrance" can't be added next to "Library entrance".
  return requireDatabase().campusSpot.findFirst({ where: { name: { equals: name, mode: "insensitive" } } });
}

export async function addSpot(input: SpotInput): Promise<CampusSpot> {
  const existing = await findByName(input.name);
  if (existing) throw new AppError(409, "SPOT_EXISTS", `A spot called "${existing.name}" already exists`);
  return requireDatabase().campusSpot.create({
    data: { name: input.name, description: input.description, sortOrder: input.sortOrder },
  });
}

// Hidden spots disappear from the picker; exchanges that already use one keep showing it.
export async function setSpotActive(name: string, isActive: boolean): Promise<CampusSpot> {
  const spot = await findByName(name.trim());
  if (!spot) throw new AppError(404, "NOT_FOUND", `No spot called "${name}"`);
  return requireDatabase().campusSpot.update({ where: { id: spot.id }, data: { isActive } });
}

export async function listAllSpots(): Promise<CampusSpot[]> {
  return requireDatabase().campusSpot.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
}
