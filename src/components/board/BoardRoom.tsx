import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  getUserColor,
  useAuth,
  useMutations,
  usePresenceRoom,
  useQuery,
  useUserLookup,
  type RecordData,
} from 'deepspace'
import { Check, Copy, GitPullRequest, Link2, Mail, RefreshCw, Sparkles, Trash2, X } from 'lucide-react'
import { Button, ConfirmModal, Textarea, Tooltip, TooltipContent, TooltipTrigger, useToast } from '@/components/ui'
import { cn } from '@/lib/utils'
import { runAction } from '../../lib/actions-client'
import {
  COLUMNS,
  MAX_CARD_LENGTH,
  PHASES,
  SPRINT_MAX_PRS,
  SPRINT_WINDOW_DAYS,
  nextPhase,
  type ActionItem,
  type Board,
  type Card,
  type ColumnId,
  type Tally,
  type Vote,
} from '../../lib/retro'
import { buildMarkdown } from './markdown'

const NOTE: Record<ColumnId, string> = {
  well: 'bg-[var(--note-well)] text-[var(--note-well-ink)]',
  improve: 'bg-[var(--note-improve)] text-[var(--note-improve-ink)]',
  try: 'bg-[var(--note-try)] text-[var(--note-try-ink)]',
}

type Peer = { userId: string; userName: string; drafts: number; typing: boolean }

export function BoardRoom({ board }: { board: RecordData<Board> }) {
  const { userId } = useAuth()
  const boardId = board.recordId
  const phase = board.data.phase
  const isFacilitator = board.data.facilitatorId === userId

  const cards = useQuery<Card>('cards', { where: { boardId } })
  const tallies = useQuery<Tally>('tallies', { where: { boardId } })
  const myVotes = useQuery<Vote>('votes', { where: { boardId } })
  const items = useQuery<ActionItem>('actionItems', { where: { boardId } })

  const myCards = cards.records.filter((c) => c.createdBy === userId)
  const countFor = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of tallies.records) m.set(t.data.cardId, t.data.count ?? 0)
    return m
  }, [tallies.records])
  const votedCards = useMemo(() => new Set(myVotes.records.map((v) => v.data.cardId)), [myVotes.records])
  const { peers: rawPeers, updateState, connected } = usePresenceRoom(`board:${boardId}`)
  const typingTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => {
    if (connected) updateState({ drafts: myCards.length })
  }, [connected, myCards.length, updateState])
  const onTyping = () => {
    updateState({ typing: true })
    clearTimeout(typingTimer.current)
    typingTimer.current = setTimeout(() => updateState({ typing: false }), 1500)
  }
  const peers: Peer[] = useMemo(() => {
    const seen = new Map<string, Peer>()
    for (const p of rawPeers) {
      if (p.userId === userId) continue // another tab of mine
      seen.set(p.userId, {
        userId: p.userId,
        userName: p.userName || 'Someone',
        drafts: Number(p.state.drafts ?? 0),
        typing: Boolean(p.state.typing),
      })
    }
    return [...seen.values()]
  }, [rawPeers, userId])
  const hiddenElsewhere = peers.reduce((n, p) => n + p.drafts, 0)

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <BoardHeader board={board} isFacilitator={isFacilitator} peers={peers} cardCount={cards.records.length} />
      <SprintPanel board={board} isFacilitator={isFacilitator} />

      {phase === 'write' && (
        <WritePhase boardId={boardId} myCards={myCards} hiddenElsewhere={hiddenElsewhere} onTyping={onTyping} />
      )}
      {phase === 'vote' && (
        <VotePhase
          board={board}
          cards={cards.records}
          countFor={countFor}
          votedCards={votedCards}
          userId={userId}
        />
      )}
      {phase === 'discuss' && (
        <DiscussPhase
          board={board}
          cards={cards.records}
          countFor={countFor}
          items={items.records}
          isFacilitator={isFacilitator}
          userId={userId}
        />
      )}
    </div>
  )
}

