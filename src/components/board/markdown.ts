import type { RecordData } from 'deepspace'
import { COLUMNS, type ActionItem, type Board, type Card } from '../../lib/retro'

/** Plain-Markdown export of a finished retro for wikis and chat. */
export function buildMarkdown(
  board: RecordData<Board>,
  ranked: RecordData<Card>[],
  countFor: Map<string, number>,
  items: RecordData<ActionItem>[],
): string {
  const byId = new Map(ranked.map((c) => [c.recordId, c]))
  const line = (c: RecordData<Card>) => `- ${c.data.text.replace(/\n/g, ' ')} _(${countFor.get(c.recordId) ?? 0} votes)_`
  const out = [`# ${board.data.title}`, '', `_${new Date(board.createdAt).toLocaleDateString()}_`, '']

  const themes = board.data.summary?.themes ?? []
  if (themes.length) {
    for (const t of themes) {
      out.push(`## ${t.title}`, '', t.insight, '')
      for (const id of t.cardIds) {
        const c = byId.get(id)
        if (c) out.push(line(c))
      }
      out.push('')
    }
  } else {
    for (const col of COLUMNS) {
      const cs = ranked.filter((c) => c.data.column === col.id)
      if (!cs.length) continue
      out.push(`## ${col.label}`, '', ...cs.map(line), '')
    }
  }

  const committed = items.filter((i) => i.data.status !== 'suggested')
  if (committed.length) {
    out.push('## Action items', '')
    for (const i of committed) out.push(`- [${i.data.status === 'done' ? 'x' : ' '}] ${i.data.text}`)
  }
  return out.join('\n')
}
