import type { Theme } from '../lib/retro'

interface RecapInput {
  title: string
  url: string
  themes: Theme[]
  cards: { id: string; text: string; votes: number }[]
  items: { text: string; done: boolean }[]
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()

/** Plain-text and HTML bodies for the end-of-retro email. All user text is escaped. */
export function buildRecapEmail({ title, url, themes, cards, items }: RecapInput) {
  const byId = new Map(cards.map((c) => [c.id, c]))
  const ranked = [...cards].sort((a, b) => b.votes - a.votes)
  const votes = (n: number) => `${n} vote${n === 1 ? '' : 's'}`

  // Themes when Claude grouped the board, otherwise the five top-voted cards.
  const sections = themes.length
    ? themes.map((t) => ({
        heading: t.title,
        note: t.insight,
        cards: t.cardIds.map((id) => byId.get(id)).filter((c): c is RecapInput['cards'][number] => Boolean(c)),
      }))
    : [{ heading: 'Top cards', note: '', cards: ranked.slice(0, 5) }]

  const text = [
    `Retro recap: ${title}`,
    '',
    ...sections.flatMap((s) => [
      s.heading.toUpperCase(),
      ...(s.note ? [s.note] : []),
      ...s.cards.map((c) => `  - ${oneLine(c.text)} (${votes(c.votes)})`),
      '',
    ]),
    'ACTION ITEMS',
    ...(items.length ? items.map((i) => `  [${i.done ? 'x' : ' '}] ${oneLine(i.text)}`) : ['  None yet']),
    '',
    `Open the board: ${url}`,
  ].join('\n')

  const html = `<div style="font-family:-apple-system,Segoe UI,sans-serif;max-width:560px;color:#2a2420;line-height:1.5">
<h1 style="font-size:22px;margin:0 0 16px">${esc(title)}</h1>
${sections
  .map(
    (s) => `<h2 style="font-size:16px;margin:20px 0 4px">${esc(s.heading)}</h2>
${s.note ? `<p style="margin:0 0 8px;color:#6b6058">${esc(s.note)}</p>` : ''}
<ul style="margin:0;padding-left:20px">${s.cards
      .map((c) => `<li>${esc(oneLine(c.text))} <span style="color:#8a7f76">(${votes(c.votes)})</span></li>`)
      .join('')}</ul>`,
  )
  .join('\n')}
<h2 style="font-size:16px;margin:24px 0 4px">Action items</h2>
<ul style="margin:0;padding-left:20px;list-style:none">${
    items.length
      ? items.map((i) => `<li>${i.done ? '&#9745;' : '&#9744;'} ${esc(oneLine(i.text))}</li>`).join('')
      : '<li>None yet</li>'
  }</ul>
<p style="margin-top:24px"><a href="${esc(url)}" style="color:#b5532f">Open the board in Hindsight</a></p>
</div>`

  return { subject: `Retro recap: ${oneLine(title)}`, text, html }
}
