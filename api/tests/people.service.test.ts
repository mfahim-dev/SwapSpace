import { beforeEach, describe, expect, it, vi } from "vitest";
import { getPublicProfile } from "../src/services/people.service.js";

const { db } = vi.hoisted(() => ({
  db: {
    profile: { findUnique: vi.fn() },
    exchangeRequest: { findMany: vi.fn() },
    listing: { count: vi.fn() },
    need: { count: vi.fn() },
  },
}));
vi.mock("../src/lib/prisma.js", () => ({ prisma: db }));

// Fictional students.
const SARA = "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11";
const ALI = "1c7a4b63-7b5f-4d9f-8e2f-3a7d2c0b8f22";
const member = { userId: SARA, email: "sara.test@cuiatd.edu.pk", role: "member", accountStatus: "active" } as const;
const moderator = { ...member, role: "moderator" } as const;

const ali = {
  id: ALI,
  email: "ali.test@cuiatd.edu.pk",
  displayName: "Ali Raza",
  headline: "SQL help after class",
  bio: null,
  campus: { id: "c1", slug: "dhamtour", name: "Dhamtour", description: null },
  programme: { id: "p1", code: "BCS", name: "BS Computer Science" },
  semester: "6",
  languages: ["english", "urdu"],
  gender: "male",
  programmeVisibility: "everyone",
  semesterVisibility: "partners",
  languagesVisibility: "everyone",
  genderVisibility: "only_me",
  accountStatus: "active",
  createdAt: new Date("2026-11-01T10:00:00Z"),
};

beforeEach(() => {
  db.profile.findUnique.mockReset().mockResolvedValue(ali);
  db.exchangeRequest.findMany.mockReset().mockResolvedValue([]);
  db.listing.count.mockReset().mockResolvedValue(2);
  db.need.count.mockReset().mockResolvedValue(1);
});

describe("getPublicProfile", () => {
  it("shows another student only what Ali made public", async () => {
    const profile = await getPublicProfile(member, ALI);

    expect(profile.details).toEqual({
      programme: { id: "p1", code: "BCS", name: "BS Computer Science" },
      semester: null, // partners only
      languages: [
        { value: "english", label: "English" },
        { value: "urdu", label: "Urdu" },
      ],
      gender: null, // only me
    });
    expect(profile).toMatchObject({ youExchanged: false, visibility: null, activeListings: 2, openNeeds: 1 });
    expect(profile.viewerCan).toEqual({ report: true, edit: false });
    expect(profile).not.toHaveProperty("email");
  });

  it("shows partners-only details to an exchange partner (accepted or later, either direction)", async () => {
    db.exchangeRequest.findMany.mockResolvedValue([{ requesterId: SARA, ownerId: ALI }]);

    const profile = await getPublicProfile(member, ALI);

    expect(profile.details.semester).toEqual({ value: "6", label: "Semester 6" });
    expect(profile.youExchanged).toBe(true);
    expect(db.exchangeRequest.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: { in: ["accepted", "in_progress", "completed"] } }),
      }),
    );
  });

  it("lets staff see partners-only details but never only-me ones", async () => {
    const profile = await getPublicProfile(moderator, ALI);

    expect(profile.details.semester).not.toBeNull();
    expect(profile.details.gender).toBeNull();
  });

  it("shows the owner everything plus their visibility choices", async () => {
    db.profile.findUnique.mockResolvedValue({ ...ali, id: SARA });

    const profile = await getPublicProfile(member, SARA);

    expect(profile.details.gender).toEqual({ value: "male", label: "Male" });
    expect(profile.visibility).toEqual({
      programme: "everyone",
      semester: "partners",
      languages: "everyone",
      gender: "only_me",
    });
    expect(profile.viewerCan).toEqual({ report: false, edit: true });
    expect(db.exchangeRequest.findMany).not.toHaveBeenCalled();
  });

  it("hides suspended students from members (404) but not from staff", async () => {
    db.profile.findUnique.mockResolvedValue({ ...ali, accountStatus: "suspended" });

    await expect(getPublicProfile(member, ALI)).rejects.toMatchObject({ statusCode: 404 });
    await expect(getPublicProfile(moderator, ALI)).resolves.toMatchObject({ id: ALI });
  });

  it("404s for a profile that was never set up, and for malformed ids", async () => {
    db.profile.findUnique.mockResolvedValue({ ...ali, displayName: null });
    await expect(getPublicProfile(member, ALI)).rejects.toMatchObject({ statusCode: 404 });
    await expect(getPublicProfile(member, "not-a-uuid")).rejects.toMatchObject({ statusCode: 404 });
  });
});