function BoardHeader({
  board,
  isFacilitator,
  peers,
  cardCount,
}: {
  board: RecordData<Board>
  isFacilitator: boolean
  peers: Peer[]
  cardCount: number
}) {
  const { getName } = useUserLookup()
  const { success, error } = useToast()
  const navigate = useNavigate()
  const [confirm, setConfirm] = useState<'advance' | 'delete' | null>(null)
  const [busy, setBusy] = useState(false)
  const phase = board.data.phase
  const next = nextPhase(phase)
  const current = PHASES.find((p) => p.id === phase)!

  async function advance() {
    setBusy(true)
    try {
      await runAction('advancePhase', { boardId: board.recordId, from: phase })
    } catch (err) {
      error('Could not change phase', err instanceof Error ? err.message : undefined)
    } finally {
      setBusy(false)
      setConfirm(null)
    }
  }
  async function remove() {
    setBusy(true)
    try {
      await runAction('deleteBoard', { boardId: board.recordId })
      navigate('/home')
    } catch (err) {
      error('Could not delete', err instanceof Error ? err.message : undefined)
      setBusy(false)
      setConfirm(null)
    }
  }
  async function copyLink() {
    await navigator.clipboard.writeText(window.location.href)
    success('Link copied', 'Anyone signed in with this link can join the board.')
  }

  return (
    <header className="mb-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display truncate text-3xl" data-testid="board-title">
            {board.data.title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Facilitated by {isFacilitator ? 'you' : (getName(board.data.facilitatorId) ?? 'a teammate')} ·{' '}
            {(board.data.participants ?? []).length} joined
          </p>
        </div>
        <div className="flex items-center gap-2">
          <PresenceStack peers={peers} />
          <Button variant="outline" size="sm" onClick={() => void copyLink()}>
            <Link2 /> Invite
          </Button>
          {isFacilitator && (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button variant="ghost" size="sm" aria-label="Delete board" onClick={() => setConfirm('delete')}>
                    <Trash2 />
                  </Button>
                }
              />
              <TooltipContent>Delete board</TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center">
        <ol className="flex items-center gap-2" data-testid="phase-stepper">
          {PHASES.map((p, i) => {
            const idx = PHASES.findIndex((x) => x.id === phase)
            return (
              <li key={p.id} className="flex items-center gap-2">
                {i > 0 && <span className="h-px w-5 bg-border" />}
                <span
                  aria-current={p.id === phase ? 'step' : undefined}
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-medium',
                    p.id === phase && 'bg-primary text-primary-foreground',
                    i < idx && 'bg-secondary text-foreground',
                    i > idx && 'text-muted-foreground',
                  )}
                >
                  {i < idx ? '✓ ' : ''}
                  {p.label}
                </span>
              </li>
            )
          })}
        </ol>
        <p className="flex-1 text-sm text-muted-foreground">{current.hint}</p>
        {isFacilitator && next && (
          <Button onClick={() => setConfirm('advance')} disabled={busy} data-testid="advance-phase">
            {phase === 'write' ? 'Reveal cards' : 'Close voting'}
          </Button>
        )}
      </div>

      <ConfirmModal
        open={confirm === 'advance'}
        onClose={() => setConfirm(null)}
        onConfirm={() => void advance()}
        loading={busy}
        variant="default"
        title={phase === 'write' ? 'Reveal every card?' : 'Close voting?'}
        description={
          phase === 'write'
            ? 'All cards become visible to everyone on the board at once, and writing closes. This can’t be undone.'
            : 'Votes are locked and the board moves to discussion, ranked by votes.'
        }
        confirmText={phase === 'write' ? 'Reveal' : 'Close voting'}
      />
      <ConfirmModal
        open={confirm === 'delete'}
        onClose={() => setConfirm(null)}
        onConfirm={() => void remove()}
        loading={busy}
        title="Delete this board?"
        description="Cards, votes and action items are permanently removed for everyone."
        confirmText="Delete board"
      />
    </header>
  )
}

