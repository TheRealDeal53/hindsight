/** Secondary flows: editing, unvoting, action items, export, deletion, mobile layout, and no page errors. */
import type { Page } from '@playwright/test'
import { test, expect, loadAllTestAccounts } from 'deepspace/testing'

test.skip(loadAllTestAccounts().length < 2, 'Needs 2 test accounts (see collab.spec.ts)')
test.setTimeout(150_000)

function trackErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

async function addCard(page: Page, column: string, text: string) {
  const box = page.getByLabel(`Add a card to ${column}`)
  await box.fill(text)
  await box.press('Enter')
  await expect(page.getByRole('button', { name: text })).toBeVisible()
}

test('editing, unvoting, action items, export and deletion', async ({ users }) => {
  const [alice, bob] = await users(2)
  const aliceErrors = trackErrors(alice.page)
  const bobErrors = trackErrors(bob.page)
  const title = `Details ${Date.now() % 100000}`

  await bob.page.goto('/b/does-not-exist')
  await expect(bob.page.getByText('Can’t open this board')).toBeVisible({ timeout: 15_000 })
  await expect(bob.page.getByText('Board not found')).toBeVisible()

  await alice.page.goto('/home')
  await alice.page.getByLabel('Name').fill(title)
  await alice.page.getByRole('button', { name: 'Create board' }).click()
  await expect(alice.page).toHaveURL(/\/b\//, { timeout: 15_000 })
  const boardUrl = alice.page.url()
  await bob.page.goto(boardUrl)
  await expect(bob.page.getByTestId('board-title')).toHaveText(title, { timeout: 15_000 })

  await addCard(alice.page, 'improve', 'Deploys are slow')
  await alice.page.getByRole('button', { name: 'Deploys are slow' }).click()
  const editor = alice.page.locator('article textarea')
  await editor.fill('Deploys take 40 minutes')
  await editor.blur()
  await expect(alice.page.getByRole('button', { name: 'Deploys take 40 minutes' })).toBeVisible()

  await addCard(alice.page, 'well', 'Card to delete')
  await alice.page.locator('article', { hasText: 'Card to delete' }).hover()
  await alice.page.locator('article', { hasText: 'Card to delete' }).getByLabel('Delete card').click()
  await expect(alice.page.getByRole('button', { name: 'Card to delete' })).toHaveCount(0)

  await addCard(bob.page, 'improve', 'Flaky CI blocks merges')
  await addCard(bob.page, 'try', 'Cache dependencies in CI')
  await addCard(alice.page, 'well', 'Great onboarding docs')

  await alice.page.getByTestId('advance-phase').click()
  await alice.page.getByRole('button', { name: 'Reveal', exact: true }).click()
  await expect(bob.page.getByText('Deploys take 40 minutes')).toBeVisible({ timeout: 15_000 })
  await expect(bob.page.getByText('Card to delete')).toHaveCount(0)

  const target = bob.page.locator('article', { hasText: 'Deploys take 40 minutes' })
  await target.getByTestId('vote-button').click()
  await expect(target.getByTestId('vote-button')).toHaveText(/Voted/)
  await expect(alice.page.locator('article', { hasText: 'Deploys take 40 minutes' })).toContainText('1 vote', { timeout: 15_000 })
  await target.getByTestId('vote-button').click()
  await expect(target.getByTestId('vote-button')).toHaveText(/^Vote$/)
  await expect(alice.page.locator('article', { hasText: 'Deploys take 40 minutes' })).toContainText('0 votes', { timeout: 15_000 })
  await target.getByTestId('vote-button').click()
  await bob.page.locator('article', { hasText: 'Flaky CI' }).getByTestId('vote-button').click()
  await expect(bob.page.getByTestId('vote-budget')).toContainText('1 of 3 votes left')

  await alice.page.getByTestId('advance-phase').click()
  await alice.page.getByRole('button', { name: 'Close voting', exact: true }).last().click()
  await expect(bob.page.getByTestId('action-items')).toBeVisible({ timeout: 15_000 })
  await expect(bob.page.getByTestId('synthesize')).toHaveCount(0)

  await alice.page.getByTestId('synthesize').click()
  await expect(alice.page.getByTestId('themes')).toBeVisible({ timeout: 60_000 })
  const suggestions = alice.page.locator('[data-testid="action-items"] .border-dashed')
  await expect(suggestions.first()).toBeVisible({ timeout: 15_000 })
  const aiText = (await alice.page.getByTestId('themes').innerText()) + (await suggestions.allInnerTexts()).join(' ')
  expect(aiText).not.toMatch(/\bc\d+\b/)

  const firstSuggestion = (await suggestions.first().locator('p').first().innerText()).trim()
  await suggestions.first().getByRole('button', { name: 'Accept' }).click()
  await expect(bob.page.getByTestId('action-items').locator('li', { hasText: firstSuggestion })).toBeVisible({ timeout: 15_000 })
  const remaining = await suggestions.count()
  if (remaining > 0) {
    await suggestions.first().getByRole('button', { name: 'Dismiss' }).click()
    await expect(suggestions).toHaveCount(remaining - 1)
  }

  const bobBox = bob.page.getByTestId('action-items').locator('li', { hasText: firstSuggestion }).getByRole('checkbox')
  await bobBox.click()
  await expect(bobBox).toBeChecked({ timeout: 15_000 })
  await expect(alice.page.getByTestId('action-items').locator('li', { hasText: firstSuggestion }).getByRole('checkbox')).toBeChecked({ timeout: 15_000 })

  await alice.page.getByPlaceholder('Add an action item').fill('Owner: Alice — fix CI cache')
  await alice.page.getByPlaceholder('Add an action item').press('Enter')
  const humanItem = bob.page.getByTestId('action-items').locator('li', { hasText: 'Owner: Alice — fix CI cache' })
  await expect(humanItem).toBeVisible({ timeout: 15_000 })
  await humanItem.hover()
  await humanItem.getByLabel('Remove action item').click()
  await expect(alice.page.getByText('Owner: Alice — fix CI cache')).toHaveCount(0, { timeout: 15_000 })

  await alice.page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await alice.page.getByRole('button', { name: 'Copy summary' }).click()
  const md = await alice.page.evaluate(() => navigator.clipboard.readText())
  expect(md).toContain(`# ${title}`)
  expect(md).toContain('## Action items')
  expect(md).toContain(`- [x] ${firstSuggestion}`)

  for (const page of [alice.page, bob.page]) {
    await page.setViewportSize({ width: 375, height: 800 })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  }
  await alice.page.setViewportSize({ width: 1280, height: 800 })

  await alice.page.getByLabel('Delete board').click()
  await alice.page.getByRole('button', { name: 'Delete board' }).last().click()
  await expect(alice.page).toHaveURL(/\/home$/, { timeout: 15_000 })
  await expect(alice.page.getByText(title)).toHaveCount(0)
  await expect(bob.page.getByText('Board not found')).toBeVisible({ timeout: 15_000 })

  expect(aliceErrors).toEqual([])
  expect(bobErrors).toEqual([])
})
