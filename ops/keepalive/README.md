# Keep-alive ping (Cloudflare Worker)

Render's free plan puts the API to sleep after 15 minutes without requests; the next visitor
then waits about 50 seconds. This Worker calls `https://api.swapspace.page/health` every
10 minutes so that never happens. `/health` also runs `SELECT 1`, so Supabase sees the
database as active.

**Load:** 144 requests a day, one at a time, no retries. `/health` is outside the `/api/v1`
rate limits (so students' room is untouched), and the API shares one database check per
10 seconds however many `/health` requests arrive.

**Cost:** free. Cloudflare Workers' free plan allows 100,000 requests a day. The API's 24/7
running time (~744 h/month) fits Render's 750 free hours, as long as it is the only free
Render service in the workspace.

Why not GitHub Actions: the repo is private, and every scheduled run is billed as at least
one minute (~4,300 min/month at this rate, over the free 2,000).

## Deploy (once)

```bash
cd ops/keepalive
npx wrangler@4 login     # opens the browser, sign in to Cloudflare
npx wrangler@4 deploy    # uploads worker.js and the 10-minute timer
```

Check it: Cloudflare dashboard → Workers & Pages → `swapspace-keepalive` → Logs. A line like
`200 in 300 ms: {"status":"ok","database":"connected",...}` should appear every 10 minutes.
A `503` or `ping failed` means the API or database is down.

Test locally without deploying: `npx wrangler@4 dev --test-scheduled`, then open
`http://localhost:8787/__scheduled?cron=*/10+*+*+*+*` (sends one real ping).

To stop it: `npx wrangler@4 delete` in this folder (e.g. after moving to a paid Render plan,
which never sleeps).