function SprintPanel({ board, isFacilitator }: { board: RecordData<Board>; isFacilitator: boolean }) {
  const { error, warning } = useToast()
  const [repo, setRepo] = useState('')
  const [busy, setBusy] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const sprint = board.data.sprint
  const linked = sprint?.repo ?? null

  async function link(value: string | null) {
    setBusy(true)
    try {
      const r = await runAction<{ prs: number }>('linkRepo', { boardId: board.recordId, repo: value ?? '' })
      if (value && r.prs === 0) warning(`No PRs merged in the last ${SPRINT_WINDOW_DAYS} days`)
      setRepo('')
    } catch (err) {
      error('Could not load the repo', err instanceof Error ? err.message : undefined)
    } finally {
      setBusy(false)
    }
  }

  if (!linked) {
    if (!isFacilitator) return null
    return (
      <form
        className="mb-6 flex flex-col gap-2 rounded-xl border border-dashed border-border p-3 sm:flex-row sm:items-center"
        data-testid="sprint-link"
        onSubmit={(e) => {
          e.preventDefault()
          if (repo.trim()) void link(repo.trim())
        }}
      >
        <p className="flex flex-1 items-center gap-2 text-sm text-muted-foreground">
          <GitPullRequest className="size-4 shrink-0" />
          Optional: link a public GitHub repo to show what shipped this sprint. Claude also uses it.
        </p>
        <div className="flex gap-2">
          <input
            aria-label="GitHub repo"
            value={repo}
            onChange={(e) => setRepo(e.target.value)}
            placeholder="owner/repo"
            className="h-8 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/30 sm:w-48"
          />
          <Button size="sm" type="submit" loading={busy} disabled={busy || !repo.trim()}>
            Link
          </Button>
        </div>
      </form>
    )
  }

  const prs = sprint?.prs ?? []
  const visible = showAll ? prs : prs.slice(0, 4)
  return (
    <section className="mb-6 rounded-xl border border-border bg-card p-4" data-testid="sprint-context">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          <GitPullRequest className="size-4 shrink-0" />
          <span className="truncate">
            Shipped this sprint ·{' '}
            <a className="underline-offset-2 hover:underline" href={`https://github.com/${linked}`} target="_blank" rel="noreferrer">
              {linked}
            </a>
          </span>
        </h2>
        <div className="flex items-center gap-1">
          <span className="font-mono-num mr-1 text-xs text-muted-foreground">
            {prs.length >= SPRINT_MAX_PRS
              ? `Latest ${prs.length} merged PRs`
              : `${prs.length} PR${prs.length === 1 ? '' : 's'} merged in ${SPRINT_WINDOW_DAYS} days`}
          </span>
          {isFacilitator && (
            <>
              <Button variant="ghost" size="sm" className="h-7" aria-label="Refresh PRs" disabled={busy} onClick={() => void link(linked)}>
                <RefreshCw />
              </Button>
              <Button variant="ghost" size="sm" className="h-7" aria-label="Unlink repo" disabled={busy} onClick={() => void link(null)}>
                <X />
              </Button>
            </>
          )}
        </div>
      </div>
      {prs.length > 0 && (
        <ul className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          {visible.map((p) => (
            <li key={p.number} className="flex min-w-0 gap-2">
              <a
                className="font-mono-num shrink-0 text-muted-foreground hover:text-foreground"
                href={`https://github.com/${linked}/pull/${p.number}`}
                target="_blank"
                rel="noreferrer"
              >
                #{p.number}
              </a>
              <span className="truncate" title={p.title}>
                {p.title}
              </span>
            </li>
          ))}
        </ul>
      )}
      {prs.length > 4 && (
        <button type="button" className="mt-2 text-xs text-muted-foreground hover:text-foreground" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show fewer' : `Show all ${prs.length}`}
        </button>
      )}
    </section>
  )
}

