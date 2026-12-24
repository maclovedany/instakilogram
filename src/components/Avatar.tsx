import type { Author } from '../types'

export default function Avatar({ user, size = 36 }: { user: Author; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden>
      {user.avatar_url ? <img src={user.avatar_url} alt="" /> : [...user.nickname][0]}
    </span>
  )
}
