/** Static, prerendered landing page. */
import { Link } from 'react-router-dom'
import { Seo } from '../components/Seo'
import { seo } from '../seo'

const steps = [
  {
    n: '01',
    title: 'Write blind',
    body: 'Everyone writes at once. The server keeps each card on its author’s socket only, so nobody anchors on the loudest voice. You see who is writing — never what.',
  },
  {
    n: '02',
    title: 'Reveal, then vote',
    body: 'The facilitator flips every card at the same instant. Each person gets a fixed vote budget, enforced server-side. Peers see totals, never who voted for what.',
  },
  {
    n: '03',
    title: 'Find the pattern',
    body: 'Claude clusters the revealed cards into themes and drafts action items. Suggestions stay suggestions until a human accepts them.',
  },
]

export default function Landing() {
  return (
    <>
      <Seo {...seo} path="/" />
      <div data-testid="static-landing" className="min-h-screen bg-background text-foreground">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-6">
          <span className="font-display text-xl">Hindsight</span>
          <Link to="/home" className="text-sm text-muted-foreground hover:text-foreground">
            Sign in →
          </Link>
        </header>

        <main className="mx-auto max-w-6xl px-5">
          <section className="grid items-center gap-12 py-14 md:grid-cols-[1.1fr_1fr] md:py-24">
            <div>
              <p className="mb-5 text-sm font-medium text-primary">Sprint retrospectives</p>
              <h1 className="font-display text-5xl leading-[1.05] sm:text-6xl">
                Say what you actually think.
                <br />
                <span className="text-muted-foreground">Then see it all at once.</span>
              </h1>
              <p className="mt-6 max-w-lg text-lg text-muted-foreground">
                Hindsight is a retro board where cards stay hidden until the reveal and votes stay
                anonymous — so the first opinion in the room doesn’t become everyone’s.
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-4">
                <Link
                  to="/home"
                  className="inline-flex h-11 items-center rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                >
                  Start a retro
                </Link>
                <span className="text-sm text-muted-foreground">Free · share one link with your team</span>
              </div>
            </div>

            <div aria-hidden className="relative mx-auto h-72 w-full max-w-md">
              <div className="absolute left-2 top-6 w-52 rotate-[-4deg] rounded-md bg-[var(--note-well)] p-4 text-sm text-[var(--note-well-ink)] shadow-[0_6px_18px_rgba(60,40,20,0.12)]">
                Pairing on the migration saved us a week
              </div>
              <div className="absolute right-2 top-0 w-52 rotate-[3deg] rounded-md bg-[var(--note-improve)] p-4 text-sm text-[var(--note-improve-ink)] shadow-[0_6px_18px_rgba(60,40,20,0.12)]">
                Standups keep running 25 minutes
              </div>
              <div className="absolute bottom-6 left-16 w-56 rotate-[1deg] rounded-md border border-dashed border-input bg-card p-4 text-sm text-muted-foreground">
                <span className="font-medium text-foreground">Maya</span> is writing… 3 cards hidden
              </div>
              <div className="absolute bottom-0 right-6 w-44 rotate-[-2deg] rounded-md bg-[var(--note-try)] p-4 text-sm text-[var(--note-try-ink)] shadow-[0_6px_18px_rgba(60,40,20,0.12)]">
                Try async updates on Fridays
                <span className="mt-2 block font-mono-num text-xs">● ● ● 3 votes</span>
              </div>
            </div>
          </section>

          <section className="grid gap-px overflow-hidden rounded-xl border border-border bg-border md:grid-cols-3">
            {steps.map((s) => (
              <div key={s.n} className="bg-card p-7">
                <span className="font-mono-num text-xs text-primary">{s.n}</span>
                <h2 className="font-display mt-3 text-2xl">{s.title}</h2>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
              </div>
            ))}
          </section>

          <footer className="py-12 text-sm text-muted-foreground">
            Built on DeepSpace — realtime records, server-enforced permissions, and the Claude
            integration.
          </footer>
        </main>
      </div>
    </>
  )
}
