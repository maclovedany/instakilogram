import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import Avatar from '../components/Avatar'
import { useApp } from '../context'
import { errorText, timeAgo } from '../lib/format'
import type { Notice } from '../types'

const TEXT = {
  like: '내 글을 좋아합니다.',
  comment: '내 글에 댓글을 달았습니다.',
  reply: '내 댓글에 답글을 달았습니다.',
}

export default function NoticesPage() {
  const { unread, setUnread } = useApp()
  const [list, setList] = useState<Notice[]>()
  const [error, setError] = useState('')
  // 화면을 보고 있는 동안 새 알림이 오면 unread가 늘어나 다시 불러옵니다.
  useEffect(() => {
    if (list && unread === 0) return
    let live = true
    api.notices().then(async (rows) => {
      if (!live) return
      setList(rows)
      if (rows.some((n) => !n.is_read)) await api.markAllRead()
      if (live) setUnread(0)
    }).catch((e) => live && setError(errorText(e)))
    return () => { live = false }
  }, [unread]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <h1>알림</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {!list && !error && <p className="empty" role="status">불러오는 중…</p>}
      {list?.length === 0 && <p className="empty">아직 알림이 없습니다. 내 글에 댓글이나 좋아요가 달리면 여기에 표시됩니다.</p>}
      <ul className="list">
        {list?.map((n) => (
          <li key={n.id}>
            <Link to={`/p/${n.post_id}`} className={n.is_read ? '' : 'unread'}>
              <Avatar user={n.actor} />
              <span className="grow"><b>{n.actor.nickname}</b>님이 {TEXT[n.type]}</span>
              <small><time dateTime={n.created_at}>{timeAgo(n.created_at)}</time></small>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