function PresenceStack({ peers }: { peers: Peer[] }) {
  if (peers.length === 0) {
    return <span className="mr-2 text-xs text-muted-foreground">Only you here</span>
  }
  return (
    <div className="mr-2 flex -space-x-2" data-testid="presence">
      {peers.slice(0, 6).map((p) => (
        <Tooltip key={p.userId}>
          <TooltipTrigger
            render={
              <span
                className="relative flex size-8 items-center justify-center rounded-full border-2 border-background text-xs font-semibold text-white"
                style={{ backgroundColor: getUserColor(p.userId) }}
              >
                {p.userName.slice(0, 1).toUpperCase()}
                {p.typing && (
                  <span className="absolute -bottom-0.5 -right-0.5 size-2.5 animate-pulse rounded-full border border-background bg-primary" />
                )}
              </span>
            }
          />
          <TooltipContent>
            {p.userName} {p.typing ? '· writing…' : ''}
          </TooltipContent>
        </Tooltip>
      ))}
    </div>
  )
}

function WritePhase({
  boardId,
  myCards,
  hiddenElsewhere,
  onTyping,
}: {
  boardId: string
  myCards: RecordData<Card>[]
  hiddenElsewhere: number
  onTyping: () => void
}) {
  return (
    <>
      <p className="mb-4 text-sm text-muted-foreground" data-testid="hidden-count">
        {hiddenElsewhere > 0
          ? `${hiddenElsewhere} card${hiddenElsewhere === 1 ? '' : 's'} from teammates are hidden until the reveal.`
          : 'Only you can see your cards until the facilitator reveals.'}
      </p>
      <div className="grid gap-4 md:grid-cols-3">
        {COLUMNS.map((col) => (
          <section key={col.id} className="rounded-xl border border-border bg-shell p-3">
            <ColumnHeading label={col.label} prompt={col.prompt} />
            <Composer boardId={boardId} column={col.id} onTyping={onTyping} />
            <div className="mt-3 space-y-2">
              {myCards
                .filter((c) => c.data.column === col.id)
                .map((c) => (
                  <OwnCard key={c.recordId} card={c} />
                ))}
            </div>
          </section>
        ))}
      </div>
    </>
  )
}

function ColumnHeading({ label, prompt }: { label: string; prompt: string }) {
  return (
    <div className="mb-3 px-1">
      <h2 className="text-sm font-semibold">{label}</h2>
      <p className="text-xs text-muted-foreground">{prompt}</p>
    </div>
  )
}

function Composer({ boardId, column, onTyping }: { boardId: string; column: ColumnId; onTyping: () => void }) {
  const { ready, createConfirmed } = useMutations<Card>('cards')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const { error } = useToast()

  async function submit() {
    const value = text.trim()
    if (!value) return
    setBusy(true)
    setText('')
    try {
      // viewers: [] — only the author's socket receives this card until reveal.
      await createConfirmed({ boardId, column, text: value.slice(0, MAX_CARD_LENGTH), status: 'hidden', viewers: [] })
    } catch (err) {
      setText(value) // give the draft back so nothing is lost
      error('Card not saved', err instanceof Error ? err.message : undefined)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-lg border border-input bg-card p-2 focus-within:ring-2 focus-within:ring-ring/30">
      <Textarea
        aria-label={`Add a card to ${column}`}
        rows={2}
        maxLength={MAX_CARD_LENGTH}
        value={text}
        placeholder="Write a card…"
        className="min-h-0 resize-none border-0 bg-transparent p-1 shadow-none focus-visible:ring-0"
        onChange={(e) => {
          setText(e.target.value)
          onTyping()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            void submit()
          }
        }}
      />
      <div className="flex items-center justify-between px-1 pt-1">
        <span className="font-mono-num text-[11px] text-muted-foreground">
          {text.length > 200 ? `${MAX_CARD_LENGTH - text.length} left` : 'Enter to add'}
        </span>
        <Button size="sm" disabled={!ready || busy || !text.trim()} onClick={() => void submit()}>
          Add
        </Button>
      </div>
    </div>
  )
}

