/** GitHub sprint context and the emailed recap. Makes real GitHub and Claude calls; sends no email (test accounts are skipped). */
import type { Page } from '@playwright/test'
import { test, expect, loadAllTestAccounts } from 'deepspace/testing'

test.skip(loadAllTestAccounts().length < 2, 'Needs 2 test accounts')
test.setTimeout(150_000)

function captureToken(page: Page): () => string {
  let token = ''
  page.on('request', (req) => {
    const h = req.headers()['authorization']
    if (req.url().includes('/api/actions/') && h?.startsWith('Bearer ')) token = h.slice(7)
  })
  return () => token
}

async function callAction(page: Page, token: string, name: string, params: Record<string, unknown>) {
  const res = await page.request.post(`/api/actions/${name}`, {
    headers: { Authorization: `Bearer ${token}` },
    data: params,
  })
  return (await res.json()) as { success: boolean; error?: string; data?: Record<string, unknown> }
}

test('sprint context from GitHub and recap email', async ({ users }) => {
  const [alice, bob] = await users(2)
  const aliceToken = captureToken(alice.page)
  const bobToken = captureToken(bob.page)
  const title = `Integrations ${Date.now() % 100000}`

  await alice.page.goto('/home')
  await alice.page.getByLabel('Name').fill(title)
  await alice.page.getByRole('button', { name: 'Create board' }).click()
  await expect(alice.page).toHaveURL(/\/b\//, { timeout: 15_000 })
  const boardUrl = alice.page.url()
  const boardId = boardUrl.split('/b/')[1]
  await bob.page.goto(boardUrl)
  await expect(bob.page.getByTestId('board-title')).toHaveText(title, { timeout: 15_000 })
  await expect(bob.page.getByTestId('sprint-link')).toHaveCount(0)

  // A bad repo name is refused with a readable error.
  await alice.page.getByLabel('GitHub repo').fill('not a repo')
  await alice.page.getByRole('button', { name: 'Link', exact: true }).click()
  await expect(alice.page.getByText('Use the form owner/repo')).toBeVisible({ timeout: 15_000 })

  // A repo that doesn't exist: readable error, and the facilitator can retry right away.
  await alice.page.getByLabel('GitHub repo').fill('hindsight-no-such-owner-zz9/nope')
  await alice.page.getByRole('button', { name: 'Link', exact: true }).click()
  await expect(alice.page.getByText('It has to be a public repo')).toBeVisible({ timeout: 30_000 })

  // A real public repo: merged PRs show up for both people.
  await alice.page.getByLabel('GitHub repo').fill('https://github.com/vitejs/vite')
  await alice.page.getByRole('button', { name: 'Link', exact: true }).click()
  await expect(alice.page.getByTestId('sprint-context')).toContainText('vitejs/vite', { timeout: 30_000 })
  await expect(bob.page.getByTestId('sprint-context')).toContainText(/merged/, { timeout: 15_000 })
  await expect(bob.page.getByRole('button', { name: 'Refresh PRs' })).toHaveCount(0)

  // Only the facilitator can link a repo or send the recap.
  await expect.poll(bobToken).not.toBe('')
  expect(await callAction(bob.page, bobToken(), 'linkRepo', { boardId, repo: 'facebook/react' })).toMatchObject({
    success: false,
    error: 'Only the facilitator can link a repo',
  })
  expect(await callAction(bob.page, bobToken(), 'emailRecap', { boardId })).toMatchObject({
    success: false,
    error: 'Only the facilitator can email the recap',
  })
  // The refresh cooldown is enforced on the server.
  await expect.poll(aliceToken).not.toBe('')
  const tooSoon = await callAction(alice.page, aliceToken(), 'linkRepo', { boardId, repo: 'vitejs/vite' })
  expect(tooSoon.success).toBe(false)

  // Write, reveal, close voting.
  await alice.page.getByLabel('Add a card to improve').fill('Build broke twice on release day')
  await alice.page.getByLabel('Add a card to improve').press('Enter')
  await bob.page.getByLabel('Add a card to well').fill('Fast reviews on small PRs')
  await bob.page.getByLabel('Add a card to well').press('Enter')
  await expect(bob.page.getByRole('button', { name: 'Fast reviews on small PRs' })).toBeVisible()
  await alice.page.getByTestId('advance-phase').click()
  await alice.page.getByRole('button', { name: 'Reveal', exact: true }).click()
  await expect(alice.page.getByText('Fast reviews on small PRs')).toBeVisible({ timeout: 15_000 })

  // Recap before discuss is refused.
  const early = await callAction(alice.page, aliceToken(), 'emailRecap', { boardId })
  expect(early).toMatchObject({ success: false, error: 'Close voting before sending the recap' })

  await alice.page.getByTestId('advance-phase').click()
  await alice.page.getByRole('button', { name: 'Close voting', exact: true }).last().click()
  await expect(alice.page.getByTestId('action-items')).toBeVisible({ timeout: 15_000 })
  await expect(alice.page.getByTestId('sprint-context')).toBeVisible()

  // Nothing to send yet: no themes and no committed action items.
  expect(await callAction(alice.page, aliceToken(), 'emailRecap', { boardId })).toMatchObject({
    success: false,
    error: 'Group themes or add an action item first',
  })

  // The AI groups the cards with the PR list as context.
  await alice.page.getByTestId('synthesize').click()
  await expect(bob.page.getByTestId('themes')).toBeVisible({ timeout: 60_000 })

  // Recap: both participants' emails are looked up on the server; test accounts are skipped, so nothing is sent.
  await expect(bob.page.getByTestId('email-recap')).toHaveCount(0)
  await alice.page.getByTestId('email-recap').click()
  await alice.page.getByRole('button', { name: 'Send recap' }).click()
  await expect(alice.page.getByText('Nobody on this board has a deliverable email address')).toBeVisible({
    timeout: 15_000,
  })
  const recap = await callAction(alice.page, aliceToken(), 'emailRecap', { boardId })
  expect(recap).toMatchObject({ success: true, data: { sent: 0, testAccounts: 2, missing: 0 } })

  // Unlinking hides the panel for everyone.
  await alice.page.getByRole('button', { name: 'Unlink repo' }).click()
  await expect(bob.page.getByTestId('sprint-context')).toHaveCount(0, { timeout: 15_000 })

  expect((await callAction(alice.page, aliceToken(), 'deleteBoard', { boardId })).success).toBe(true)
})
