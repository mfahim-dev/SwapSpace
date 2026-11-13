import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { normalisePhoto } from "../src/services/photoImage.js";

// Real images made on the fly (no fixtures, no real faces).
function image(width: number, height: number, format: "jpeg" | "png" | "webp" | "gif" = "jpeg") {
  return sharp({ create: { width, height, channels: 3, background: { r: 40, g: 120, b: 90 } } })
    .toFormat(format)
    .toBuffer();
}

describe("normalisePhoto", () => {
  it("re-saves any accepted photo as a 512×512 WebP", async () => {
    for (const format of ["jpeg", "png", "webp"] as const) {
      const out = await normalisePhoto(await image(800, 600, format));
      const meta = await sharp(out).metadata();
      expect(meta).toMatchObject({ format: "webp", width: 512, height: 512 });
    }
  });

  it("drops EXIF metadata (camera, GPS) and applies the rotation it asked for", async () => {
    // A portrait photo stored sideways: 600×800 pixels with "rotate 90°" in EXIF.
    const withExif = await sharp(await image(800, 600))
      .withMetadata({ orientation: 6, exif: { IFD0: { Make: "TestCam", Artist: "Someone" } } })
      .jpeg()
      .toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();

    const meta = await sharp(await normalisePhoto(withExif)).metadata();

    expect(meta.exif).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
  });

  it("checks the real type from the bytes, not the name: text and GIFs get 415", async () => {
    await expect(normalisePhoto(Buffer.from("definitely not an image"))).rejects.toMatchObject({
      statusCode: 415,
      code: "UNSUPPORTED_FILE_TYPE",
    });
    await expect(normalisePhoto(await image(600, 600, "gif"))).rejects.toMatchObject({ statusCode: 415 });
  });

  it("refuses photos too small to show a face (400 PHOTO_TOO_SMALL)", async () => {
    await expect(normalisePhoto(await image(800, 200))).rejects.toMatchObject({
      statusCode: 400,
      code: "PHOTO_TOO_SMALL",
    });
  });
});
