import { expect, test, type Page } from '@playwright/test'
import { readAccounts, storageFile } from '../global-setup'

// The M8 demo as a test: one complete exchange from offer to completion, clicked through the
// real website + real API + real database, by two people in two separate browsers.
//
//   Giver posts a skill → Taker finds it in Browse and requests it → Giver accepts →
//   Giver marks it handed over → both confirm → Completed (on both screens)
//
// Selectors use what a person sees (roles, labels, button text), like the web unit tests, so
// the test also notices when a button loses its accessible name.

const run = Date.now().toString(36) // a word only this run's listing contains, for the search
const title = `E2E ${run} SQL practice help`

// The status badge next to the exchange's title ("Pending", "Accepted", …, from the API's labels)
const statusBadge = (page: Page) => page.locator('.exchange-header .badge')

// Clicks an action, then the "Yes, …" button of its confirm dialog
async function confirmAction(page: Page, action: RegExp, yes: string) {
  await page.getByRole('button', { name: action }).click()
  await page.getByRole('dialog').getByRole('button', { name: yes }).click()
}

test('one complete exchange, from offer to completed', async ({ browser }) => {
  const { giver: giverAccount } = readAccounts()
  const giverContext = await browser.newContext({ storageState: storageFile('giver') })
  const takerContext = await browser.newContext({ storageState: storageFile('taker') })
  const giver = await giverContext.newPage()
  const taker = await takerContext.newPage()
  let exchangeUrl = ''

  await test.step('Giver posts a skill listing', async () => {
    await giver.goto('/listings/new')
    await giver.getByRole('radio', { name: /Skill or help/ }).click()
    await giver.getByLabel('Title').fill(title)
    await giver.getByRole('combobox', { name: 'Category' }).click()
    await giver.getByRole('option', { name: /Databases/ }).click()
    await giver
      .getByLabel('Description')
      .fill('Joins, GROUP BY and subqueries, practised on small example tables. An automated test made this.')
    await giver.getByRole('checkbox', { name: /Free help/ }).check()
    await giver.getByRole('button', { name: 'Publish listing' }).click()

    await expect(giver).toHaveURL(/\/listings\/[0-9a-f-]{36}$/)
    await expect(giver.getByRole('heading', { level: 1, name: title })).toBeVisible()
  })

  await test.step('Taker finds it in Browse and sends a request', async () => {
    await taker.goto('/listings')
    await taker.getByRole('searchbox', { name: 'Search listings' }).fill(run)
    await taker.getByRole('button', { name: 'Search' }).click()
    await taker.getByRole('link', { name: title }).click()
    await expect(taker.getByRole('heading', { level: 1, name: title })).toBeVisible()

    await taker.getByRole('link', { name: /Request exchange/ }).click()
    // The listing offers one mode only, so the form states it instead of asking
    await expect(taker.getByText('Free help', { exact: true })).toBeVisible()
    await expect(taker.getByRole('radio')).toHaveCount(0)
    await taker
      .getByLabel(new RegExp(`Note to ${giverAccount.displayName}`))
      .fill('Could you go through joins with me before the quiz? Thank you!')
    await taker.getByRole('button', { name: /Send request/ }).click()

    await expect(taker).toHaveURL(/\/exchanges\/[0-9a-f-]{36}$/)
    await expect(statusBadge(taker)).toHaveText('Pending')
    exchangeUrl = new URL(taker.url()).pathname
  })

  await test.step('Giver accepts the request', async () => {
    await giver.goto(exchangeUrl)
    await expect(statusBadge(giver)).toHaveText('Pending')
    await giver.getByRole('button', { name: /Accept request/ }).click()
    await expect(statusBadge(giver)).toHaveText('Accepted')
  })

  await test.step('Giver marks it as handed over', async () => {
    await confirmAction(giver, /Mark as handed over/, 'Yes, it was handed over')
    await expect(statusBadge(giver)).toHaveText('In progress')
  })

  await test.step('Both confirm it is done', async () => {
    await confirmAction(giver, /Confirm it's done/, "Yes, it's done")
    // Free help needs both sides: still in progress until the taker confirms too
    await expect(statusBadge(giver)).toHaveText('In progress')
    await expect(giver.getByRole('button', { name: /Confirm it's done/ })).toBeHidden()

    await taker.reload()
    await expect(statusBadge(taker)).toHaveText('In progress')
    await confirmAction(taker, /Confirm it's done/, "Yes, it's done")
    await expect(statusBadge(taker)).toHaveText('Completed')

    await giver.reload()
    await expect(statusBadge(giver)).toHaveText('Completed')
  })

  await test.step('The completed exchange shows up under Past for both', async () => {
    for (const page of [giver, taker]) {
      await page.goto('/exchanges?view=past')
      await expect(page.getByRole('link', { name: new RegExp(title) }).first()).toBeVisible()
    }
  })

  await giverContext.close()
  await takerContext.close()
})