function OwnCard({ card }: { card: RecordData<Card> }) {
  const { ready, remove, put } = useMutations<Card>('cards')
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(card.data.text)
  return (
    <article className={cn('note-in group rounded-md p-3 text-sm shadow-[0_2px_6px_rgba(60,40,20,0.08)]', NOTE[card.data.column])}>
      {editing ? (
        <Textarea
          autoFocus
          rows={3}
          maxLength={MAX_CARD_LENGTH}
          value={text}
          className="bg-white/60"
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            setEditing(false)
            if (text.trim() && text !== card.data.text) void put(card.recordId, { text: text.trim() })
          }}
        />
      ) : (
        <button type="button" className="block w-full whitespace-pre-wrap text-left" onClick={() => setEditing(true)}>
          {card.data.text}
        </button>
      )}
      <div className="mt-2 flex items-center justify-between text-[11px] opacity-70">
        <span>Only you can see this</span>
        <button
          type="button"
          aria-label="Delete card"
          disabled={!ready}
          className="opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
          onClick={() => void remove(card.recordId)}
        >
          <X className="size-3.5" />
        </button>
      </div>
    </article>
  )
}

function VotePhase({
  board,
  cards,
  countFor,
  votedCards,
  userId,
}: {
  board: RecordData<Board>
  cards: RecordData<Card>[]
  countFor: Map<string, number>
  votedCards: Set<string>
  userId: string | null
}) {
  const budget = board.data.votesPerPerson
  const used = votedCards.size
  const [pending, setPending] = useState<string | null>(null)
  const { warning } = useToast()

  async function toggle(cardId: string) {
    setPending(cardId)
    try {
      await runAction(votedCards.has(cardId) ? 'removeVote' : 'castVote', { cardId })
    } catch (err) {
      warning(err instanceof Error ? err.message : 'Vote failed')
    } finally {
      setPending(null)
    }
  }

  return (
    <>
      <div className="mb-4 flex items-center gap-3 text-sm" data-testid="vote-budget">
        <span className="flex gap-1">
          {Array.from({ length: budget }, (_, i) => (
            <span key={i} className={cn('size-3 rounded-full border border-primary', i < used && 'bg-primary')} />
          ))}
        </span>
        <span className="text-muted-foreground">
          {budget - used} of {budget} votes left · your votes are private, only totals are shared
        </span>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {COLUMNS.map((col) => (
          <section key={col.id} className="rounded-xl border border-border bg-shell p-3">
            <ColumnHeading label={col.label} prompt={col.prompt} />
            <div className="space-y-2">
              {cards
                .filter((c) => c.data.column === col.id)
                .map((c) => {
                  const voted = votedCards.has(c.recordId)
                  const count = countFor.get(c.recordId) ?? 0
                  return (
                    <article key={c.recordId} data-card-id={c.recordId} className={cn('note-in rounded-md p-3 text-sm', NOTE[c.data.column])}>
                      <p className="whitespace-pre-wrap">{c.data.text}</p>
                      <div className="mt-3 flex items-center justify-between">
                        <span className="font-mono-num text-xs opacity-80">
                          {count} vote{count === 1 ? '' : 's'}
                          {c.createdBy === userId ? ' · yours' : ''}
                        </span>
                        <Button
                          size="sm"
                          variant={voted ? 'default' : 'outline'}
                          className={cn('h-7', !voted && 'bg-white/50')}
                          disabled={pending === c.recordId || (!voted && used >= budget)}
                          onClick={() => void toggle(c.recordId)}
                          data-testid="vote-button"
                        >
                          {voted ? <Check /> : null}
                          {voted ? 'Voted' : 'Vote'}
                        </Button>
                      </div>
                    </article>
                  )
                })}
              {cards.filter((c) => c.data.column === col.id).length === 0 && (
                <p className="px-1 py-4 text-xs text-muted-foreground">No cards here.</p>
              )}
            </div>
          </section>
        ))}
      </div>
    </>
  )
}

