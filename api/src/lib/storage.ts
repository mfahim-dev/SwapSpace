import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

// A tiny client for Supabase Storage's REST API (private bucket for profile photos). Plain
// fetch, so no extra dependency. The secret key stays on the server (api/.env); browsers
// only ever receive short-lived SIGNED links to single files.

export interface PhotoStorage {
  upload(path: string, body: Buffer, contentType: string): Promise<void>;
  remove(paths: string[]): Promise<void>;
  // path -> full signed URL (missing files are left out)
  signedUrls(paths: string[], expiresInSeconds: number): Promise<Map<string, string>>;
}

function notConfigured(): AppError {
  return new AppError(503, "PHOTOS_NOT_CONFIGURED", "Profile photos aren't set up on this server yet");
}

function headers(key: string, extra: Record<string, string> = {}): Record<string, string> {
  // New "sb_secret_..." keys go in the apikey header only; legacy service_role JWTs in both.
  return key.startsWith("sb_") ? { apikey: key, ...extra } : { apikey: key, Authorization: `Bearer ${key}`, ...extra };
}

export function createSupabaseStorage(baseUrl: string, key: string, bucket: string): PhotoStorage {
  const api = `${baseUrl.replace(/\/$/, "")}/storage/v1`;
  const objectUrl = (path: string) => `${api}/object/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`;

  async function check(res: Response, what: string) {
    if (res.ok) return;
    const text = await res.text().catch(() => "");
    throw new Error(`Storage ${what} failed (${res.status}): ${text.slice(0, 200)}`);
  }

  return {
    async upload(path, body, contentType) {
      const res = await fetch(objectUrl(path), {
        method: "POST",
        headers: headers(key, { "Content-Type": contentType, "x-upsert": "false", "Cache-Control": "3600" }),
        body: new Uint8Array(body),
      });
      await check(res, "upload");
    },
    async remove(paths) {
      if (paths.length === 0) return;
      const res = await fetch(`${api}/object/${bucket}`, {
        method: "DELETE",
        headers: headers(key, { "Content-Type": "application/json" }),
        body: JSON.stringify({ prefixes: paths }),
      });
      await check(res, "delete");
    },
    async signedUrls(paths, expiresIn) {
      const out = new Map<string, string>();
      if (paths.length === 0) return out;
      const res = await fetch(`${api}/object/sign/${bucket}`, {
        method: "POST",
        headers: headers(key, { "Content-Type": "application/json" }),
        body: JSON.stringify({ expiresIn, paths }),
      });
      await check(res, "sign");
      const items = (await res.json()) as { path: string | null; signedURL: string | null; error: string | null }[];
      for (const item of items) {
        if (item.path && item.signedURL) out.set(item.path, `${api}${item.signedURL}`);
      }
      return out;
    },
  };
}

let instance: PhotoStorage | null | undefined;

// The configured storage, or null when SUPABASE_URL / SUPABASE_SECRET_KEY aren't set.
export function photoStorage(): PhotoStorage | null {
  if (instance === undefined) {
    // Tests never touch the real bucket, whatever the developer's .env says (they mock this module).
    const key = env.NODE_ENV === "test" ? undefined : env.SUPABASE_SECRET_KEY;
    instance = env.SUPABASE_URL && key ? createSupabaseStorage(env.SUPABASE_URL, key, env.PHOTO_BUCKET) : null;
  }
  return instance;
}

export function requirePhotoStorage(): PhotoStorage {
  const storage = photoStorage();
  if (!storage) throw notConfigured();
  return storage;
}
