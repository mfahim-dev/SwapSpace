import { env } from "../config/env.js";

// Supabase Auth's admin API (server only; needs SUPABASE_SECRET_KEY). Used to delete the
// sign-in (email + password hash) of an account whose deletion is due
// (docs/account-deletion.md D8). Plain fetch, like lib/storage.ts.

export interface AuthAdmin {
  // Resolves when the Auth user is gone (also when it was already gone).
  deleteUser(id: string): Promise<void>;
}

export function createSupabaseAuthAdmin(baseUrl: string, key: string): AuthAdmin {
  const users = `${baseUrl.replace(/\/$/, "")}/auth/v1/admin/users`;
  // New "sb_secret_..." keys go in the apikey header only; legacy service_role JWTs in both.
  const headers: Record<string, string> = key.startsWith("sb_")
    ? { apikey: key }
    : { apikey: key, Authorization: `Bearer ${key}` };
  return {
    async deleteUser(id) {
      const res = await fetch(`${users}/${encodeURIComponent(id)}`, { method: "DELETE", headers });
      if (res.ok || res.status === 404) return; // 404 = already deleted (a retry)
      throw new Error(`Deleting the Auth user failed (${res.status})`);
    },
  };
}

let instance: AuthAdmin | null | undefined;

// The configured admin client, or null when SUPABASE_URL / SUPABASE_SECRET_KEY aren't set.
export function authAdmin(): AuthAdmin | null {
  if (instance === undefined) {
    // Tests never touch the real Auth users, whatever the developer's .env says.
    const key = env.NODE_ENV === "test" ? undefined : env.SUPABASE_SECRET_KEY;
    instance = env.SUPABASE_URL && key ? createSupabaseAuthAdmin(env.SUPABASE_URL, key) : null;
  }
  return instance;
}
