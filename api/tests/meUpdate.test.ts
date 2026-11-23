import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { createApp } from "../src/app.js"; // type only: the helper builds the app
import { updateMyProfile, type MyProfile } from "../src/services/profile.service.js";
import { createTestAuth, SARA_EMAIL, SARA_ID, type TokenOverrides } from "./helpers/testAuth.js";

// Database replaced with a fake; validation, auth and error format are the real code.
vi.mock("../src/services/profile.service.js", () => ({
  getOrCreateMyProfile: vi.fn(),
  updateMyProfile: vi.fn(),
}));
const updateMyProfileMock = vi.mocked(updateMyProfile);

let app: ReturnType<typeof createApp>;
let bearer: (overrides?: TokenOverrides) => Promise<string>;

beforeAll(async () => {
  ({ app, bearer } = await createTestAuth());
});

beforeEach(() => {
  updateMyProfileMock.mockReset();
  // Echo back what the service was asked to save, like the real one would.
  updateMyProfileMock.mockImplementation(async (auth, input) => ({
    ...baseProfile,
    id: auth.userId,
    displayName: input.displayName ?? baseProfile.displayName,
    bio: input.bio === undefined ? baseProfile.bio : input.bio,
  }));
});

const baseProfile: MyProfile = {
  id: SARA_ID,
  email: SARA_EMAIL,
  displayName: null,
  bio: null,
  savedContacts: { whatsapp: null, instagram: null },
  campus: null,
  headline: null,
  programme: null,
  semester: null,
  languages: [],
  gender: null,
  visibility: { programme: "everyone", semester: "everyone", languages: "everyone", gender: "only_me" },
  suggested: { programme: null, semester: null },
  emailNotifications: true,
  photo: { url: null, visibility: "partners", pending: null, decision: null, configured: false },
  role: "member",
  accountStatus: "active",
  viewerCan: { moderate: false, administer: false, manageAdmins: false },
  isSuperAdmin: false,
  deletion: null,
  createdAt: "2026-11-07T10:00:00.000Z",
  updatedAt: "2026-11-07T10:00:00.000Z",
};

async function patchMe(body: unknown) {
  return request(app)
    .patch("/api/v1/me")
    .set("Authorization", await bearer())
    .send(body as object);
}

describe("PATCH /api/v1/me: happy path", () => {
  it("updates display name and bio, returning the profile", async () => {
    const res = await patchMe({ displayName: "Sara K.", bio: "3rd sem CS, happy to help with Python" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      displayName: "Sara K.",
      bio: "3rd sem CS, happy to help with Python",
    });
    expect(updateMyProfileMock).toHaveBeenCalledWith(
      { userId: SARA_ID, email: SARA_EMAIL, role: "member" },
      { displayName: "Sara K.", bio: "3rd sem CS, happy to help with Python" },
    );
  });

  it("can update just one field", async () => {
    await patchMe({ bio: "Only the bio" });

    expect(updateMyProfileMock).toHaveBeenCalledWith(expect.anything(), { bio: "Only the bio" });
  });

  it("cleans up whitespace in the display name", async () => {
    await patchMe({ displayName: "   Sara     Khan  " });

    expect(updateMyProfileMock).toHaveBeenCalledWith(expect.anything(), {
      displayName: "Sara Khan",
    });
  });

  it("accepts names in other scripts (e.g. Urdu)", async () => {
    const res = await patchMe({ displayName: "سارہ خان" });
    expect(res.status).toBe(200);
  });

  it.each([
    ["", null],
    ["   ", null],
    [null, null],
  ])("treats bio %j as clearing the bio", async (bio, saved) => {
    await patchMe({ bio });
    expect(updateMyProfileMock).toHaveBeenCalledWith(expect.anything(), { bio: saved });
  });

  it("keeps line breaks in the bio and normalises Windows line endings", async () => {
    await patchMe({ bio: "Line one\r\nLine two" });
    expect(updateMyProfileMock).toHaveBeenCalledWith(expect.anything(), {
      bio: "Line one\nLine two",
    });
  });
});

describe("PATCH /api/v1/me: users cannot change protected fields", () => {
  it.each([
    { role: "admin" },
    { accountStatus: "active" },
    { email: "someone.else@cuiatd.edu.pk" },
    { id: "11111111-1111-4111-8111-111111111111" },
  ])("rejects %j with 400 and never touches the database", async (body) => {
    const field = Object.keys(body)[0];
    const res = await patchMe({ displayName: "Sara", ...body });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details.issues).toContainEqual({
      field,
      message: "This field can't be set here",
    });
    expect(updateMyProfileMock).not.toHaveBeenCalled();
  });

  it("gives exactly one message for a body of only a protected field (no extra 'send at least one field')", async () => {
    const res = await patchMe({ role: "admin" });

    expect(res.status).toBe(400);
    expect(res.body.error.details.issues).toEqual([{ field: "role", message: "This field can't be set here" }]);
  });
});

