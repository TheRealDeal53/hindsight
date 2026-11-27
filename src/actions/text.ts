/** Pure text helpers used by the actions (kept separate so they can be unit-tested). */

/** Removes card aliases like "c4" that the model sometimes leaks into its text. */
export function stripAliases(text: string): string {
  return text
    .replace(/\(\s*\d+\s+votes?\s*\)/g, '')
    .replace(/\(?\bc\d+(?:\s*(?:,|and|&)\s*c\d+)*\b\)?/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .trim()
}

/** Accepts "owner/repo" or a github.com URL. */
export function parseRepo(input: unknown): { owner: string; repo: string } | null {
  if (typeof input !== 'string') return null
  let cleaned = input.trim()
  const url = /^(?:https?:\/\/)?(?:www\.)?github\.com\//i
  if (url.test(cleaned)) {
    // Any page inside the repo works: keep only owner/repo.
    cleaned = cleaned.replace(url, '').split(/[?#]/)[0].split('/').slice(0, 2).join('/')
  }
  cleaned = cleaned.replace(/\.git$/i, '').replace(/\/+$/, '')
  const m = /^([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})$/.exec(cleaned)
  return m ? { owner: m[1], repo: m[2] } : null
}
