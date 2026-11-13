import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { decidePhoto, deleteMyPhoto, listPhotosForReview, uploadMyPhoto } from "../src/services/photo.service.js";
import { createTestAuth, SARA_ID } from "./helpers/testAuth.js";

vi.mock("../src/services/photo.service.js", () => ({
  uploadMyPhoto: vi.fn(),
  deleteMyPhoto: vi.fn(),
  listPhotosForReview: vi.fn(),
  decidePhoto: vi.fn(),
  attachPhotos: vi.fn(),
  photoUrlsFor: vi.fn(async () => new Map()),
  getMyPhoto: vi.fn(),
}));

let auth: Awaited<ReturnType<typeof createTestAuth>>;
beforeAll(async () => {
  auth = await createTestAuth();
});
beforeEach(() => {
  auth.resetAccounts();
  for (const fn of [uploadMyPhoto, deleteMyPhoto, listPhotosForReview, decidePhoto]) vi.mocked(fn).mockReset().mockResolvedValue({} as never);
});

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PHOTO = "3e9c6d85-9d7b-4fb0-8a4b-5c9f4e2d0b44";

async function upload(query: string, body: Buffer, type = "image/jpeg") {
  return request(auth.app)
    .post(`/api/v1/me/photo${query}`)
    .set("Authorization", await auth.bearer())
    .set("Content-Type", type)
    .send(body);
}

describe("POST /api/v1/me/photo", () => {
  it("needs sign-in", async () => {
    const res = await request(auth.app).post("/api/v1/me/photo?visibility=partners&confirmed=true").set("Content-Type", "image/jpeg").send(JPEG);
    expect(res.status).toBe(401);
  });

  it("passes the bytes and the choice to the service (201)", async () => {
    const res = await upload("?visibility=partners&confirmed=true", JPEG);

    expect(res.status).toBe(201);
    const [user, body, query] = vi.mocked(uploadMyPhoto).mock.calls[0]!;
    expect(user.userId).toBe(SARA_ID);
    expect(Buffer.compare(body, JPEG)).toBe(0);
    expect(query).toEqual({ visibility: "partners", confirmed: "true" });
  });

  it("requires the real-photo confirmation and a visibility (400)", async () => {
    const res = await upload("?visibility=only_me", JPEG);

    expect(res.status).toBe(400);
    const fields = res.body.error.details.issues.map((i: { field: string }) => i.field);
    expect(fields).toEqual(expect.arrayContaining(["visibility", "confirmed"]));
    expect(uploadMyPhoto).not.toHaveBeenCalled();
  });

  it("415 for other content types (e.g. a PDF)", async () => {
    const res = await upload("?visibility=partners&confirmed=true", Buffer.from("%PDF-1.7"), "application/pdf");
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe("UNSUPPORTED_FILE_TYPE");
  });

  it("413 for files over 5 MB", async () => {
    const res = await upload("?visibility=partners&confirmed=true", Buffer.alloc(5 * 1024 * 1024 + 1));
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("FILE_TOO_LARGE");
  });
});

describe("DELETE /api/v1/me/photo", () => {
  it("removes the caller's own photo", async () => {
    const res = await request(auth.app).delete("/api/v1/me/photo").set("Authorization", await auth.bearer());
    expect(res.status).toBe(200);
    expect(vi.mocked(deleteMyPhoto).mock.calls[0]![0].userId).toBe(SARA_ID);
  });
});

describe("/api/v1/admin/photos (staff)", () => {
  it("members get 404, as if the area didn't exist", async () => {
    const res = await request(auth.app).get("/api/v1/admin/photos").set("Authorization", await auth.bearer());
    expect(res.status).toBe(404);
    expect(listPhotosForReview).not.toHaveBeenCalled();
  });

  it("moderators see the waiting queue by default", async () => {
    auth.setAccount(SARA_ID, { role: "moderator" });
    const res = await request(auth.app).get("/api/v1/admin/photos").set("Authorization", await auth.bearer());
    expect(res.status).toBe(200);
    expect(vi.mocked(listPhotosForReview).mock.calls[0]![1]).toMatchObject({ status: "pending", page: 1 });
  });

  it("rejecting needs a reason from the list; removing also needs a note", async () => {
    auth.setAccount(SARA_ID, { role: "moderator" });
    const bearer = await auth.bearer();

    const noReason = await request(auth.app).post(`/api/v1/admin/photos/${PHOTO}/reject`).set("Authorization", bearer).send({});
    expect(noReason.status).toBe(400);

    const noNote = await request(auth.app)
      .post(`/api/v1/admin/photos/${PHOTO}/remove`)
      .set("Authorization", bearer)
      .send({ reason: "inappropriate" });
    expect(noNote.status).toBe(400);
    expect(decidePhoto).not.toHaveBeenCalled();

    const ok = await request(auth.app)
      .post(`/api/v1/admin/photos/${PHOTO}/reject`)
      .set("Authorization", bearer)
      .send({ reason: "face_not_visible" });
    expect(ok.status).toBe(200);
    expect(vi.mocked(decidePhoto).mock.calls[0]!.slice(1)).toEqual([PHOTO, "reject", { reason: "face_not_visible" }]);
  });

  it("approving works with no body at all", async () => {
    auth.setAccount(SARA_ID, { role: "admin" });
    const res = await request(auth.app).post(`/api/v1/admin/photos/${PHOTO}/approve`).set("Authorization", await auth.bearer());
    expect(res.status).toBe(200);
  });
});
