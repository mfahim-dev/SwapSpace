import { z } from "zod";
import { paginationFields } from "./pagination.js";

// GET /api/v1/matches?needId=&page=&limit=
// Without needId: suggestions for ALL of my open needs (Home, /suggestions).
// With needId: only for that need (my need's page).
export const matchesQuerySchema = z.object({
  needId: z.uuid({ error: "needId must be a need id" }).optional(),
  ...paginationFields,
});

export type MatchesQuery = z.output<typeof matchesQuerySchema>;
