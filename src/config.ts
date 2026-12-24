import type { Category, Kind } from './types'

// 서비스 이름을 바꾸려면 여기와 index.html 의 <title>을 수정하세요.
export const APP_NAME = '사내 소통'

export const CATEGORIES: Record<Category, string> = {
  notice: '공지',
  daily: '일상',
  file: '자료',
  question: '질문',
}

export const MAX_FILES = 10
export const MAX_SIZE = 50 * 1024 * 1024

// supabase/schema.sql 의 "media 올리기" 정책과 같은 목록이어야 합니다.
const EXTENSIONS: Record<Kind, string[]> = {
  image: ['jpg', 'jpeg', 'png', 'gif', 'webp'],
  video: ['mp4', 'mov', 'webm'],
  file: ['pdf', 'hwp', 'hwpx', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'zip'],
}
export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/gif,image/webp'
export const MEDIA_ACCEPT = `${IMAGE_ACCEPT},video/mp4,video/quicktime,video/webm`
export const FILE_ACCEPT = EXTENSIONS.file.map((e) => '.' + e).join(',')

export const extOf = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '')

export function kindOf(name: string): Kind | null {
  const ext = extOf(name)
  return (Object.keys(EXTENSIONS) as Kind[]).find((k) => EXTENSIONS[k].includes(ext)) ?? null
}
