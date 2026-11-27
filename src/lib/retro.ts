/** Shared retro types and constants — imported by both the worker and React. */

export type Phase = 'write' | 'vote' | 'discuss'
export type ColumnId = 'well' | 'improve' | 'try'

export const PHASES: { id: Phase; label: string; hint: string }[] = [
  { id: 'write', label: 'Write', hint: 'Everyone writes privately. Cards stay hidden until the facilitator reveals.' },
  { id: 'vote', label: 'Vote', hint: 'Cards are revealed. Spend your votes on what matters most — votes are anonymous.' },
  { id: 'discuss', label: 'Discuss', hint: 'Top-voted cards first. Group themes with AI and commit to action items.' },
]

export const COLUMNS: { id: ColumnId; label: string; prompt: string }[] = [
  { id: 'well', label: 'Went well', prompt: 'What should we keep doing?' },
  { id: 'improve', label: 'To improve', prompt: 'What slowed us down?' },
  { id: 'try', label: 'Try next', prompt: 'What experiment should we run?' },
]

export const MAX_CARD_LENGTH = 280
export const SYNTH_COOLDOWN_MS = 20_000
export const SYNTH_MAX_PER_BOARD = 8

export const SPRINT_WINDOW_DAYS = 14
export const SPRINT_MAX_PRS = 20
export const GITHUB_COOLDOWN_MS = 10_000
export const GITHUB_MAX_PER_BOARD = 10
export const RECAP_COOLDOWN_MS = 60_000
export const RECAP_MAX_PER_BOARD = 3

export interface Theme {
  title: string
  insight: string
  cardIds: string[]
}

export interface Summary {
  themes: Theme[]
  generatedAt: string
}

export interface SprintPR {
  number: number
  title: string
  author: string
  mergedAt: string
}

/** Merged PRs pulled from a public GitHub repo. `repo` is null once unlinked. */
export interface SprintContext {
  repo: string | null
  prs: SprintPR[]
  fetchedAt: number
  fetches: number
}

export interface Recap {
  sentAt: number
  recipients: number
  sends: number
}

export interface Board {
  title: string
  phase: Phase
  facilitatorId: string
  participants: string[]
  votesPerPerson: number
  summary?: Summary | null
  synthCount?: number
  lastSynthAt?: number
  sprint?: SprintContext | null
  recap?: Recap | null
}

export interface Card {
  boardId: string
  column: ColumnId
  text: string
  status: 'hidden' | 'revealed'
  viewers: string[]
}

export interface Vote {
  boardId: string
  cardId: string
  voterId: string
}

export interface Tally {
  boardId: string
  cardId: string
  count: number
  viewers: string[]
}

export interface ActionItem {
  boardId: string
  text: string
  why?: string
  status: 'suggested' | 'accepted' | 'done'
  source: 'ai' | 'human'
  viewers: string[]
}

export function nextPhase(phase: Phase): Phase | null {
  if (phase === 'write') return 'vote'
  if (phase === 'vote') return 'discuss'
  return null
}
