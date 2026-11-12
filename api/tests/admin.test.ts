import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getReportCase,
  listReportCases,
  resolveReportCase,
  restoreListing,
  restoreNeed,
} from "../src/services/moderation.service.js";
import { decideAppeal, listAppeals } from "../src/services/appeal.service.js";
import { createTestAuth, SARA_ID } from "./helpers/testAuth.js";

// The staff area's permission matrix (docs/moderation.md §8): every /admin route for an
// anonymous visitor, a member, a moderator, an admin and a suspended moderator. The service
// is faked; what's tested here is who even reaches it.
vi.mock("../src/services/moderation.service.js", () => ({
  listReportCases: vi.fn(),
  getReportCase: vi.fn(),
  resolveReportCase: vi.fn(),
  restoreListing: vi.fn(),
  restoreNeed: vi.fn(),
}));
vi.mock("../src/services/appeal.service.js", () => ({ listAppeals: vi.fn(), decideAppeal: vi.fn() }));
const services = [listReportCases, getReportCase, resolveReportCase, restoreListing, restoreNeed, listAppeals, decideAppeal].map((fn) =>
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
const note = "Checked the listing and its reports.";
const ROUTES = [
  ["get", "/api/v1/admin/reports", undefined],
  ["get", `/api/v1/admin/reports/${ID}`, undefined],
  ["post", `/api/v1/admin/reports/${ID}/resolve`, { action: "dismiss_reports", reason: "no_rule_broken", note }],
  ["post", `/api/v1/admin/listings/${ID}/restore`, { reason: "hidden_by_mistake", note }],
  ["post", `/api/v1/admin/needs/${ID}/restore`, { reason: "hidden_by_mistake", note }],
  ["get", "/api/v1/admin/appeals", undefined],
  ["post", `/api/v1/admin/appeals/${ID}/decide`, { outcome: "overturned", reason: "hidden_by_mistake", note }],
] as const;

async function call(method: "get" | "post", path: string, body: object | undefined, signedIn = true) {
  let req = request(auth.app)[method](path);
  if (signedIn) req = req.set("Authorization", await auth.bearer());
  return body ? req.send(body) : req;
}

describe("staff area permission matrix", () => {
  it.each(ROUTES)("%s %s: not signed in -> 401", async (method, path, body) => {
    const res = await call(method, path, body, false);
    expect(res.status).toBe(401);
  });

  it.each(ROUTES)("%s %s: member -> 404, exactly like a route that doesn't exist", async (method, path, body) => {
    const res = await call(method, path, body); // Sara is a member by default
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: "NOT_FOUND", message: `Route ${method.toUpperCase()} ${path} does not exist`, details: null } });
    for (const fn of services) expect(fn).not.toHaveBeenCalled();
  });

  it.each(ROUTES)("%s %s: moderator -> reaches the service", async (method, path, body) => {
    auth.setAccount(SARA_ID, { role: "moderator" });
    const res = await call(method, path, body);
    expect(res.status).toBe(200);
    expect(services.some((fn) => fn.mock.calls.length === 1)).toBe(true);
  });

  it.each(ROUTES)("%s %s: admin -> reaches the service", async (method, path, body) => {
    auth.setAccount(SARA_ID, { role: "admin" });
    const res = await call(method, path, body);
    expect(res.status).toBe(200);
  });

  it.each(ROUTES)("%s %s: suspended moderator -> 403, on the very next request", async (method, path, body) => {
    auth.setAccount(SARA_ID, { role: "moderator", accountStatus: "suspended" });
    const res = await call(method, path, body);
    expect(res.status).toBe(403);
    for (const fn of services) expect(fn).not.toHaveBeenCalled();
  });
});

describe("staff routes pass validated input to the service", () => {
  beforeEach(() => auth.setAccount(SARA_ID, { role: "moderator" }));

  it("queue filters", async () => {
    await call("get", "/api/v1/admin/reports?status=resolved&targetType=need&page=2", undefined);
    expect(listReportCases).toHaveBeenCalledWith(
      { userId: SARA_ID, email: "sara.test@cuiatd.edu.pk", role: "moderator" },
      { status: "resolved", targetType: "need", page: 2, limit: 20 },
    );
  });

  it("400 before the service: no note, or the actor in the body", async () => {
    const noNote = await call("post", `/api/v1/admin/reports/${ID}/resolve`, { action: "hide_target", reason: "money" });
    expect(noNote.status).toBe(400);
    const actor = await call("post", `/api/v1/admin/reports/${ID}/resolve`, {
      action: "hide_target",
      reason: "money",
      note,
      actorId: SARA_ID,
    });
    expect(actor.status).toBe(400);
    expect(resolveReportCase).not.toHaveBeenCalled();
  });

  it("appeal queue filters, and the decision's outcome + reason + note", async () => {
    await call("get", "/api/v1/admin/appeals?status=decided&page=2", undefined);
    expect(listAppeals).toHaveBeenCalledWith(
      { userId: SARA_ID, email: "sara.test@cuiatd.edu.pk", role: "moderator" },
      { status: "decided", page: 2, limit: 20 },
    );
    const ok = await call("post", `/api/v1/admin/appeals/${ID}/decide`, { outcome: "upheld", reason: "rule_broken", note });
    expect(ok.status).toBe(200);
    expect(decideAppeal).toHaveBeenCalledWith(expect.objectContaining({ userId: SARA_ID }), ID, { outcome: "upheld", reason: "rule_broken", note });
  });

  it("400 before the service: a reason from the other outcome's list, or no note", async () => {
    const wrongList = await call("post", `/api/v1/admin/appeals/${ID}/decide`, { outcome: "upheld", reason: "hidden_by_mistake", note });
    expect(wrongList.status).toBe(400);
    const noNote = await call("post", `/api/v1/admin/appeals/${ID}/decide`, { outcome: "upheld", reason: "rule_broken" });
    expect(noNote.status).toBe(400);
    expect(decideAppeal).not.toHaveBeenCalled();
  });
});
