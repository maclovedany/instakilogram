import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../api'
import Avatar from '../components/Avatar'
import Modal from '../components/Modal'
import PostList from '../components/PostList'
import { IMAGE_ACCEPT } from '../config'
import { useApp } from '../context'
import { errorText, fullDate } from '../lib/format'
import type { Profile } from '../types'

export default function ProfilePage() {
  const { id } = useParams()
  const { me } = useApp()
  const [other, setOther] = useState<Profile | null>()
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const mine = id === me.id

  useEffect(() => {
    if (mine) return
    let live = true
    setOther(undefined)
    setError('')
    api.getProfile(id!).then((p) => live && setOther(p), (e) => live && setError(errorText(e)))
    return () => { live = false }
  }, [id, mine])

  const user = mine ? me : other
  if (error) return <p className="empty" role="alert">{error}</p>
  if (user === undefined) return <p className="empty" role="status">불러오는 중…</p>
  if (!user) return <p className="empty">없는 회원입니다.</p>
  return (
    <>
      <header className="profile">
        <Avatar user={user} size={76} />
        <div className="grow">
          <h1>{user.nickname}</h1>
          <p className="muted">{user.role === 'admin' ? '관리자, ' : ''}{fullDate(user.created_at)} 가입</p>
          {mine && (
            <div className="row">
              <button className="btn" onClick={() => setEditing(true)}>내 정보 수정</button>
              <button className="btn" onClick={() => api.signOut().catch((e) => setError(errorText(e)))}>로그아웃</button>
            </div>
          )}
        </div>
      </header>
      <PostList key={user.id} author={user.id} empty="아직 올린 글이 없습니다." />
      {editing && <EditProfile onClose={() => setEditing(false)} />}
    </>
  )
}

function EditProfile({ onClose }: { onClose(): void }) {
  const { me, setMe } = useApp()
  const [nickname, setNickname] = useState(me.nickname)
  const [photo, setPhoto] = useState<File>()
  const [preview, setPreview] = useState(me.avatar_url)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const picker = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!photo) return
    const url = URL.createObjectURL(photo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const name = nickname.trim()
      if ([...name].length < 2) throw new Error('닉네임은 2자 이상 입력해주세요.')
      if (password) await api.changePassword(password)
      setPassword('')
      if (photo || name !== me.nickname) setMe(await api.updateProfile(me, name, photo))
      onClose()
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <Modal title="내 정보 수정" busy={busy} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="row">
          <Avatar user={{ ...me, avatar_url: preview }} size={64} />
          <input ref={picker} type="file" hidden accept={IMAGE_ACCEPT} onChange={(e) => e.target.files?.[0] && setPhoto(e.target.files[0])} />
          <button type="button" className="btn" onClick={() => picker.current!.click()}>사진 바꾸기</button>
        </div>
        <label>닉네임<input required minLength={2} maxLength={20} value={nickname} onChange={(e) => setNickname(e.target.value)} /></label>
        <label>새 비밀번호
          <input type="password" minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <small>바꿀 때만 8자 이상 입력하세요.</small>
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? '저장 중…' : '저장'}</button>
      </form>
    </Modal>
  )
}
