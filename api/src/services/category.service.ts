import type { Category } from "../generated/prisma/client.js";
import { requireDatabase } from "./profile.service.js";

// What clients see. isActive and sortOrder stay internal: only active categories are
// returned, already in display order. Listed field by field so new columns never leak.
export interface PublicCategory {
  id: string;
  slug: string;
  name: string;
  description: string | null;
}

function toPublicCategory(category: Category): PublicCategory {
  return {
    id: category.id,
    slug: category.slug,
    name: category.name,
    description: category.description,
  };
}

// GET /categories: active categories in display order (sortOrder, then name A-Z).
// A small, fixed set (about a dozen), so no pagination is needed.
export async function listActiveCategories(): Promise<PublicCategory[]> {
  const db = requireDatabase();
  const categories = await db.category.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return categories.map(toPublicCategory);
}
