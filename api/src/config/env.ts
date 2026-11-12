import "dotenv/config";
import { z } from "zod";

// Validate environment variables once at startup, so a typo fails loudly
// instead of causing strange bugs later.
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  WEB_ORIGIN: z.string().url().default("http://localhost:5173"),
  // How many reverse proxies sit in front of us, so rate limiting sees the real client IP
  // (not the proxy's). 0 = none (local/dev). Behind one load balancer/host, set to 1.
  // Never "true": that would let clients spoof X-Forwarded-For to dodge the IP limit.
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  // Optional during M1 so the API can start before Supabase is set up.
  DATABASE_URL: z.string().min(1).optional(),
  // Public project URL, e.g. https://abcd.supabase.co. Used to fetch the public keys
  // that check login tokens. Optional so tests and CI run without Supabase.
  SUPABASE_URL: z.string().url().optional(),
  // Where a suspended student can write to ask for a review (docs/moderation.md §4a). The app
  // sends no emails; the admin answers by hand. Unset = the suspended message has no address.
  SUPPORT_EMAIL: z
    .string()
    .trim()
    .transform((value) => (value === "" ? undefined : value))
    .pipe(z.email().optional())
    .optional(),
  // Only emails from these domains may use SwapSpace (comma-separated, exact match).
  // Defaults to our campus so forgetting the variable never opens the doors to everyone.
  ALLOWED_EMAIL_DOMAINS: z
    .string()
    .default("cuiatd.edu.pk")
    .transform((value) =>
      value
        .split(",")
        .map((domain) => domain.trim().toLowerCase())
        .filter(Boolean),
    )
    .pipe(z.array(z.string()).min(1, "List at least one allowed email domain")),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:", z.treeifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
