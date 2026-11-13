import { beforeEach, describe, expect, it, vi } from "vitest";
import { decidePhoto, deleteMyPhoto, photoUrlsFor, uploadMyPhoto } from "../src/services/photo.service.js";

const { db, storage } = vi.hoisted(() => ({
  db: {
    profile: { findUnique: vi.fn(), update: vi.fn() },
    profilePhoto: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    exchangeRequest: { findMany: vi.fn() },
    moderationAction: { create: vi.fn() },
    $transaction: vi.fn(),
  },
  storage: { upload: vi.fn(), remove: vi.fn(), signedUrls: vi.fn() },
}));
vi.mock("../src/lib/prisma.js", () => ({ prisma: db }));
vi.mock("../src/lib/storage.js", () => ({
  photoStorage: () => storage,
  requirePhotoStorage: () => storage,
}));
// Review on or off is a server setting; each test picks one.
const { review } = vi.hoisted(() => ({ review: { on: false } }))
vi.mock("../src/services/photoRules.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/services/photoRules.js")>()),
  photoReviewRequired: () => review.on,
}));
// The image step is tested on its own (photoImage.test.ts).
vi.mock("../src/services/photoImage.js", () => ({ normalisePhoto: vi.fn(async () => Buffer.from("webp")) }));

// Fictional people.
const SARA = "0b6f3a52-6a4e-4c8e-9d1e-2f6c1b9a7e11";
const ALI = "1c7a4b63-7b5f-4d9f-8e2f-3a7d2c0b8f22";
const MOD = "2d8b5c74-8c6a-4eaf-9f3a-4b8e3d1c9a33";
const PHOTO = "3e9c6d85-9d7b-4fb0-8a4b-5c9f4e2d0b44";
const sara = { userId: SARA, email: "sara.test@cuiatd.edu.pk", role: "member", accountStatus: "active" } as const;
const moderator = { userId: MOD, email: "mod.test@cuiatd.edu.pk", role: "moderator", accountStatus: "active" } as const;

beforeEach(() => {
  for (const table of Object.values(db)) {
    if (typeof table === "object") for (const fn of Object.values(table)) (fn as ReturnType<typeof vi.fn>).mockReset();
  }
  for (const fn of Object.values(storage)) fn.mockReset();
  db.$transaction.mockReset().mockImplementation((fn: (tx: unknown) => unknown) => fn(db));
  db.profilePhoto.findMany.mockResolvedValue([]);
  db.profile.findUnique.mockResolvedValue({ photoVisibility: "partners" });
  storage.signedUrls.mockImplementation(async (paths: string[]) => new Map(paths.map((p) => [p, `https://signed/${p}`])));
});

describe("uploadMyPhoto: live at once (PHOTO_REVIEW off, the pilot default)", () => {
  beforeEach(() => {
    review.on = false;
  });

  it("stores the re-saved file as the LIVE photo and replaces the old one (file deleted after commit)", async () => {
    db.profilePhoto.findMany.mockResolvedValueOnce([{ id: "old", storagePath: `${SARA}/old.webp` }]);

    await uploadMyPhoto(sara, Buffer.from("jpeg"), { visibility: "everyone", confirmed: "true" });

    expect(db.profilePhoto.findMany.mock.calls[0]![0].where.status).toEqual({
      in: ["pending", "approved", "rejected", "removed"],
    });
    expect(db.profilePhoto.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: SARA, status: "approved", decidedAt: expect.any(Date) }),
    });
    expect(db.profilePhoto.create.mock.calls[0]![0].data).not.toHaveProperty("decidedByActionId"); // nobody decided
    expect(storage.remove).toHaveBeenCalledWith([`${SARA}/old.webp`]);
  });
});

