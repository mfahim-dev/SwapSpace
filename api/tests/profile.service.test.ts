import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UpdateMyProfileInput } from "../src/schemas/profile.schema.js";
import {
  getAccountForAuth,
  getOrCreateMyProfile,
  requireCompleteProfile,
  updateMyProfile,
} from "../src/services/profile.service.js";

// Fake Prisma client: only the methods the service uses.
const { profileTable, campusTable, queryRaw } = vi.hoisted(() => ({
  profileTable: { upsert: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  campusTable: { findFirst: vi.fn() },
  queryRaw: vi.fn(), // the classmates' programme suggestion
}));
vi.mock("../src/lib/prisma.js", () => ({
  prisma: { profile: profileTable, campus: campusTable, $queryRaw: queryRaw },
}));

const auth = { userId: "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11", email: "sara.test@cuiatd.edu.pk" };
const row = {
  id: auth.userId,
  email: auth.email,
  displayName: null,
  bio: null,
  role: "member",
  accountStatus: "active",
  campusId: null,
  campus: null,
  headline: null,
  programme: null,
  semester: null,
  languages: [],
  gender: null,
  programmeVisibility: "everyone",
  semesterVisibility: "everyone",
  languagesVisibility: "everyone",
  genderVisibility: "only_me",
  createdAt: new Date("2026-11-07T10:00:00Z"),
  updatedAt: new Date("2026-11-07T10:00:00Z"),
};
const uniqueViolation = Object.assign(new Error("Unique constraint failed"), { code: "P2002" });

beforeEach(() => {
  profileTable.upsert.mockReset();
  profileTable.findUnique.mockReset();
  profileTable.update.mockReset();
  campusTable.findFirst.mockReset();
  queryRaw.mockReset().mockResolvedValue([]);
});

describe("getOrCreateMyProfile", () => {
  it("creates the profile with safe defaults (role/status never come from the client)", async () => {
    profileTable.upsert.mockResolvedValue(row);

    const profile = await getOrCreateMyProfile(auth);

    expect(profileTable.upsert).toHaveBeenCalledWith({
      where: { id: auth.userId },
      create: { id: auth.userId, email: auth.email },
      update: {},
      include: { campus: true },
    });
    expect(profile).toMatchObject({
      id: auth.userId,
      role: "member",
      accountStatus: "active",
      viewerCan: { moderate: false, administer: false },
    });
    expect(profile.createdAt).toBe("2026-11-07T10:00:00.000Z");
  });

  it("returns the existing row when a concurrent first request inserted it first", async () => {
    profileTable.upsert.mockRejectedValue(uniqueViolation);
    profileTable.findUnique.mockResolvedValue(row);

    await expect(getOrCreateMyProfile(auth)).resolves.toMatchObject({ id: auth.userId });
  });

  it("returns 409 EMAIL_IN_USE when the email belongs to a different user id", async () => {
    profileTable.upsert.mockRejectedValue(uniqueViolation);
    profileTable.findUnique.mockResolvedValue(null);

    await expect(getOrCreateMyProfile(auth)).rejects.toMatchObject({
      statusCode: 409,
      code: "EMAIL_IN_USE",
    });
  });

  it("lets unexpected database errors bubble up (they become a 500)", async () => {
    profileTable.upsert.mockRejectedValue(new Error("connection lost"));

    await expect(getOrCreateMyProfile(auth)).rejects.toThrow("connection lost");
  });
});

describe("updateMyProfile", () => {
  it("makes sure the profile exists, then updates only the caller's row", async () => {
    profileTable.upsert.mockResolvedValue(row);
    profileTable.update.mockResolvedValue({ ...row, displayName: "Sara K." });

    const profile = await updateMyProfile(auth, { displayName: "Sara K." });

    expect(profileTable.upsert).toHaveBeenCalled(); // PATCH before any GET still works
    expect(profileTable.update).toHaveBeenCalledWith({
      where: { id: auth.userId },
      data: expect.objectContaining({ displayName: "Sara K.", bio: undefined }), // undefined = Prisma leaves bio alone
      include: { campus: true },
    });
    expect(profile.displayName).toBe("Sara K.");
  });

  it("never writes protected fields, even if bad input got past validation", async () => {
    profileTable.upsert.mockResolvedValue(row);
    profileTable.update.mockResolvedValue(row);
    // Simulates a future bug where the schema let extra fields through.
    const sneaky = { displayName: "Sara", role: "admin", accountStatus: "active" } as UpdateMyProfileInput;

    await updateMyProfile(auth, sneaky);

    const { data } = profileTable.update.mock.calls[0]![0];
    // Only the user-editable columns, by name; role/accountStatus never appear.
    expect(Object.keys(data).sort()).toEqual([
      "bio",
      "campusId",
      "displayName",
      "emailNotifications",
      "gender",
      "genderVisibility",
      "headline",
      "instagramHandle",
      "languages",
      "languagesVisibility",
      "photoVisibility",
      "programme",
      "programmeVisibility",
      "semester",
      "semesterVisibility",
      "whatsappE164",
    ]);
    expect(data).not.toHaveProperty("role");
  });
});

describe("updateMyProfile: campus", () => {
  const DHAMTOUR = { id: "3e1f6a2b-7c4d-4e8f-9a0b-1c2d3e4f5a6b", slug: "dhamtour", name: "Dhamtour", description: "The new campus" };

  it("saves an active campus and returns it on the profile", async () => {
    profileTable.upsert.mockResolvedValue(row);
    campusTable.findFirst.mockResolvedValue({ id: DHAMTOUR.id });
    profileTable.update.mockResolvedValue({ ...row, campusId: DHAMTOUR.id, campus: { ...DHAMTOUR, isActive: true } });

    const profile = await updateMyProfile(auth, { campusId: DHAMTOUR.id });

    expect(campusTable.findFirst).toHaveBeenCalledWith({ where: { id: DHAMTOUR.id, isActive: true }, select: { id: true } });
    expect(profileTable.update.mock.calls[0]![0].data.campusId).toBe(DHAMTOUR.id);
    // Only the public campus fields go out (no isActive, sortOrder...).
    expect(profile.campus).toEqual(DHAMTOUR);
  });

  it("rejects an unknown or hidden campus with a field error (400), writing nothing", async () => {
    profileTable.upsert.mockResolvedValue(row);
    campusTable.findFirst.mockResolvedValue(null);

    await expect(updateMyProfile(auth, { campusId: DHAMTOUR.id })).rejects.toMatchObject({
      statusCode: 400,
      details: { issues: [{ field: "campusId" }] },
    });
    expect(profileTable.update).not.toHaveBeenCalled();
  });
});

describe("requireCompleteProfile (display name + campus)", () => {
  it("passes when both are set, and names what's missing otherwise", async () => {
    profileTable.findUnique.mockResolvedValueOnce({ displayName: "Sara K.", campusId: "c" });
    await expect(requireCompleteProfile(auth.userId, "posting a need")).resolves.toBeUndefined();

    profileTable.findUnique.mockResolvedValueOnce({ displayName: null, campusId: null });
    await expect(requireCompleteProfile(auth.userId, "posting a need")).rejects.toMatchObject({
      statusCode: 409,
      code: "PROFILE_INCOMPLETE",
      message: "Add a display name and your campus to your profile before posting a need",
      details: { missing: ["displayName", "campusId"] },
    });

    profileTable.findUnique.mockResolvedValueOnce(null); // no row yet = nothing set
    await expect(requireCompleteProfile(auth.userId, "posting a need")).rejects.toMatchObject({
      details: { missing: ["displayName", "campusId"] },
    });
  });
});

describe("getAccountForAuth", () => {
  it("returns role and status, creating the profile on first visit", async () => {
    profileTable.upsert.mockResolvedValue({ ...row, role: "moderator" });

    await expect(getAccountForAuth(auth)).resolves.toEqual({
      role: "moderator",
      accountStatus: "active",
    });
    expect(profileTable.upsert).toHaveBeenCalled();
  });
});

describe("updateMyProfile: details", () => {
  it("saves details (programme as typed text) and maps each visibility to its column", async () => {
    profileTable.upsert.mockResolvedValue(row);
    profileTable.update.mockResolvedValue({ ...row, programme: "BS Computer Science", genderVisibility: "partners" });

    const profile = await updateMyProfile(auth, {
      programme: "BS Computer Science",
      semester: "6",
      languages: ["english", "urdu"],
      visibility: { gender: "partners" },
    });

    const { data } = profileTable.update.mock.calls[0]![0];
    expect(data).toMatchObject({
      programme: "BS Computer Science",
      semester: "6",
      languages: ["english", "urdu"],
      genderVisibility: "partners",
    });
    expect(data.programmeVisibility).toBeUndefined(); // not sent = unchanged
    expect(profile.programme).toBe("BS Computer Science");
    expect(profile.visibility.gender).toBe("partners");
  });

  it("clears the programme with null", async () => {
    profileTable.upsert.mockResolvedValue({ ...row, programme: "BS Computer Science" });
    profileTable.update.mockResolvedValue(row);

    await updateMyProfile(auth, { programme: null });

    expect(profileTable.update.mock.calls[0]![0].data.programme).toBeNull();
  });
});

describe("getOrCreateMyProfile: suggestions from the registration number", () => {
  it("suggests what classmates with the same code typed, and a semester", async () => {
    profileTable.upsert.mockResolvedValue({ ...row, email: "sp24-bcs-084@cuiatd.edu.pk" });
    queryRaw.mockResolvedValue([{ programme: "BS Computer Science" }]);

    const profile = await getOrCreateMyProfile(auth);

    // Tagged template: [strings, ...values]. Values are parameters, never pasted into the SQL.
    const [strings, ...values] = queryRaw.mock.calls[0]!;
    const sql = (strings as string[]).join("?");
    expect(values).toEqual(["^(fa|sp)[0-9]{2}-bcs-", 2]);
    expect(sql).toContain(`"programme_visibility" = 'everyone'`); // never someone's private detail
    expect(sql).toContain(`"account_status" = 'active'`);
    expect(sql).toMatch(/HAVING count\(\*\) >= \?/); // at least two people typed it
    expect(profile.suggested.programme).toBe("BS Computer Science");
    expect(profile.suggested.semester).toMatch(/^\d+$/);
  });

  it("suggests no programme when no name is shared by enough classmates", async () => {
    profileTable.upsert.mockResolvedValue({ ...row, email: "sp24-bcs-084@cuiatd.edu.pk" });

    const profile = await getOrCreateMyProfile(auth);

    expect(profile.suggested.programme).toBeNull();
  });

  it("suggests nothing for fields already filled in", async () => {
    profileTable.upsert.mockResolvedValue({ ...row, email: "sp24-bcs-084@cuiatd.edu.pk", programme: "BS CS", semester: "5" });

    const profile = await getOrCreateMyProfile(auth);

    expect(queryRaw).not.toHaveBeenCalled();
    expect(profile.suggested).toEqual({ programme: null, semester: null });
  });

  it("does not look anything up for emails that aren't registration numbers", async () => {
    profileTable.upsert.mockResolvedValue(row); // sara.test@...

    await getOrCreateMyProfile(auth);

    expect(queryRaw).not.toHaveBeenCalled();
  });
});
