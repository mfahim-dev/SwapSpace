import type { Campus } from "../generated/prisma/client.js";
import { requireDatabase } from "./profile.service.js";

// Same pattern as categories: only active campuses, in display order, field by field.
export interface PublicCampus {
  id: string;
  slug: string;
  name: string;
  description: string | null;
}

export function toPublicCampus(campus: Pick<Campus, "id" | "slug" | "name" | "description">): PublicCampus {
  return { id: campus.id, slug: campus.slug, name: campus.name, description: campus.description };
}

// GET /campuses: a tiny fixed list (two today), so no pagination.
export async function listActiveCampuses(): Promise<PublicCampus[]> {
  const campuses = await requireDatabase().campus.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return campuses.map(toPublicCampus);
}
