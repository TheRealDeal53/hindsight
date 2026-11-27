/** Full retro flow with three accounts, including server-side refusals. Makes one real Claude call. */import type { Page } from '@playwright/test'
import { test, expect, loadAllTestAccounts } from 'deepspace/testing'

test.skip(loadAllTestAccounts().length < 3, 'Needs 3 test accounts (see collab.spec.ts)')
test.setTimeout(120_000)

/** Capture the bearer token the page uses for actions, to call actions directly. */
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
  return (await res.json()) as { success: boolean; error?: string; data?: unknown }
}

test('blind write → reveal → anonymous vote → discuss', async ({ users }) => {
  const [alice, bob, carol] = await users(3)
  const title = `Sprint ${Date.now() % 100000}`
  const bobToken = captureToken(bob.page)

  // Alice creates a board with a 1-vote budget.
  await alice.page.goto('/home')
  await alice.page.getByLabel('Name').fill(title)
  await alice.page.getByLabel('Votes per person').fill('1')
  await alice.page.getByRole('button', { name: 'Create board' }).click()
  await expect(alice.page).toHaveURL(/\/b\//, { timeout: 15_000 })
  await expect(alice.page.getByTestId('board-title')).toHaveText(title)
  const boardUrl = alice.page.url()
  const boardId = boardUrl.split('/b/')[1]

  // Bob opens the link and joins.
  await bob.page.goto(boardUrl)
  await expect(bob.page.getByTestId('board-title')).toHaveText(title, { timeout: 15_000 })
  await expect(bob.page.getByTestId('advance-phase')).toHaveCount(0)

  // Both write privately.
  await alice.page.getByLabel('Add a card to well').fill('Alice secret: pairing worked')
  await alice.page.getByLabel('Add a card to well').press('Enter')
  await bob.page.getByLabel('Add a card to improve').fill('Bob secret: standups too long')
  await bob.page.getByLabel('Add a card to improve').press('Enter')
  await bob.page.getByLabel('Add a card to try').fill('Bob secret: async Fridays')
  await bob.page.getByLabel('Add a card to try').press('Enter')

  await expect(alice.page.getByRole('button', { name: 'Alice secret: pairing worked' })).toBeVisible()
  await expect(bob.page.getByRole('button', { name: 'Bob secret: standups too long' })).toBeVisible()
  await expect(bob.page.getByRole('button', { name: 'Bob secret: async Fridays' })).toBeVisible()
  // Presence shows Bob's draft count to Alice — without the content.
  await expect(alice.page.getByTestId('hidden-count')).toContainText('2 cards from teammates', { timeout: 15_000 })
  await expect(alice.page.getByText('Bob secret')).toHaveCount(0)
  await expect(bob.page.getByText('Alice secret')).toHaveCount(0)

  // Server-side refusals for a non-facilitator.
  await expect.poll(bobToken).not.toBe('')
  const forged = await callAction(bob.page, bobToken(), 'advancePhase', { boardId })
  expect(forged).toMatchObject({ success: false, error: 'Only the facilitator can change the phase' })
  const earlyAi = await callAction(bob.page, bobToken(), 'synthesize', { boardId })
  expect(earlyAi.success).toBe(false)

  // Carol never opened the link: the board isn't even in her list.
  await carol.page.goto('/home')
  await expect(carol.page.getByTestId('board-list')).toBeVisible({ timeout: 15_000 })
  await expect(carol.page.getByText(title)).toHaveCount(0)

  // Alice reveals → everyone sees every card.
  await alice.page.getByTestId('advance-phase').click()
  await alice.page.getByRole('button', { name: 'Reveal', exact: true }).click()
  await expect(bob.page.getByText('Alice secret: pairing worked')).toBeVisible({ timeout: 15_000 })
  await expect(alice.page.getByText('Bob secret: standups too long')).toBeVisible({ timeout: 15_000 })

  // Bob votes once; budget is 1, so a forged second vote is refused by the server.
  const aliceCard = bob.page.locator('article', { hasText: 'Alice secret' })
  await aliceCard.getByTestId('vote-button').click()
  await expect(aliceCard.getByTestId('vote-button')).toHaveText(/Voted/)
  await expect(alice.page.locator('article', { hasText: 'Alice secret' })).toContainText('1 vote', { timeout: 15_000 })

  const otherCard = bob.page.locator('article', { hasText: 'Bob secret: async Fridays' })
  const otherId = await otherCard.getAttribute('data-card-id')
  const overBudget = await callAction(bob.page, bobToken(), 'castVote', { cardId: otherId })
  expect(overBudget).toMatchObject({ success: false, error: "You've used all 1 votes — remove one first" })
  await expect(otherCard.getByTestId('vote-button')).toBeDisabled()

  // Close voting → discuss, ranked by votes.
  await alice.page.getByTestId('advance-phase').click()
  await alice.page.getByRole('button', { name: 'Close voting', exact: true }).last().click()
  await expect(bob.page.getByTestId('action-items')).toBeVisible({ timeout: 15_000 })
  const lateVote = await callAction(bob.page, bobToken(), 'removeVote', { cardId: 'x' })
  expect(lateVote.success).toBe(false)

  // AI grouping (facilitator only) produces themes for everyone.
  await alice.page.getByTestId('synthesize').click()
  await expect(bob.page.getByTestId('themes')).toBeVisible({ timeout: 60_000 })
  await expect(alice.page.getByText('AI suggestions')).toBeVisible({ timeout: 15_000 })

  // Cleanup.
  const aliceToken = captureToken(alice.page)
  await alice.page.reload()
  await expect.poll(aliceToken, { timeout: 15_000 }).not.toBe('')
  expect((await callAction(alice.page, aliceToken(), 'deleteBoard', { boardId })).success).toBe(true)
})
