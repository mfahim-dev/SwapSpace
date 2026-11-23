import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ALI_LISTING_ID, ALI_NEED_ID, EXCHANGE_ID, SARA_NEED_ID, installFakeApi } from './fakeApi'

// Automatic accessibility check of the screens students use, with axe-core (the engine behind
// Lighthouse's and Chrome's accessibility audits). Each screen is checked in light and dark, on
// desktop (1366px) and phone (390px) (the two Playwright projects).
//
// axe checks the WCAG 2.2 A + AA rules a program can decide: names on buttons, links and form
// fields, colour contrast, ARIA roles and states, headings and landmarks, duplicate ids, page
// language, zoom not blocked, … It can't judge everything (e.g. whether a label is MEANINGFUL or
// whether reading order makes sense), so this complements a manual screen-reader check, it
// doesn't replace it.

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa']

type Screen = {
  name: string
  path: string
  signedIn: boolean
  // Something only the finished screen shows, so axe never checks a loading state
  ready: (page: Page) => ReturnType<Page['getByRole']>
  // Optional step after loading, e.g. opening a dialog
  then?: (page: Page) => Promise<void>
}

const h1 = (name: string | RegExp) => (page: Page) => page.getByRole('heading', { level: 1, name })

const SCREENS: Screen[] = [
  // Signed out
  { name: 'Landing', path: '/', signedIn: false, ready: h1(/./) },
  { name: 'Log in', path: '/login', signedIn: false, ready: h1(/./) },
  { name: 'Sign up', path: '/signup', signedIn: false, ready: h1(/./) },
  { name: 'Enter your code', path: '/signup/verify', signedIn: false, ready: h1(/./) },
  { name: 'Help', path: '/help', signedIn: false, ready: h1(/./) },
  // Signed in: the usability tasks (post an offer, find Python help, a suggestion, a request
  // and its status, report a listing) and the screens on the way
  { name: 'Home', path: '/', signedIn: true, ready: h1(/./) },
  { name: 'Post chooser', path: '/post', signedIn: true, ready: h1(/./) },
  { name: 'Post a listing', path: '/listings/new', signedIn: true, ready: h1(/./) },
  { name: 'Post a need', path: '/needs/new', signedIn: true, ready: h1(/./) },
  { name: 'Browse listings', path: '/listings', signedIn: true, ready: h1(/./) },
  { name: 'Browse needs', path: '/needs', signedIn: true, ready: h1(/./) },
  { name: 'Listing', path: `/listings/${ALI_LISTING_ID}`, signedIn: true, ready: h1('Python help for beginners') },
  {
    name: 'Report dialog',
    path: `/listings/${ALI_LISTING_ID}`,
    signedIn: true,
    ready: h1('Python help for beginners'),
    then: async (page) => {
      await page.getByRole('button', { name: /Report listing/ }).click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await expect(page.getByRole('dialog').getByRole('radio').first()).toBeVisible()
    },
  },
  { name: 'Need', path: `/needs/${ALI_NEED_ID}`, signedIn: true, ready: h1('Looking for a DLD lab kit') },
  {
    name: 'My need + suggestions',
    path: `/needs/${SARA_NEED_ID}`,
    signedIn: true,
    ready: h1('Need help with Python loops'),
  },
  { name: 'Request exchange', path: `/listings/${ALI_LISTING_ID}/request`, signedIn: true, ready: h1(/./) },
  { name: 'Exchanges', path: '/exchanges', signedIn: true, ready: h1(/./) },
  { name: 'Exchange', path: `/exchanges/${EXCHANGE_ID}`, signedIn: true, ready: h1(/./) },
  { name: 'Suggestions', path: '/suggestions', signedIn: true, ready: h1(/./) },
  { name: 'My listings', path: '/me/listings', signedIn: true, ready: h1(/./) },
  { name: 'Profile', path: '/profile', signedIn: true, ready: h1(/./) },
  { name: 'Person', path: '/people/5c2e8f1a-3b4d-4a6e-8f9a-1b2c3d4e5f60', signedIn: true, ready: h1(/Ali Raza/) },
]

for (const screen of SCREENS) {
  for (const theme of ['light', 'dark'] as const) {
    test(`${screen.name} (${theme})`, async ({ page }) => {
      const unknownCalls = await installFakeApi(page, { signedIn: screen.signedIn, theme })
      await page.goto(screen.path)
      await expect(screen.ready(page)).toBeVisible()
      // Wait until nothing is loading any more (lists mark themselves aria-busy while loading)
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
      if (screen.then) await screen.then(page)
      // Let entrance animations finish, so contrast is measured on the final colours
      await page.waitForTimeout(800)

      expect(unknownCalls, 'API calls the fake API does not answer').toEqual([])

      const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()
      const summary = results.violations.map((v) => ({
        rule: v.id,
        impact: v.impact,
        help: v.help,
        where: v.nodes.slice(0, 20).map((n) => ({ target: n.target.join(' '), why: n.failureSummary })),
      }))
      expect(summary, `axe found WCAG problems on ${screen.name} (${theme})`).toEqual([])
    })
  }
}
