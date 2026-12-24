import { createContext, useContext } from 'react'
import type { Profile } from './types'

interface AppState {
  me: Profile
  setMe(p: Profile): void
  /** 글을 새로 올리면 값이 바뀌어 피드를 다시 불러옵니다. */
  feedVersion: number
  unread: number
  setUnread(n: number): void
}
export const AppContext = createContext<AppState | null>(null)
export const useApp = () => useContext(AppContext)!
