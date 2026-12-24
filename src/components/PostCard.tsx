import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Ellipsis, Heart, MessageCircle, Pin } from 'lucide-react'
import { api } from '../api'
import { CATEGORIES } from '../config'
import { useApp } from '../context'
import { errorText, fullDate, timeAgo } from '../lib/format'
import type { Post } from '../types'
import Avatar from './Avatar'
import Comments from './Comments'
import Composer from './Composer'
import { Files, Gallery } from './Media'

export default function PostCard({ post: initial, open = false, onDeleted, onPinned }: {
  post: Post
  open?: boolean
  onDeleted(): void
  onPinned?(): void
}) {
  const { me } = useApp()
  const [post, setPost] = useState(initial)
  const [showComments, setShowComments] = useState(open)
  const [menu, setMenu] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menu) return
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !menuRef.current?.contains(e.target as Node)) setMenu(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [menu])

  const mine = post.author.id === me.id
  const admin = me.role === 'admin'
  const media = post.attachments.filter((a) => a.kind !== 'file')
  const files = post.attachments.filter((a) => a.kind === 'file')

  async function run(work: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try { await work() } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  const like = () => run(async () => {
    const liked = !post.liked
    const flip = (on: boolean) => setPost((p) => ({ ...p, liked: on, like_count: p.like_count + (on ? 1 : -1) }))
    flip(liked)
    try { await api.setLike(post.id, liked) } catch (e) { flip(!liked); throw e }
  })

  return (
    <article className="post">
      <header>
        <Link to={`/u/${post.author.id}`} aria-label={`${post.author.nickname} 프로필`}><Avatar user={post.author} /></Link>
        <div className="grow">
          <Link to={`/u/${post.author.id}`} className="name">{post.author.nickname}</Link>
          <p className="meta">
            {CATEGORIES[post.category]}
            <Link to={`/p/${post.id}`} title={fullDate(post.created_at)}><time dateTime={post.created_at}>{timeAgo(post.created_at)}</time></Link>
            {post.edited_at && <span>수정됨</span>}
          </p>
        </div>
        {post.is_pinned && <span className="pinned"><Pin />고정</span>}
        {(mine || admin) && (
          <div className="menu" ref={menuRef}>
            <button className="icon" aria-label="글 메뉴" aria-expanded={menu} onClick={() => { setMenu(!menu); setConfirming(false) }}><Ellipsis /></button>
            {menu && (
              <div className="menu-list">
                {mine && <button onClick={() => { setMenu(false); setEditing(true) }}>수정</button>}
                {admin && <button disabled={busy} onClick={() => run(async () => {
                  await api.setPinned(post.id, !post.is_pinned)
                  setPost((p) => ({ ...p, is_pinned: !p.is_pinned }))
                  setMenu(false)
                  onPinned?.()
                })}>{post.is_pinned ? '고정 해제' : '상단 고정'}</button>}
                {confirming
                  ? <button className="danger" disabled={busy} onClick={() => run(async () => { await api.deletePost(post); onDeleted() })}>정말 삭제할까요?</button>
                  : <button className="danger" onClick={() => setConfirming(true)}>삭제</button>}
              </div>
            )}
          </div>
        )}
      </header>
      {media.length > 0 && <Gallery items={media} />}
      {post.body && <p className="body">{post.body}</p>}
      {files.length > 0 && <Files items={files} />}
      <div className="actions">
        <button className={post.liked ? 'liked' : ''} aria-pressed={post.liked} aria-label={`좋아요 ${post.like_count}개`} onClick={like}><Heart />{post.like_count}</button>
        <button aria-expanded={showComments} aria-label={`댓글 ${post.comment_count}개`} onClick={() => setShowComments(!showComments)}><MessageCircle />{post.comment_count}</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {showComments && <Comments postId={post.id} onCount={(n) => setPost((p) => ({ ...p, comment_count: n }))} />}
      {editing && (
        <Composer post={post} onClose={() => setEditing(false)} onSaved={(category, body) => {
          setPost((p) => ({ ...p, category, body, edited_at: new Date().toISOString() }))
          setEditing(false)
        }} />
      )}
    </article>
  )
}
