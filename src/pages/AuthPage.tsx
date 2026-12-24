import { useState, type FormEvent } from 'react'
import { api } from '../api'
import { APP_NAME } from '../config'
import { errorText } from '../lib/format'

export default function AuthPage() {
  const [joining, setJoining] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [nickname, setNickname] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (!joining) await api.signIn(email.trim(), password)
      else {
        if ([...nickname.trim()].length < 2) throw new Error('닉네임은 2자 이상 입력해주세요.')
        if ((await api.signUp(email.trim(), password, nickname.trim())) === 'confirm') {
          setSent(true)
          setJoining(false)
        }
      }
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth">
      <h1>{APP_NAME}</h1>
      <p className="muted">동료들과 사진, 자료, 이야기를 나누는 곳</p>
      {sent && <p className="demo">확인 메일을 보냈습니다. 메일의 링크를 누른 뒤 로그인해주세요.</p>}
      <form onSubmit={submit}>
        <label>이메일
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {joining && (
          <label>닉네임
            <input required minLength={2} maxLength={20} autoComplete="nickname" value={nickname} onChange={(e) => setNickname(e.target.value)} />
            <small>2~20자. 글과 댓글에 표시됩니다.</small>
          </label>
        )}
        <label>비밀번호
          <input type="password" required minLength={joining ? 8 : undefined} value={password}
            autoComplete={joining ? 'new-password' : 'current-password'} onChange={(e) => setPassword(e.target.value)} />
          {joining && <small>8자 이상</small>}
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? '확인 중…' : joining ? '가입하기' : '로그인'}</button>
      </form>
      <p>
        {joining ? '이미 계정이 있나요?' : '처음이신가요?'}{' '}
        <button className="text-btn" onClick={() => { setJoining(!joining); setError('') }}>{joining ? '로그인' : '회원가입'}</button>
      </p>
    </main>
  )
}
