import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import Avatar from '../components/Avatar'
import { errorText, fullDate } from '../lib/format'
import type { Profile } from '../types'

export default function MembersPage() {
  const [list, setList] = useState<Profile[]>()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  useEffect(() => { api.members().then(setList, (e) => setError(errorText(e))) }, [])

  async function toggle(p: Profile) {
    setBusy(p.id)
    setError('')
    try {
      await api.setBlocked(p.id, !p.is_blocked)
      setList((old) => old?.map((x) => (x.id === p.id ? { ...x, is_blocked: !p.is_blocked } : x)))
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy('')
    }
  }

  return (
    <>
      <h1>회원 관리</h1>
      <p className="muted">차단된 회원은 글을 보거나 쓸 수 없습니다.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {!list && !error && <p className="empty" role="status">불러오는 중…</p>}
      <ul className="list">
        {list?.map((p) => (
          <li key={p.id} className="member">
            <Avatar user={p} />
            <div className="grow">
              <Link to={`/u/${p.id}`} className="name">{p.nickname}</Link>
              <p className="muted">{fullDate(p.created_at)} 가입{p.is_blocked && <span className="danger"> 차단됨</span>}</p>
            </div>
            {p.role === 'admin' ? <span className="muted">관리자</span>
              : <button className={p.is_blocked ? 'btn' : 'btn danger'} disabled={busy === p.id} onClick={() => toggle(p)}>{p.is_blocked ? '차단 해제' : '차단'}</button>}
          </li>
        ))}
      </ul>
    </>
  )
}