describe("PATCH /api/v1/me: invalid input returns 400 with a field message", () => {
  it.each([
    [{ displayName: "" }, "displayName", "Display name must be at least 2 characters"],
    [{ displayName: "   " }, "displayName", "Display name must be at least 2 characters"],
    [{ displayName: "S" }, "displayName", "Display name must be at least 2 characters"],
    [{ displayName: "x".repeat(51) }, "displayName", "Display name can be at most 50 characters"],
    [
      { displayName: "<script>alert(1)</script>" },
      "displayName",
      "Display name can only use letters, numbers, spaces and . ' - _",
    ],
    [{ displayName: null }, "displayName", "Display name must be text"],
    [{ displayName: 42 }, "displayName", "Display name must be text"],
    [{ bio: "x".repeat(301) }, "bio", "Bio can be at most 300 characters"],
    [{ bio: "bad\u0000char" }, "bio", "Bio contains characters that aren't allowed"],
    [{ bio: 123 }, "bio", "Bio must be text or null"],
  ])("%j", async (body, field, message) => {
    const res = await patchMe(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Some fields are invalid",
        details: { issues: [{ field, message }] },
      },
    });
    expect(updateMyProfileMock).not.toHaveBeenCalled();
  });

  it("accepts a campus id, but a campus can't be cleared (it's required)", async () => {
    const campusId = "3e1f6a2b-7c4d-4e8f-9a0b-1c2d3e4f5a6b";
    expect((await patchMe({ campusId })).status).toBe(200);
    expect(updateMyProfileMock).toHaveBeenLastCalledWith(expect.anything(), { campusId });

    for (const bad of [null, "dhamtour"]) {
      const res = await patchMe({ campusId: bad });
      expect(res.status).toBe(400);
      expect(res.body.error.details.issues).toEqual([{ field: "campusId", message: "Choose your campus" }]);
    }
  });

  it("rejects an empty object", async () => {
    const res = await patchMe({});

    expect(res.status).toBe(400);
    expect(res.body.error.details.issues).toEqual([
      {
        field: null,
        message:
          "Send at least one field to update: displayName, bio, whatsapp, instagram, campusId, headline, programme, semester, languages, gender, visibility, photoVisibility, emailNotifications",
      },
    ]);
  });

  it("rejects a body that isn't a JSON object", async () => {
    const res = await patchMe(["displayName", "Sara"]);

    expect(res.status).toBe(400);
    expect(res.body.error.details.issues).toEqual([
      { field: null, message: "Request body must be a JSON object" },
    ]);
  });

  it("rejects a request with no body at all", async () => {
    const res = await request(app).patch("/api/v1/me").set("Authorization", await bearer());

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("allows 50 characters exactly (boundary)", async () => {
    const res = await patchMe({ displayName: "x".repeat(50) });
    expect(res.status).toBe(200);
  });
});

describe("PATCH /api/v1/me: auth comes first", () => {
  it("returns 401 without a token, even with a valid body", async () => {
    const res = await request(app).patch("/api/v1/me").send({ displayName: "Sara" });

    expect(res.status).toBe(401);
    expect(updateMyProfileMock).not.toHaveBeenCalled();
  });

  it("returns 403 for a non-campus email", async () => {
    const res = await request(app)
      .patch("/api/v1/me")
      .set("Authorization", await bearer({ claims: { email: "outsider@gmail.com" } }))
      .send({ displayName: "Outsider" });

    expect(res.status).toBe(403);
    expect(updateMyProfileMock).not.toHaveBeenCalled();
  });

  it("always updates the token's user, whatever id is in the URL or body", async () => {
    const res = await request(app)
      .patch("/api/v1/me?userId=11111111-1111-4111-8111-111111111111")
      .set("Authorization", await bearer())
      .send({ displayName: "Sara" });

    expect(res.status).toBe(200);
    expect(updateMyProfileMock).toHaveBeenCalledWith(
      expect.objectContaining({ userId: SARA_ID }),
      expect.anything(),
    );
  });
});

describe("PATCH /api/v1/me: profile details", () => {
  it("accepts details, de-duplicates languages and keeps the list's order", async () => {
    const res = await patchMe({
      headline: "  BS CS ·   happy to help with Python  ",
      semester: "graduated",
      languages: ["urdu", "english", "urdu"],
      gender: null,
      visibility: { semester: "partners" },
    });

    expect(res.status).toBe(200);
    expect(updateMyProfileMock.mock.calls[0]![1]).toEqual({
      headline: "BS CS · happy to help with Python",
      semester: "graduated",
      languages: ["english", "urdu"],
      gender: null,
      visibility: { semester: "partners" },
    });
  });

  it.each([
    [{ semester: "13" }, "semester"],
    [{ gender: "other" }, "gender"],
    [{ languages: ["klingon"] }, "languages.0"],
    [{ languages: ["english", "urdu", "hindko", "pashto", "punjabi", "sindhi", "arabic"] }, "languages"],
    [{ headline: "x".repeat(81) }, "headline"],
    [{ programme: "x".repeat(81) }, "programme"],
    [{ programme: "B" }, "programme"],
    [{ programme: 42 }, "programme"],
    [{ programmeId: "5a1f6a2b-7c4d-4e8f-9a0b-1c2d3e4f5a6b" }, "programmeId"], // the old field is gone
    [{ visibility: { gender: "friends" } }, "visibility.gender"],
    [{ visibility: { email: "everyone" } }, "visibility.email"],
  ])("rejects %j with a field error on %s", async (body, field) => {
    const res = await patchMe(body);

    expect(res.status).toBe(400);
    expect(res.body.error.details.issues.map((i: { field: string | null }) => i.field)).toContain(field);
    expect(updateMyProfileMock).not.toHaveBeenCalled();
  });
});
