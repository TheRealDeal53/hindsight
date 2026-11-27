/** A live retro board. Opening it joins the board, then the room remounts on each phase change. */
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from 'deepspace'
import { Button } from '@/components/ui'
import { runAction } from '../../../../lib/actions-client'
import type { Board } from '../../../../lib/retro'
import { BoardRoom } from '../../../../components/board/BoardRoom'

export default function BoardPage() {
  const { id = '' } = useParams()
  const [join, setJoin] = useState<{ state: 'pending' | 'ok' | 'error'; error?: string; nonce: number }>({
    state: 'pending',
    nonce: 0,
  })

  const doJoin = useCallback(async () => {
    setJoin((j) => ({ ...j, state: 'pending' }))
    try {
      await runAction('joinBoard', { boardId: id })
      setJoin((j) => ({ state: 'ok', nonce: j.nonce + 1 }))
    } catch (err) {
      setJoin((j) => ({ ...j, state: 'error', error: err instanceof Error ? err.message : String(err) }))
    }
  }, [id])

  useEffect(() => {
    void doJoin()
  }, [doJoin])

  if (join.state === 'error') {
    return (
      <div className="mx-auto max-w-md px-5 py-24 text-center">
        <h1 className="font-display text-2xl">Can’t open this board</h1>
        <p className="mt-3 text-muted-foreground">{join.error}</p>
        <div className="mt-6 flex justify-center gap-3">
          <Button variant="outline" onClick={() => void doJoin()}>
            Try again
          </Button>
          <Link to="/home" className="inline-flex h-10 items-center px-4 text-sm text-muted-foreground hover:text-foreground">
            Back to retros
          </Link>
        </div>
      </div>
    )
  }
  if (join.state === 'pending' && join.nonce === 0) {
    return <div className="p-10 text-center text-sm text-muted-foreground">Joining board…</div>
  }
  return <BoardLoader key={`${id}:${join.nonce}`} id={id} />
}

function BoardLoader({ id }: { id: string }) {
  const { records, status } = useQuery<Board>('boards')
  const board = records.find((r) => r.recordId === id)
  if (status !== 'ready' && !board) {
    return <div className="p-10 text-center text-sm text-muted-foreground">Loading board…</div>
  }
  if (!board) {
    return (
      <div className="mx-auto max-w-md px-5 py-24 text-center">
        <h1 className="font-display text-2xl">Board not found</h1>
        <p className="mt-3 text-muted-foreground">It may have been deleted by its facilitator.</p>
        <Link to="/home" className="mt-6 inline-block text-sm text-primary hover:underline">
          Back to retros
        </Link>
      </div>
    )
  }
  return <BoardRoom key={board.data.phase} board={board} />
}
