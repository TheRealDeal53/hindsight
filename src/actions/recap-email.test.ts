import { describe, expect, it } from 'vitest'
import { buildRecapEmail } from './recap-email'

const base = {
  title: 'Sprint 12',
  url: 'https://hindsight-retro.app.space/b/abc',
  themes: [],
  cards: [
    { id: 'a', text: 'Fast reviews', votes: 1 },
    { id: 'b', text: 'Flaky CI', votes: 3 },
  ],
  items: [
    { text: 'Fix the flaky test', done: false },
    { text: 'Ship docs', done: true },
  ],
}

describe('buildRecapEmail', () => {
  it('escapes user text in the HTML body', () => {
    const { html, subject } = buildRecapEmail({
      ...base,
      title: 'Retro <script>alert(1)</script>',
      cards: [{ id: 'x', text: '<img src=x onerror=alert(1)> & "quotes"', votes: 0 }],
      items: [{ text: '<b>bold</b>', done: false }],
    })
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('<img')
    expect(html).not.toContain('<b>bold')
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;quotes&quot;')
    expect(subject).toBe('Retro recap: Retro <script>alert(1)</script>')
  })

  it('falls back to top-voted cards when there are no themes', () => {
    const { text } = buildRecapEmail(base)
    expect(text).toContain('TOP CARDS')
    expect(text.indexOf('Flaky CI')).toBeLessThan(text.indexOf('Fast reviews'))
    expect(text).toContain('[ ] Fix the flaky test')
    expect(text).toContain('[x] Ship docs')
    expect(text).toContain(base.url)
  })

  it('groups cards under themes and skips ids that no longer exist', () => {
    const { text, html } = buildRecapEmail({
      ...base,
      themes: [{ title: 'CI pain', insight: 'Builds break.', cardIds: ['b', 'gone'] }],
    })
    expect(text).toContain('CI PAIN')
    expect(text).toContain('Builds break.')
    expect(text).toContain('Flaky CI (3 votes)')
    expect(text).not.toContain('Fast reviews')
    expect(html).toContain('<h2 style="font-size:16px;margin:20px 0 4px">CI pain</h2>')
  })

  it('collapses newlines in cards so the plain-text list stays one line per card', () => {
    const { text } = buildRecapEmail({ ...base, cards: [{ id: 'a', text: 'line one\nline two', votes: 1 }] })
    expect(text).toContain('- line one line two (1 vote)')
  })
})
