import { beforeEach, describe, expect, it, vi } from "vitest";
import { getOrCreateMyProfile } from "../src/services/profile.service.js";

// Fake Prisma client: only the two methods the service uses.
const { profileTable } = vi.hoisted(() => ({
  profileTable: { upsert: vi.fn(), findUnique: vi.fn() },
}));
vi.mock("../src/lib/prisma.js", () => ({ prisma: { profile: profileTable } }));

const auth = { userId: "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11", email: "sara@student.example.edu" };
const row = {
  id: auth.userId,
  email: auth.email,
  displayName: null,
  bio: null,
  role: "member",
  accountStatus: "active",
  createdAt: new Date("2026-11-07T10:00:00Z"),
  updatedAt: new Date("2026-11-07T10:00:00Z"),
};
const uniqueViolation = Object.assign(new Error("Unique constraint failed"), { code: "P2002" });

beforeEach(() => {
  profileTable.upsert.mockReset();
  profileTable.findUnique.mockReset();
});

describe("getOrCreateMyProfile", () => {
  it("creates the profile with safe defaults (role/status never come from the client)", async () => {
    profileTable.upsert.mockResolvedValue(row);

    const profile = await getOrCreateMyProfile(auth);

    expect(profileTable.upsert).toHaveBeenCalledWith({
      where: { id: auth.userId },
      create: { id: auth.userId, email: auth.email },
      update: {},
    });
    expect(profile).toMatchObject({ id: auth.userId, role: "member", accountStatus: "active" });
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
