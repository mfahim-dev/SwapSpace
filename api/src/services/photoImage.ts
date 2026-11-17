import sharp, { type Metadata } from "sharp";
import { AppError } from "../utils/AppError.js";
import { PHOTO_LIMITS } from "./photoRules.js";

// The upload pipeline's image step. It never trusts the file name or the Content-Type:
// sharp reads the real format from the file's own bytes. The output is a NEW file, so
// nothing from the original survives except the pixels: no EXIF, no GPS location, no
// camera details (sharp drops metadata unless asked to keep it).

const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp"]);

function unsupported(): AppError {
  return new AppError(415, "UNSUPPORTED_FILE_TYPE", "Use a JPEG, PNG or WebP photo");
}

export async function normalisePhoto(input: Buffer): Promise<Buffer> {
  // limitInputPixels: refuse "decompression bombs" (a tiny file claiming a gigantic image).
  const image = sharp(input, { limitInputPixels: 40_000_000, failOn: "error" });
  let meta: Metadata;
  try {
    meta = await image.metadata();
  } catch {
    throw unsupported(); // not an image at all
  }
  if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) throw unsupported();
  // Animated images are not photos of a face.
  if ((meta.pages ?? 1) > 1) throw new AppError(415, "UNSUPPORTED_FILE_TYPE", "Use a still photo, not an animation");

  // Phones store "rotate me" in EXIF instead of turning the pixels; width/height here are
  // before that rotation, which doesn't matter for the smallest side.
  const smallest = Math.min(meta.width ?? 0, meta.height ?? 0);
  if (smallest < PHOTO_LIMITS.minSide) {
    throw new AppError(
      400,
      "PHOTO_TOO_SMALL",
      `The photo is too small. Use one at least ${PHOTO_LIMITS.minSide} × ${PHOTO_LIMITS.minSide} pixels.`,
    );
  }

  try {
    return await image
      .rotate() // apply the EXIF orientation, so the face is upright
      .resize(PHOTO_LIMITS.outputSize, PHOTO_LIMITS.outputSize, { fit: "cover", position: "centre" })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw unsupported(); // a damaged file that only failed while decoding
  }
}