function DiscussPhase({
  board,
  cards,
  countFor,
  items,
  isFacilitator,
  userId,
}: {
  board: RecordData<Board>
  cards: RecordData<Card>[]
  countFor: Map<string, number>
  items: RecordData<ActionItem>[]
  isFacilitator: boolean
  userId: string | null
}) {
  const { error, success, warning } = useToast()
  const [busy, setBusy] = useState(false)
  const [mailing, setMailing] = useState(false)
  const [confirmMail, setConfirmMail] = useState(false)
  const ranked = [...cards].sort((a, b) => (countFor.get(b.recordId) ?? 0) - (countFor.get(a.recordId) ?? 0))
  const byId = new Map(cards.map((c) => [c.recordId, c]))
  const themes = board.data.summary?.themes ?? []

  async function synthesize() {
    setBusy(true)
    try {
      await runAction('synthesize', { boardId: board.recordId })
    } catch (err) {
      error('AI grouping failed', err instanceof Error ? err.message : undefined)
    } finally {
      setBusy(false)
    }
  }
  async function emailRecap() {
    setMailing(true)
    try {
      const r = await runAction<{ sent: number; testAccounts: number; missing: number }>('emailRecap', {
        boardId: board.recordId,
      })
      if (r.sent > 0) success(`Recap emailed to ${r.sent} ${r.sent === 1 ? 'person' : 'people'}`)
      else warning('Nobody on this board has a deliverable email address')
    } catch (err) {
      error('Recap not sent', err instanceof Error ? err.message : undefined)
    } finally {
      setMailing(false)
      setConfirmMail(false)
    }
  }
  async function exportMd() {
    await navigator.clipboard.writeText(buildMarkdown(board, ranked, countFor, items))
    success('Summary copied as Markdown', 'Paste it into your team wiki or Slack.')
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl">{themes.length ? 'Themes' : 'Ranked by votes'}</h2>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => void exportMd()}>
              <Copy /> Copy summary
            </Button>
            {isFacilitator && (
              <Button variant="outline" size="sm" onClick={() => setConfirmMail(true)} disabled={mailing} data-testid="email-recap">
                <Mail /> Email recap
              </Button>
            )}
            {isFacilitator && (
              <Button size="sm" onClick={() => void synthesize()} loading={busy} disabled={busy || cards.length < 2} data-testid="synthesize">
                <Sparkles /> {themes.length ? 'Regroup with AI' : 'Group themes with AI'}
              </Button>
            )}
          </div>
        </div>
        {board.data.recap?.recipients ? (
          <p className="-mt-2 mb-4 text-xs text-muted-foreground" data-testid="recap-status">
            Recap emailed to {board.data.recap.recipients} {board.data.recap.recipients === 1 ? 'person' : 'people'} at{' '}
            {new Date(board.data.recap.sentAt).toLocaleTimeString()}
          </p>
        ) : null}

        {themes.length > 0 ? (
          <div className="space-y-5" data-testid="themes">
            {themes.map((t, i) => {
              const tCards = t.cardIds.map((id) => byId.get(id)).filter((c): c is RecordData<Card> => Boolean(c))
              const total = tCards.reduce((n, c) => n + (countFor.get(c.recordId) ?? 0), 0)
              return (
                <div key={i} className="rounded-xl border border-border bg-card p-5">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="font-display text-xl">{t.title}</h3>
                    <span className="font-mono-num shrink-0 text-xs text-muted-foreground">{total} votes</span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{t.insight}</p>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {tCards.map((c) => (
                      <RankedCard key={c.recordId} card={c} count={countFor.get(c.recordId) ?? 0} mine={c.createdBy === userId} />
                    ))}
                  </div>
                </div>
              )
            })}
            <p className="text-xs text-muted-foreground">
              Grouped by Claude from revealed cards only · {new Date(board.data.summary!.generatedAt).toLocaleTimeString()}
            </p>
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {ranked.map((c) => (
              <RankedCard key={c.recordId} card={c} count={countFor.get(c.recordId) ?? 0} mine={c.createdBy === userId} />
            ))}
            {ranked.length === 0 && <p className="text-sm text-muted-foreground">No cards were written.</p>}
          </div>
        )}
      </section>

      <ActionItems board={board} items={items} />
      <ConfirmModal
        open={confirmMail}
        onClose={() => setConfirmMail(false)}
        onConfirm={() => void emailRecap()}
        loading={mailing}
        variant="default"
        title="Email the recap?"
        description={`Everyone on the board (${(board.data.participants ?? []).length}) gets the ${themes.length ? 'themes' : 'top cards'} and committed action items at the email they signed in with. Pending AI suggestions are left out.`}
        confirmText="Send recap"
      />
    </div>
  )
}

