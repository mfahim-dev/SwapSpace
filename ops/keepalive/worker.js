// SwapSpace keep-alive: a Cloudflare Worker that runs on a timer (cron trigger).
//
// Why: Render's free plan puts the API to sleep after 15 minutes without requests, and the
// next student then waits ~50 s for it to wake. One request every 10 minutes keeps it awake.
// /health also runs "SELECT 1", so the Supabase database counts as active too.
//
// Load: 6 requests an hour, 144 a day, from one Cloudflare address. /health is outside the
// /api/v1 rate limits, so the ping never uses up room that real students need, and the API
// shares one database check per 10 s however many /health requests arrive.
//
// One attempt per run, never a retry loop: if the API is down, the next run tries again.

export default {
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(ping(env.PING_URL))
  },
}

async function ping(url) {
  const started = Date.now()
  try {
    const response = await fetch(url, {
      headers: { 'user-agent': 'swapspace-keepalive (Cloudflare cron)' },
      // A sleeping API can take ~60 s to wake; give up after 90 s.
      signal: AbortSignal.timeout(90_000),
    })
    const body = await response.text()
    console.log(`${response.status} in ${Date.now() - started} ms: ${body.slice(0, 200)}`)
  } catch (error) {
    console.log(`ping failed after ${Date.now() - started} ms: ${error}`)
  }
}
