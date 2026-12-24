import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { api } from '../api'
import { useApp } from '../context'
import { errorText, timeAgo } from '../lib/format'
import type { Comment } from '../types'
import Avatar from './Avatar'

/** 답글의 답글도 한 단계로 모아서 보여줍니다. */
function toThreads(list: Comment[]) {
  const byId = new Map(list.map((c) => [c.id, c]))
  const rootOf = (c: Comment): Comment => {
    const parent = c.parent_id && byId.get(c.parent_id)
    return parent ? rootOf(parent) : c
  }
  return list
    .filter((c) => !c.parent_id)
    .map((root) => ({
      root,
      replies: list
        .filter((c) => c !== root && !c.is_deleted && rootOf(c) === root)
        .map((c) => ({ ...c, to: c.parent_id !== root.id ? byId.get(c.parent_id!)?.author.nickname : undefined })),
    }))
    .filter((t) => !t.root.is_deleted || t.replies.length > 0)
}

export default function Comments({ postId, onCount }: { postId: string; onCount(n: number): void }) {
  const { me } = useApp()
  const [list, setList] = useState<Comment[] | null>(null)
  const [body, setBody] = useState('')
  const [replyTo, setReplyTo] = useState<Comment | null>(null)
  const [confirming, setConfirming] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const report = useRef(onCount)
  report.current = onCount

  const load = useCallback(async () => {
    const rows = await api.comments(postId)
    setList(rows)
    report.current(rows.filter((c) => !c.is_deleted).length)
  }, [postId])
  useEffect(() => { load().catch((e) => setError(errorText(e))) }, [load])

  async function run(work: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await work()
      await load()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!body.trim()) return
    run(async () => {
      await api.addComment(postId, body.trim(), replyTo?.id ?? null)
      setBody('')
      setReplyTo(null)
    })
  }

  const row = (c: Comment & { to?: string }) => (
    <li key={c.id} className="comment">
      <Avatar user={c.author} size={28} />
      <div className="grow">
        {c.is_deleted ? <p className="muted">삭제된 댓글입니다.</p> : (
          <>
            <p><Link to={`/u/${c.author.id}`} className="name">{c.author.nickname}</Link> {c.to && <span className="muted">@{c.to} </span>}{c.body}</p>
            <div className="meta">
              <time dateTime={c.created_at}>{timeAgo(c.created_at)}</time>
              <button onClick={() => { setReplyTo(c); input.current?.focus() }}>답글</button>
              {(c.author.id === me.id || me.role === 'admin') && (
                confirming === c.id
                  ? <button className="danger" disabled={busy} onClick={() => run(() => api.deleteComment(c.id))}>정말 삭제</button>
                  : <button onClick={() => setConfirming(c.id)}>삭제</button>
              )}
            </div>
          </>
        )}
      </div>
    </li>
  )

  return (
    <section className="comments" aria-label="댓글">
      {!list && !error && <p className="muted">댓글 불러오는 중…</p>}
      {list && (
        <ul>
          {toThreads(list).map((t) => (
            <li key={t.root.id}>
              <ul>{row(t.root)}</ul>
              {t.replies.length > 0 && <ul className="replies">{t.replies.map(row)}</ul>}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <form onSubmit={submit}>
        {replyTo && (
          <p className="replying">
            {replyTo.author.nickname}님에게 답글
            <button type="button" className="icon" onClick={() => setReplyTo(null)} aria-label="답글 취소"><X /></button>
          </p>
        )}
        <div className="row">
          <input ref={input} value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000}
            placeholder="댓글 달기" aria-label="댓글 내용" />
          <button className="text-btn" disabled={busy || !body.trim()}>게시</button>
        </div>
      </form>
    </section>
  )
}
