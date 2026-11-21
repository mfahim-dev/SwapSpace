-- Supabase's Data API (PostgREST, /rest/v1) isn't used by SwapSpace: clients only talk to our API.
-- With the Data API switched OFF, Supabase still runs PostgREST, pointed at a placeholder schema
-- "pg_pgrst_no_exposed_schemas" that doesn't exist, so it fails to start every ~32 s and logs
-- ERROR 3F000 (~110/hour), which buries real errors.
--
-- Fix: an EMPTY schema for the Data API to expose instead (Project Settings -> Data API: on,
-- Exposed schemas = only "data_api_empty"). PostgREST then starts cleanly and serves nothing.
-- No grants on purpose: anon/authenticated can't even look inside. Never put objects in it.
CREATE SCHEMA IF NOT EXISTS data_api_empty;
COMMENT ON SCHEMA data_api_empty IS
  'Intentionally empty: the only schema exposed through the Supabase Data API, which SwapSpace does not use.';

-- Prisma's own bookkeeping table was the only public table without row-level security. Turning it on
-- (no policies) keeps it unreadable through the Data API even if "public" is ever exposed again.
-- Prisma connects as the table owner, which RLS doesn't apply to, so migrations keep working.
ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;
