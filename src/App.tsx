import { useCallback, useEffect, useState } from 'react'
import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { Bell, Home, Search, ShieldCheck, SquarePlus, UserRound } from 'lucide-react'
import { api, isDemo } from './api'
import { APP_NAME } from './config'
import { AppContext } from './context'
import { errorText } from './lib/format'
import type { Profile } from './types'
import AuthPage from './pages/AuthPage'
import FeedPage from './pages/FeedPage'
import SearchPage from './pages/SearchPage'
import PostPage from './pages/PostPage'
import ProfilePage from './pages/ProfilePage'
import NoticesPage from './pages/NoticesPage'
import MembersPage from './pages/MembersPage'
import Composer from './components/Composer'

export default function App() {
  const [userId, setUserId] = useState<string | null>()
  const [me, setMe] = useState<Profile | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [unread, setUnread] = useState(0)
  const [composing, setComposing] = useState(false)
  const [feedVersion, setFeedVersion] = useState(0)

  useEffect(() => api.onAuth(setUserId), [])

  useEffect(() => {
    setMe(null)
    setError('')
    setComposing(false)
    if (!userId) return
    let live = true
    api.getProfile(userId).then(
      (p) => live && (p ? setMe(p) : setError('회원 정보를 찾을 수 없습니다. 관리자에게 문의해주세요.')),
      (e) => live && setError(errorText(e)),
    )
    return () => { live = false }
  }, [userId, attempt])

  const activeId = me && !me.is_blocked ? me.id : null
  const refreshUnread = useCallback(() => void api.unreadCount().then(setUnread, () => {}), [])
  useEffect(() => {
    if (!activeId) return
    refreshUnread()
    const stop = api.watchNotices(activeId, refreshUnread)
    window.addEventListener('focus', refreshUnread)
    return () => {
      stop()
      window.removeEventListener('focus', refreshUnread)
    }
  }, [activeId, refreshUnread])

  if (userId === null) return <AuthPage />
  if (error || me?.is_blocked) {
    return (
      <main className="notice-screen">
        <h1>{error ? '불러오지 못했습니다' : '이용이 제한된 계정입니다'}</h1>
        <p>{error || '게시판을 이용하려면 관리자에게 문의해주세요.'}</p>
        <div className="row">
          {error && <button className="btn primary" onClick={() => setAttempt((n) => n + 1)}>다시 시도</button>}
          <button className="btn" onClick={() => api.signOut()}>로그아웃</button>
        </div>
      </main>
    )
  }
  if (!me) return <p className="empty" role="status">불러오는 중…</p>

  return (
    <AppContext.Provider value={{ me, setMe, feedVersion, unread, setUnread }}>
      <div className="shell">
        <nav className="nav" aria-label="주 메뉴">
          <NavLink to="/" className="brand">{APP_NAME}</NavLink>
          <NavLink to="/" end><Home /><span>홈</span></NavLink>
          <NavLink to="/search"><Search /><span>검색</span></NavLink>
          <button onClick={() => setComposing(true)}><SquarePlus /><span>글쓰기</span></button>
          <NavLink to="/notices">
            <i className="bell"><Bell />{unread > 0 && <b className="badge">{unread > 99 ? '99+' : unread}</b>}</i>
            <span>알림{unread > 0 && <em className="sr"> {unread}개 안 읽음</em>}</span>
          </NavLink>
          <NavLink to={`/u/${me.id}`}><UserRound /><span>내 정보</span></NavLink>
          {me.role === 'admin' && <NavLink to="/members"><ShieldCheck /><span>회원 관리</span></NavLink>}
        </nav>
        <main className="main">
          {isDemo && <p className="demo">체험 모드입니다. 올린 내용은 새로고침하면 사라집니다.</p>}
          <Routes>
            <Route path="/" element={<FeedPage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/p/:id" element={<PostPage />} />
            <Route path="/u/:id" element={<ProfilePage />} />
            <Route path="/notices" element={<NoticesPage />} />
            {me.role === 'admin' && <Route path="/members" element={<MembersPage />} />}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
      {composing && (
        <Composer
          onClose={() => setComposing(false)}
          onSaved={() => { setComposing(false); setFeedVersion((n) => n + 1) }}
        />
      )}
    </AppContext.Provider>
  )
}