describe("uploadMyPhoto: with review (PHOTO_REVIEW=on)", () => {
  beforeEach(() => {
    review.on = true;
  });

  it("stores the re-saved file, records it as WAITING and saves who may see it", async () => {
    db.profilePhoto.findMany.mockResolvedValueOnce([]); // nothing to replace

    await uploadMyPhoto(sara, Buffer.from("jpeg"), { visibility: "everyone", confirmed: "true" });

    const [path, body, type] = storage.upload.mock.calls[0]!;
    expect(path).toMatch(new RegExp(`^${SARA}/[0-9a-f-]{36}\\.webp$`)); // in the student's own folder
    expect(body).toEqual(Buffer.from("webp"));
    expect(type).toBe("image/webp");
    expect(db.profilePhoto.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: SARA, storagePath: path }),
    });
    expect(db.profile.update).toHaveBeenCalledWith({ where: { id: SARA }, data: { photoVisibility: "everyone" } });
  });

  it("replaces a photo that was still waiting, deleting its file only after the database change", async () => {
    db.profilePhoto.findMany.mockResolvedValueOnce([{ id: "old", storagePath: `${SARA}/old.webp` }]);

    await uploadMyPhoto(sara, Buffer.from("jpeg"), { visibility: "partners", confirmed: "true" });

    expect(db.profilePhoto.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["old"] } } });
    expect(storage.remove).toHaveBeenCalledWith([`${SARA}/old.webp`]);
    expect(db.profilePhoto.findMany.mock.calls[0]![0].where.status).toEqual({ in: ["pending", "rejected", "removed"] });
  });

  it("deletes the new file again if the database change fails", async () => {
    db.$transaction.mockRejectedValue(new Error("connection lost"));

    await expect(uploadMyPhoto(sara, Buffer.from("jpeg"), { visibility: "partners", confirmed: "true" })).rejects.toThrow(
      "connection lost",
    );
    expect(storage.remove).toHaveBeenCalledWith([storage.upload.mock.calls[0]![0]]);
  });
});

describe("deleteMyPhoto", () => {
  it("removes the live and the waiting photo with their files at once", async () => {
    db.profilePhoto.findMany.mockResolvedValueOnce([
      { id: "a", storagePath: `${SARA}/a.webp` },
      { id: "b", storagePath: `${SARA}/b.webp` },
    ]);

    await deleteMyPhoto(sara);

    expect(db.profilePhoto.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["a", "b"] } } });
    expect(storage.remove).toHaveBeenCalledWith([`${SARA}/a.webp`, `${SARA}/b.webp`]);
  });
});

