/** Boards you facilitate or joined, and the new-retro form. */
import { useState, type FormEvent } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { AuthOverlay, useAuth, useMutations, useQuery } from 'deepspace'
import { Button, Input, Label, useToast } from '@/components/ui'
import { PHASES, type Board } from '../../lib/retro'

export default function HomePage() {
  const { isSignedIn, isLoaded } = useAuth()
  if (!isLoaded) return null
  return isSignedIn ? <Dashboard /> : <SignedOut />
}

function SignedOut() {
  const [open, setOpen] = useState(false)
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-5 py-24 text-center">
      <h1 className="font-display text-3xl">Sign in to run a retro</h1>
      <p className="mt-3 text-muted-foreground">
        Boards are private to the people you share the link with.
      </p>
      <Button className="mt-8" onClick={() => setOpen(true)} data-testid="home-sign-in">
        Sign in
      </Button>
      {open && <AuthOverlay onClose={() => setOpen(false)} />}
    </div>
  )
}

function Dashboard() {
  const { userId } = useAuth()
  const { records, status } = useQuery<Board>('boards', { orderBy: 'createdAt', orderDir: 'desc' })
  const { ready, createConfirmed } = useMutations<Board>('boards')
  const [title, setTitle] = useState('')
  const [votes, setVotes] = useState(3)
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const { error } = useToast()

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    if (!userId || !title.trim()) return
    setBusy(true)
    try {
      const id = await createConfirmed({
        title: title.trim().slice(0, 80),
        phase: 'write',
        facilitatorId: userId,
        participants: [userId],
        votesPerPerson: Math.min(10, Math.max(1, votes)),
        summary: null,
      })
      navigate(`/b/${id}`)
    } catch (err) {
      error('Could not create the board', err instanceof Error ? err.message : undefined)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-5 py-10">
      <div className="grid gap-10 md:grid-cols-[1fr_320px]">
        <section>
          <h1 className="font-display text-3xl">Your retros</h1>
          <div className="mt-6 space-y-2" data-testid="board-list">
            {status === 'loading' && <p className="text-sm text-muted-foreground">Loading…</p>}
            {status === 'ready' && records.length === 0 && (
              <div className="rounded-xl border border-dashed border-input p-8 text-sm text-muted-foreground">
                No retros yet. Start one, then share its link with your team — anyone who opens it
                joins the board.
              </div>
            )}
            {records.map((b) => {
              const phase = PHASES.find((p) => p.id === b.data.phase)
              const mine = b.data.facilitatorId === userId
              return (
                <Link
                  key={b.recordId}
                  to={`/b/${b.recordId}`}
                  className="flex items-center justify-between rounded-xl border border-border bg-card px-5 py-4 transition-shadow hover:shadow-[0_4px_14px_rgba(60,40,20,0.1)]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{b.data.title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {mine ? 'You facilitate' : 'Participant'} · {(b.data.participants ?? []).length}{' '}
                      people · {new Date(b.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <span className="ml-4 shrink-0 rounded-full bg-secondary px-3 py-1 text-xs font-medium">
                    {phase?.label ?? b.data.phase}
                  </span>
                </Link>
              )
            })}
          </div>
        </section>

        <aside>
          <form onSubmit={onCreate} className="rounded-xl border border-border bg-card p-6">
            <h2 className="font-display text-xl">New retro</h2>
            <div className="mt-5 space-y-1.5">
              <Label htmlFor="title">Name</Label>
              <Input
                id="title"
                placeholder="Sprint 42 retro"
                value={title}
                maxLength={80}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="mt-4 space-y-1.5">
              <Label htmlFor="votes">Votes per person</Label>
              <Input
                id="votes"
                type="number"
                min={1}
                max={10}
                value={votes}
                onChange={(e) => setVotes(Number(e.target.value))}
              />
            </div>
            <Button type="submit" className="mt-6 w-full" disabled={!ready || busy || !title.trim()} loading={busy}>
              Create board
            </Button>
            <p className="mt-3 text-xs text-muted-foreground">You’ll be the facilitator: you reveal cards and move phases.</p>
          </form>
        </aside>
      </div>
    </div>
  )
}