function RankedCard({ card, count, mine }: { card: RecordData<Card>; count: number; mine: boolean }) {
  const col = COLUMNS.find((c) => c.id === card.data.column)
  return (
    <article className={cn('rounded-md p-3 text-sm', NOTE[card.data.column])}>
      <p className="whitespace-pre-wrap">{card.data.text}</p>
      <p className="mt-2 font-mono-num text-[11px] opacity-75">
        {count} vote{count === 1 ? '' : 's'} · {col?.label}
        {mine ? ' · yours' : ''}
      </p>
    </article>
  )
}

function ActionItems({ board, items }: { board: RecordData<Board>; items: RecordData<ActionItem>[] }) {
  const { ready, put, remove } = useMutations<ActionItem>('actionItems')
  const { error } = useToast()
  const [text, setText] = useState('')
  const suggested = items.filter((i) => i.data.status === 'suggested')
  const committed = items.filter((i) => i.data.status !== 'suggested')

  async function add() {
    const value = text.trim()
    if (!value) return
    setText('')
    try {
      await runAction('addActionItem', { boardId: board.recordId, text: value })
    } catch (err) {
      setText(value)
      error('Action item not added', err instanceof Error ? err.message : undefined)
    }
  }

  return (
    <aside className="h-fit rounded-xl border border-border bg-card p-5" data-testid="action-items">
      <h2 className="font-display text-xl">Action items</h2>

      {suggested.length > 0 && (
        <div className="mt-4 space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">AI suggestions</p>
          {suggested.map((i) => (
            <div key={i.recordId} className="rounded-lg border border-dashed border-input p-3">
              <p className="text-sm">{i.data.text}</p>
              {i.data.why && <p className="mt-1 text-xs text-muted-foreground">{i.data.why}</p>}
              <div className="mt-2 flex gap-2">
                <Button size="sm" className="h-7" disabled={!ready} onClick={() => void put(i.recordId, { status: 'accepted' })}>
                  Accept
                </Button>
                <Button size="sm" variant="ghost" className="h-7" disabled={!ready} onClick={() => void remove(i.recordId)}>
                  Dismiss
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ul className="mt-4 space-y-1">
        {committed.map((i) => {
          const done = i.data.status === 'done'
          return (
            <li key={i.recordId} className="group flex items-start gap-2 rounded-md px-1 py-1.5 hover:bg-secondary/60">
              <input
                type="checkbox"
                className="mt-1 accent-[var(--color-primary)]"
                checked={done}
                disabled={!ready}
                aria-label={`Mark "${i.data.text}" ${done ? 'not done' : 'done'}`}
                onChange={() => void put(i.recordId, { status: done ? 'accepted' : 'done' })}
              />
              <span className={cn('flex-1 text-sm', done && 'text-muted-foreground line-through')}>{i.data.text}</span>
              <button
                type="button"
                aria-label="Remove action item"
                className="opacity-0 group-hover:opacity-100 focus:opacity-100"
                onClick={() => void remove(i.recordId)}
              >
                <X className="size-3.5 text-muted-foreground" />
              </button>
            </li>
          )
        })}
        {committed.length === 0 && suggested.length === 0 && (
          <li className="text-sm text-muted-foreground">Nothing committed yet.</li>
        )}
      </ul>

      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void add()
        }}
      >
        <input
          value={text}
          maxLength={200}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add an action item"
          className="h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/30"
        />
        <Button size="sm" type="submit" disabled={!ready || !text.trim()}>
          Add
        </Button>
      </form>
    </aside>
  )
}
