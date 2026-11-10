import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { listMatches } from "../src/services/match.service.js";
import { AppError } from "../src/utils/AppError.js";
import { createTestAuth, SARA_EMAIL, SARA_ID } from "./helpers/testAuth.js";

// Route-level tests: the service is faked; auth, validation and the error format are real.
vi.mock("../src/services/match.service.js", () => ({ listMatches: vi.fn() }));
const listMock = vi.mocked(listMatches);

let auth: Awaited<ReturnType<typeof createTestAuth>>;
beforeAll(async () => {
  auth = await createTestAuth();
});
beforeEach(() => {
  listMock.mockReset().mockResolvedValue({ items: [], page: 1, limit: 20, total: 0, totalPages: 1 });
});

const NEED_ID = "4a5b6c7d-8e9f-4a0b-9c1d-2e3f4a5b6c71";

async function get(path: string) {
  return request(auth.app).get(path).set("Authorization", await auth.bearer());
}

describe("GET /api/v1/matches", () => {
  it("needs a signed-in campus user (401 without a token)", async () => {
    const res = await request(auth.app).get("/api/v1/matches");

    expect(res.status).toBe(401);
    expect(listMock).not.toHaveBeenCalled();
  });

  it("returns a page for the TOKEN's user, with default paging", async () => {
    const res = await get("/api/v1/matches");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], page: 1, limit: 20, total: 0, totalPages: 1 });
    expect(listMock).toHaveBeenCalledWith(expect.objectContaining({ userId: SARA_ID, email: SARA_EMAIL }), { page: 1, limit: 20 });
  });

  it("passes needId and paging through", async () => {
    await get(`/api/v1/matches?needId=${NEED_ID}&page=2&limit=5`);

    expect(listMock).toHaveBeenCalledWith(expect.anything(), { needId: NEED_ID, page: 2, limit: 5 });
  });

  it("rejects a malformed needId or a limit over the cap (400)", async () => {
    const bad = await get("/api/v1/matches?needId=sql");
    expect(bad.status).toBe(400);
    expect(bad.body.error.details.issues).toEqual([{ field: "needId", message: "needId must be a need id" }]);

    expect((await get("/api/v1/matches?limit=51")).status).toBe(400);
    expect(listMock).not.toHaveBeenCalled();
  });

  it("passes service errors through in the standard format (e.g. a closed need)", async () => {
    listMock.mockRejectedValue(new AppError(409, "NEED_CLOSED", "This need is closed and can't be changed"));

    const res = await get(`/api/v1/matches?needId=${NEED_ID}`);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("NEED_CLOSED");
  });
});
