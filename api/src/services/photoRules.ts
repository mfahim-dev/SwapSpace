import { env } from "../config/env.js";

// Profile photo rules in ONE place (spec: docs/profile-photo.md §1). Used by the upload
// pipeline, the moderation routes and GET /profile-options (so the website shows the same
// rules and limits it is held to). The migration's CHECKs mirror the statuses.

export const PHOTO_LIMITS = {
  maxBytes: 5 * 1024 * 1024, // what the API accepts (the website sends a ~100 KB crop)
  minSide: 256, // px: smaller can't show a face clearly
  outputSize: 512, // px: every stored photo is a 512×512 WebP
  types: ["image/jpeg", "image/png", "image/webp"],
  signedUrlSeconds: 60 * 60, // a page's photo links work for an hour
} as const;

// Do new photos wait for a moderator before anyone sees them? OFF for the pilot (user
// decision 2026-11-13: nobody can verify every student in person yet). Turn it on with
// PHOTO_REVIEW=on in api/.env; the queue, the rules and the audit are already built.
export function photoReviewRequired(): boolean {
  return env.PHOTO_REVIEW === "on";
}

// What makes a photo acceptable, shown before upload and to moderators.
export const PHOTO_RULES = [
  "A recent photo of you, on your own",
  "Your face clearly visible and in the middle",
  "No filters, cartoons, logos, AI images or sunglasses",
] as const;

export const PHOTO_CONFIRMATION = "This is a real, recent photo of me, and my face is clearly visible.";

// Why a moderator said no (the student sees the label).
export const PHOTO_REJECT_REASONS = {
  face_not_visible: "Your face isn't clearly visible",
  not_a_real_photo: "It isn't a real photo (cartoon, logo, AI image or heavy filter)",
  more_than_one_person: "More than one person is in it",
  low_quality: "It's too blurry or too dark",
  inappropriate: "It isn't appropriate for a campus profile",
  other: "It doesn't meet the photo rules",
} as const;
export type PhotoRejectReason = keyof typeof PHOTO_REJECT_REASONS;

// Taking down a live photo (e.g. after a report) names the rule it broke.
export const PHOTO_REMOVE_REASONS = PHOTO_REJECT_REASONS;

export const PHOTO_STATUS_LABELS = {
  pending: "Waiting for approval",
  approved: "Approved",
  rejected: "Not approved",
  removed: "Removed by a moderator",
} as const;

export function photoReasonLabel(reason: string | null): string | null {
  return reason ? (PHOTO_REJECT_REASONS[reason as PhotoRejectReason] ?? null) : null;
}

// Where the file lives in the bucket.
export function photoPath(userId: string, photoId: string): string {
  return `${userId}/${photoId}.webp`;
}