describe("photoUrlsFor (who sees whose photo)", () => {
  const approved = (userId: string, photoVisibility: string) => ({
    userId,
    storagePath: `${userId}/p.webp`,
    user: { photoVisibility },
  });

  it("everyone-photos for anyone; partners-photos only for exchange partners", async () => {
    const CARA = "4f0d7e96-0e8c-4ac1-9b5c-6d0a5f3e1c55";
    db.profilePhoto.findMany.mockResolvedValue([approved(ALI, "everyone"), approved(CARA, "partners")]);
    db.exchangeRequest.findMany.mockResolvedValue([]); // Sara never exchanged with Cara

    const urls = await photoUrlsFor(sara, [ALI, CARA]);

    expect([...urls.keys()]).toEqual([ALI]);
    expect(db.profilePhoto.findMany.mock.calls[0]![0].where.status).toBe("approved"); // never pending ones
  });

  it("shows a partners-photo once they share an accepted exchange", async () => {
    db.profilePhoto.findMany.mockResolvedValue([approved(ALI, "partners")]);
    db.exchangeRequest.findMany.mockResolvedValue([{ requesterId: SARA, ownerId: ALI }]);

    expect((await photoUrlsFor(sara, [ALI])).get(ALI)).toBe(`https://signed/${ALI}/p.webp`);
  });

  it("staff see partners-photos (to judge reports); you always see your own", async () => {
    db.profilePhoto.findMany.mockResolvedValue([approved(ALI, "partners")]);
    expect((await photoUrlsFor(moderator, [ALI])).has(ALI)).toBe(true);

    db.profilePhoto.findMany.mockResolvedValue([approved(SARA, "partners")]);
    expect((await photoUrlsFor(sara, [SARA])).has(SARA)).toBe(true);
    expect(db.exchangeRequest.findMany).not.toHaveBeenCalled();
  });

  it("falls back to initials (no URLs) when storage can't sign links", async () => {
    db.profilePhoto.findMany.mockResolvedValue([approved(ALI, "everyone")]);
    storage.signedUrls.mockRejectedValue(new Error("storage down"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect((await photoUrlsFor(sara, [ALI])).size).toBe(0);
  });
});

describe("decidePhoto", () => {
  const pending = {
    id: PHOTO,
    userId: ALI,
    storagePath: `${ALI}/new.webp`,
    status: "pending",
    reason: null,
    createdAt: new Date(),
    decidedAt: null,
    user: { id: ALI, displayName: "Ali Raza", email: "ali.test@cuiatd.edu.pk", photoVisibility: "everyone" },
  };

  beforeEach(() => {
    db.profilePhoto.findUnique.mockResolvedValue(pending);
    db.profilePhoto.findUniqueOrThrow.mockResolvedValue({ ...pending, status: "approved" });
    db.moderationAction.create.mockResolvedValue({ id: "action-1" });
  });

  it("approving makes it the live photo, replacing the old one (file deleted after commit), audited", async () => {
    db.profilePhoto.findFirst.mockResolvedValue({ id: "old", storagePath: `${ALI}/old.webp` });

    await decidePhoto(moderator, PHOTO, "approve", {});

    expect(db.moderationAction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "approve_photo", targetType: "profile_photo", targetId: PHOTO, reason: null }),
      select: { id: true },
    });
    expect(db.profilePhoto.delete).toHaveBeenCalledWith({ where: { id: "old" } });
    expect(db.profilePhoto.update).toHaveBeenCalledWith({
      where: { id: PHOTO, status: "pending" },
      data: expect.objectContaining({ status: "approved", decidedByActionId: "action-1" }),
    });
    expect(storage.remove).toHaveBeenCalledWith([`${ALI}/old.webp`]);
  });

  it("rejecting keeps the reason for the student and deletes the file", async () => {
    await decidePhoto(moderator, PHOTO, "reject", { reason: "face_not_visible" });

    expect(db.profilePhoto.update).toHaveBeenCalledWith({
      where: { id: PHOTO, status: "pending" },
      data: expect.objectContaining({ status: "rejected", storagePath: null, reason: "face_not_visible" }),
    });
    expect(storage.remove).toHaveBeenCalledWith([`${ALI}/new.webp`]);
  });

  it("nobody decides about their own photo (403 OWN_CASE)", async () => {
    db.profilePhoto.findUnique.mockResolvedValue({ ...pending, userId: MOD });

    await expect(decidePhoto(moderator, PHOTO, "approve", {})).rejects.toMatchObject({ statusCode: 403, code: "OWN_CASE" });
    expect(db.moderationAction.create).not.toHaveBeenCalled();
  });

  it("409 PHOTO_DECIDED when it was already handled, or another moderator was faster", async () => {
    db.profilePhoto.findUnique.mockResolvedValue({ ...pending, status: "rejected" });
    await expect(decidePhoto(moderator, PHOTO, "approve", {})).rejects.toMatchObject({ statusCode: 409, code: "PHOTO_DECIDED" });

    db.profilePhoto.findUnique.mockResolvedValue(pending);
    db.profilePhoto.update.mockRejectedValue(Object.assign(new Error("not found"), { code: "P2025" }));
    await expect(decidePhoto(moderator, PHOTO, "approve", {})).rejects.toMatchObject({ statusCode: 409, code: "PHOTO_DECIDED" });
  });

  it("only a live photo can be removed", async () => {
    await expect(decidePhoto(moderator, PHOTO, "remove", { reason: "inappropriate", note: "Reported twice, checked." })).rejects.toMatchObject({
      statusCode: 409,
    });
  });
});
