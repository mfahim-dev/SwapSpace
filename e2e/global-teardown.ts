import { execFileSync } from 'node:child_process'
import { rmSync } from 'node:fs'
import { AUTH_DIR } from './global-setup'

// Runs once after the test, passed or failed: deletes both accounts and everything they made,
// because the test uses the real (live) database. E2E_KEEP=1 keeps them for a look around.
export default function globalTeardown() {
  if (process.env.E2E_KEEP === '1') {
    console.log('E2E_KEEP=1: the e2e accounts and their posts are still there. Remove them with `npm run clean`.')
    return
  }
  execFileSync('npm', ['--prefix', '../api', 'run', '-s', 'e2e:accounts', '--', 'clean'], {
    stdio: ['ignore', 'inherit', 'inherit'],
  })
  rmSync(AUTH_DIR, { recursive: true, force: true }) // the saved sessions belong to deleted users now
}
