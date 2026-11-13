// One-time setup: creates the PRIVATE Supabase Storage bucket for profile photos.
//   npm run storage:setup
// Safe to run again (an existing bucket is left as it is, and checked to be private).
import { env } from "../src/config/env.js";

const key = env.SUPABASE_SECRET_KEY;
if (!env.SUPABASE_URL || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SECRET_KEY in api/.env first.");
  process.exit(1);
}
const api = `${env.SUPABASE_URL.replace(/\/$/, "")}/storage/v1`;
const headers: Record<string, string> = key.startsWith("sb_")
  ? { apikey: key, "Content-Type": "application/json" }
  : { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

const existing = await fetch(`${api}/bucket/${env.PHOTO_BUCKET}`, { headers });
if (existing.ok) {
  const bucket = (await existing.json()) as { public: boolean };
  if (bucket.public) {
    console.error(`Bucket "${env.PHOTO_BUCKET}" exists but is PUBLIC. Make it private in the Supabase dashboard.`);
    process.exit(1);
  }
  console.log(`Bucket "${env.PHOTO_BUCKET}" already exists and is private. Nothing to do.`);
  process.exit(0);
}

const res = await fetch(`${api}/bucket`, {
  method: "POST",
  headers,
  body: JSON.stringify({
    id: env.PHOTO_BUCKET,
    name: env.PHOTO_BUCKET,
    public: false, // files only through short-lived signed links from our API
    file_size_limit: 1024 * 1024, // stored photos are ~50 KB WebP
    allowed_mime_types: ["image/webp"],
  }),
});
if (!res.ok) {
  console.error(`Couldn't create the bucket (${res.status}): ${await res.text()}`);
  process.exit(1);
}
console.log(`Created the private bucket "${env.PHOTO_BUCKET}".`);
