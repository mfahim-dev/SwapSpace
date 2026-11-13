import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getPublicProfile } from "../src/services/people.service.js";
import { listActiveProgrammes } from "../src/services/programme.service.js";
import { createTestAuth, SARA_ID } from "./helpers/testAuth.js";

vi.mock("../src/services/programme.service.js", () => ({ listActiveProgrammes: vi.fn() }));
vi.mock("../src/services/people.service.js", () => ({ getPublicProfile: vi.fn() }));
const programmesMock = vi.mocked(listActiveProgrammes);
const profileMock = vi.mocked(getPublicProfile);

let auth: Awaited<ReturnType<typeof createTestAuth>>;
beforeAll(async () => {
  auth = await createTestAuth();
});
beforeEach(() => {
  programmesMock.mockReset();
  profileMock.mockReset();
});

describe("GET /api/v1/profile-options", () => {
  it("is public and sends every value with its label (clients never hard-code them)", async () => {
    const res = await request(auth.app).get("/api/v1/profile-options");

    expect(res.status).toBe(200);
    expect(res.body.semesters).toContainEqual({ value: "graduated", label: "Graduated" });
    expect(res.body.languages[0]).toEqual({ value: "english", label: "English" });
    expect(res.body.genders).toEqual([
      { value: "female", label: "Female" },
      { value: "male", label: "Male" },
    ]);
    expect(res.body.visibilities.map((v: { value: string }) => v.value)).toEqual(["everyone", "partners", "only_me"]);
    expect(res.body.photoVisibilities.map((v: { value: string }) => v.value)).toEqual(["everyone", "partners"]);
    expect(res.body.defaultVisibility.gender).toBe("only_me");
    expect(res.body.limits).toEqual({ headlineMax: 80, bioMax: 300, languagesMax: 6 });
    // The photo rules the upload form shows, and the limits it is held to.
    expect(res.body.photo).toMatchObject({ maxBytes: 5 * 1024 * 1024, minSide: 256, types: ["image/jpeg", "image/png", "image/webp"] });
    expect(res.body.photo.confirmation).toMatch(/real, recent photo of me/);
    expect(res.body.photo.reviewRequired).toBe(false); // pilot default: photos go live at once
    expect(res.body.photo.rejectReasons).toContainEqual({ value: "face_not_visible", label: "Your face isn't clearly visible" });
  });
});

describe("GET /api/v1/programmes", () => {
  it("is public and returns { items }", async () => {
    programmesMock.mockResolvedValue([{ id: "p1", code: "BCS", name: "BS Computer Science" }]);

    const res = await request(auth.app).get("/api/v1/programmes");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [{ id: "p1", code: "BCS", name: "BS Computer Science" }] });
  });
});

describe("GET /api/v1/profiles/:id", () => {
  it("needs sign-in", async () => {
    const res = await request(auth.app).get(`/api/v1/profiles/${SARA_ID}`);
    expect(res.status).toBe(401);
    expect(profileMock).not.toHaveBeenCalled();
  });

  it("passes the viewer from the token to the service", async () => {
    profileMock.mockResolvedValue({ id: SARA_ID } as never);

    const res = await request(auth.app).get(`/api/v1/profiles/${SARA_ID}`).set("Authorization", await auth.bearer());

    expect(res.status).toBe(200);
    expect(profileMock).toHaveBeenCalledWith(expect.objectContaining({ userId: SARA_ID }), SARA_ID);
  });
});
