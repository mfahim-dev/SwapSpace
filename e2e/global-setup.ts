import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { WEB_ORIGIN } from './ports'

// Runs once before the test: creates the two fictional accounts (api/scripts/e2e-accounts.ts)
// and saves each one's browser storage, so a page opens already signed in. The log-in form
// itself isn't driven here: it needs a CAPTCHA, which a robot can't (and shouldn't) pass.

export const AUTH_DIR = new URL('./.auth/', import.meta.url)
export const accountsFile = new URL('accounts.json', AUTH_DIR)
export const storageFile = (who: 'giver' | 'taker') => new URL(`${who}.json`, AUTH_DIR).pathname

type Account = { id: string; email: string; displayName: string; session: unknown }
export type Accounts = { storageKey: string; giver: Account; taker: Account }

export function readAccounts(): Accounts {
  return JSON.parse(readFileSync(accountsFile, 'utf8')) as Accounts
}

export default function globalSetup() {
  mkdirSync(AUTH_DIR, { recursive: true })
  execFileSync('npm', ['--prefix', '../api', 'run', '-s', 'e2e:accounts', '--', 'setup', '--out', accountsFile.pathname], {
    stdio: ['ignore', 'inherit', 'inherit'],
  })
  const accounts = readAccounts()

  for (const who of ['giver', 'taker'] as const) {
    const account = accounts[who]
    const localStorage = [
      { name: accounts.storageKey, value: JSON.stringify(account.session) }, // what supabase-js reads
      // Seen already: the welcome tour and the first-time hints would cover the buttons
      { name: `swapspace-tour-seen-${account.id}`, value: 'yes' },
      { name: 'swapspace-hint-request', value: 'dismissed' },
      { name: 'swapspace-hint-exchange', value: 'dismissed' },
    ]
    writeFileSync(storageFile(who), JSON.stringify({ cookies: [], origins: [{ origin: WEB_ORIGIN, localStorage }] }), {
      mode: 0o600,
    })
  }
}
