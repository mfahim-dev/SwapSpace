import { z } from "zod";

// ?page=2&limit=20. Query strings are always text, so z.coerce turns "2" into 2.
// limit is capped so nobody can ask for 100 000 rows in one request.
export const MAX_PAGE_SIZE = 50;

export const paginationFields = {
  page: z.coerce
    .number({ error: "page must be a number" })
    .int("page must be a whole number")
    .min(1, "page starts at 1")
    .max(10_000, "page is too large")
    .default(1),
  limit: z.coerce
    .number({ error: "limit must be a number" })
    .int("limit must be a whole number")
    .min(1, "limit must be at least 1")
    .max(MAX_PAGE_SIZE, `limit can be at most ${MAX_PAGE_SIZE}`)
    .default(20),
};

// Every paginated list in the API has this shape, so clients write one pager.
export interface Page<T> {
  items: T[];
  page: number;
  limit: number;
  total: number; // matching rows across all pages
  totalPages: number;
}

export function toPage<T>(items: T[], total: number, page: number, limit: number): Page<T> {
  return { items, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}
