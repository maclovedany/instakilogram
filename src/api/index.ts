import type { Api } from '../types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined

export const PAGE_SIZE = 10
export const configured = Boolean(url && key)
/** Supabase 연결 전, 개발 서버에서만 켜지는 체험 모드 */
export const isDemo = !configured && import.meta.env.DEV

export let api: Api

export async function initApi() {
  if (configured) api = (await import('./supabase')).createSupabaseApi(url!, key!)
  else if (import.meta.env.DEV) api = (await import('./demo')).createDemoApi()
}
