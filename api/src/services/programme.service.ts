import { requireDatabase, toPublicProgramme, type PublicProgramme } from "./profile.service.js";

// GET /programmes: active programmes in display order (the profile picker). A short list
// managed by admins (/admin/programmes), so no pagination.
export async function listActiveProgrammes(): Promise<PublicProgramme[]> {
  const rows = await requireDatabase().programme.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return rows.map(toPublicProgramme);
}
