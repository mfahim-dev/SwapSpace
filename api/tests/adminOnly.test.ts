import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createCategory,
  createProgramme,
  createSpot,
  handOverSuperAdmin,
  listAllCategories,
  listAllProgrammes,
  listAllSpotsForAdmin,
  listAudit,
  listUsers,
  updateCategory,
  updateProgramme,
  updateSpot,
  updateUser,
} from "../src/services/admin.service.js";
import { createTestAuth, SARA_ID } from "./helpers/testAuth.js";

// Permission matrix for the ADMIN-ONLY routes (docs/moderation.md §1, §8): member 404 (the
// area doesn't exist for them), moderator 403 (they know it exists), admin through,
// suspended admin 403. The service is faked; this tests who reaches it.
vi.mock("../src/services/admin.service.js", () => ({
  listUsers: vi.fn(),
  updateUser: vi.fn(),
  listAllCategories: vi.fn(),
  createCategory: vi.fn(),
  updateCategory: vi.fn(),
  listAllSpotsForAdmin: vi.fn(),
  createSpot: vi.fn(),
  updateSpot: vi.fn(),
  handOverSuperAdmin: vi.fn(),
  listAudit: vi.fn(),
  listAllProgrammes: vi.fn(),
  createProgramme: vi.fn(),
  updateProgramme: vi.fn(),
}));
const services = [listUsers, updateUser, listAllCategories, createCategory, updateCategory, listAllSpotsForAdmin, createSpot, updateSpot, listAudit, handOverSuperAdmin, listAllProgrammes, createProgramme, updateProgramme].map((fn) =>
  vi.mocked(fn),
);

let auth: Awaited<ReturnType<typeof createTestAuth>>;
beforeAll(async () => {
  auth = await createTestAuth();
});
beforeEach(() => {
  auth.resetAccounts();
  for (const fn of services) fn.mockReset().mockResolvedValue({} as never);
});

const ID = "dddddddd-0000-4000-8000-000000000001";
const note = "Agreed with the department for the pilot.";
const ROUTES = [
  ["get", "/api/v1/admin/users", undefined, 200],
  ["patch", `/api/v1/admin/users/${ID}`, { role: "moderator", reason: "appointed", note }, 200],
  ["post", "/api/v1/admin/super-admin/transfer", { userId: ID, reason: "leaving", note }, 200],
  ["get", "/api/v1/admin/categories", undefined, 200],
  ["post", "/api/v1/admin/categories", { slug: "data-structures", name: "Data structures" }, 201],
  ["patch", `/api/v1/admin/categories/${ID}`, { isActive: false }, 200],
  ["get", "/api/v1/admin/campus-spots", undefined, 200],
  ["post", "/api/v1/admin/campus-spots", { name: "Library entrance" }, 201],
  ["patch", `/api/v1/admin/campus-spots/${ID}`, { isActive: false }, 200],
  ["get", "/api/v1/admin/programmes", undefined, 200],
  ["post", "/api/v1/admin/programmes", { code: "BCS", name: "BS Computer Science" }, 201],
  ["patch", `/api/v1/admin/programmes/${ID}`, { isActive: false }, 200],
  ["get", "/api/v1/admin/audit", undefined, 200],
] as const;

async function call(method: "get" | "post" | "patch", path: string, body: object | undefined) {
  const req = request(auth.app)[method](path).set("Authorization", await auth.bearer());
  return body ? req.send(body) : req;
}

describe("admin-only routes", () => {
  it.each(ROUTES)("%s %s: member -> 404", async (method, path, body) => {
    expect((await call(method, path, body)).status).toBe(404);
  });

  it.each(ROUTES)("%s %s: moderator -> 403, service never called", async (method, path, body) => {
    auth.setAccount(SARA_ID, { role: "moderator" });
    const res = await call(method, path, body);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
    for (const fn of services) expect(fn).not.toHaveBeenCalled();
  });

  it.each(ROUTES)("%s %s: admin -> %s", async (method, path, body, status) => {
    auth.setAccount(SARA_ID, { role: "admin" });
    expect((await call(method, path, body)).status).toBe(status);
  });

  it.each(ROUTES)("%s %s: suspended admin -> 403", async (method, path, body) => {
    auth.setAccount(SARA_ID, { role: "admin", accountStatus: "suspended" });
    expect((await call(method, path, body)).status).toBe(403);
    for (const fn of services) expect(fn).not.toHaveBeenCalled();
  });
});

describe("admin input validation (before the service)", () => {
  beforeEach(() => auth.setAccount(SARA_ID, { role: "admin" }));

  it("one account change at a time, with a reason from the right list", async () => {
    const both = await call("patch", `/api/v1/admin/users/${ID}`, { role: "admin", accountStatus: "suspended", reason: "appointed", note });
    expect(both.status).toBe(400);
    const wrongList = await call("patch", `/api/v1/admin/users/${ID}`, { accountStatus: "suspended", reason: "appointed", note });
    expect(wrongList.body.error.details.issues).toEqual([{ field: "reason", message: "Choose one of the reasons" }]);
    const ok = await call("patch", `/api/v1/admin/users/${ID}`, { accountStatus: "suspended", reason: "harassment", note });
    expect(ok.status).toBe(200);
    expect(updateUser).toHaveBeenCalledTimes(1);
  });

  it("category slugs are lowercase-with-hyphens and can't be changed later", async () => {
    expect((await call("post", "/api/v1/admin/categories", { slug: "Data Structures", name: "Data structures" })).status).toBe(400);
    expect((await call("patch", `/api/v1/admin/categories/${ID}`, { slug: "new-slug" })).status).toBe(400);
    expect((await call("patch", `/api/v1/admin/categories/${ID}`, { note: "only a note" })).status).toBe(400); // nothing to change
    expect(createCategory).not.toHaveBeenCalled();
    expect(updateCategory).not.toHaveBeenCalled();
  });

  it("audit filter takes known action codes only", async () => {
    expect((await call("get", "/api/v1/admin/audit?action=delete_everything", undefined)).status).toBe(400);
    await call("get", "/api/v1/admin/audit?action=hide_listing&page=2", undefined);
    expect(listAudit).toHaveBeenCalledWith({ action: "hide_listing", page: 2, limit: 20 });
  });
});
