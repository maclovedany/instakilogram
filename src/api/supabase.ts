import { createClient } from '@supabase/supabase-js'
import { PAGE_SIZE } from './index'
import { extOf, kindOf } from '../config'
import { shrinkImage } from '../lib/image'
import type { Api, Attachment, Author, Comment, FeedFilter, Notice, Post, Profile } from '../types'

const BUCKET = 'media'
const URL_SECONDS = 6 * 60 * 60
const AUTHOR = 'id, nickname, avatar_path'
const POST = `id, category, body, is_pinned, created_at, edited_at,
  author:profiles!posts_author_id_fkey(${AUTHOR}),
  attachments(id, path, name, size, kind, position),
  likes(count), mine:likes(user_id), comments(count)`

const MESSAGES: [RegExp, string][] = [
  [/schema cache/i, 'DB가 아직 준비되지 않았습니다. Supabase SQL Editor에서 schema.sql을 실행해주세요.'],
  [/invalid login credentials/i, '이메일 또는 비밀번호가 맞지 않습니다.'],
  [/already registered|already exists/i, '이미 가입된 이메일입니다.'],
  [/email not confirmed/i, '메일함에서 가입 확인을 먼저 완료해주세요.'],
  [/profiles_nickname_key/i, '이미 사용 중인 닉네임입니다.'],
  [/database error saving new user/i, '닉네임을 사용할 수 없습니다. 다른 닉네임으로 시도해주세요.'],
  [/rate limit|too many requests/i, '요청이 많습니다. 잠시 후 다시 시도해주세요.'],
  [/different from the old/i, '지금 비밀번호와 다른 비밀번호를 입력해주세요.'],
  [/password/i, '더 길고 복잡한 비밀번호를 입력해주세요.'],
  [/invalid.*email|email.*invalid/i, '이메일 주소를 확인해주세요.'],
  [/not_allowed|row-level security|permission denied/i, '권한이 없습니다.'],
  [/exceeded the maximum allowed size/i, '파일이 너무 큽니다.'],
  [/failed to fetch|network/i, '연결할 수 없습니다. 인터넷 상태를 확인해주세요.'],
]

function fail(error: { message: string }): never {
  console.error(error)
  throw new Error(MESSAGES.find(([re]) => re.test(error.message))?.[1] ?? '처리하지 못했습니다. 다시 시도해주세요.')
}

export function createSupabaseApi(url: string, key: string): Api {
  const sb = createClient(url, key)
  const urls = new Map<string, { url: string; until: number }>()

  async function uid() {
    const { data } = await sb.auth.getSession()
    if (!data.session) throw new Error('다시 로그인해주세요.')
    return data.session.user.id
  }

  /** 비공개 파일을 볼 수 있는 임시 주소를 한 번에 발급받습니다. */
  async function sign(paths: (string | null)[]) {
    const now = Date.now()
    const need = [...new Set(paths)].filter((p): p is string => !!p && (urls.get(p)?.until ?? 0) < now)
    if (!need.length) return
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(need, URL_SECONDS)
    if (error) return console.error(error)
    for (const d of data) {
      if (d.path && d.signedUrl) urls.set(d.path, { url: d.signedUrl, until: now + (URL_SECONDS / 2) * 1000 })
    }
  }
  const withAvatar = <T extends Author>(a: T): T => ({ ...a, avatar_url: urls.get(a.avatar_path ?? '')?.url })

  async function toPosts(rows: any[]): Promise<Post[]> {
    await sign(
      rows.flatMap((r) => [
        r.author.avatar_path,
        ...r.attachments.filter((a: Attachment) => a.kind !== 'file').map((a: Attachment) => a.path),
      ]),
    )
    return rows.map(({ likes, mine, comments, ...r }) => ({
      ...r,
      author: withAvatar(r.author),
      attachments: r.attachments
        .sort((a: any, b: any) => a.position - b.position)
        .map((a: Attachment) => ({ ...a, url: urls.get(a.path)?.url })),
      like_count: likes[0]?.count ?? 0,
      comment_count: comments[0]?.count ?? 0,
      liked: mine.length > 0,
    }))
  }

  async function upload(file: File, userId: string) {
    const path = `${userId}/${crypto.randomUUID()}.${extOf(file.name)}`
    const { error } = await sb.storage.from(BUCKET).upload(path, file, { cacheControl: '31536000' })
    if (error) fail(error)
    return path
  }
  async function removeFiles(paths: string[]) {
    if (!paths.length) return
    const { error } = await sb.storage.from(BUCKET).remove(paths)
    if (error) console.error('파일 정리 실패', error)
  }

  async function getProfile(id: string) {
    const { data, error } = await sb.from('profiles').select('*').eq('id', id).maybeSingle()
    if (error) fail(error)
    if (!data) return null
    await sign([data.avatar_path])
    return withAvatar(data as Profile)
  }

  return {
    onAuth(cb) {
      const { data } = sb.auth.onAuthStateChange((_event, session) => cb(session?.user.id ?? null))
      return () => data.subscription.unsubscribe()
    },
    async signUp(email, password, nickname) {
      const free = await sb.rpc('nickname_available', { p_nickname: nickname })
      if (free.error) fail(free.error)
      if (!free.data) throw new Error('이미 사용 중인 닉네임입니다.')
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { nickname } } })
      if (error) fail(error)
      return data.session ? 'ok' : 'confirm'
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password })
      if (error) fail(error)
    },
    async signOut() {
      const { error } = await sb.auth.signOut({ scope: 'local' })
      if (error) fail(error)
    },
    async changePassword(password) {
      const { error } = await sb.auth.updateUser({ password })
      if (error) fail(error)
    },

    getProfile,
    async updateProfile(me, nickname, avatar) {
      const path = avatar ? await upload(await shrinkImage(avatar, 320), me.id) : me.avatar_path
      const { error } = await sb.from('profiles').update({ nickname, avatar_path: path }).eq('id', me.id)
      if (error) {
        if (avatar) await removeFiles([path!])
        fail(error)
      }
      if (avatar && me.avatar_path) await removeFiles([me.avatar_path])
      return (await getProfile(me.id))!
    },
    async members() {
      const { data, error } = await sb.from('profiles').select('*').order('created_at')
      if (error) fail(error)
      await sign(data.map((p) => p.avatar_path))
      return (data as Profile[]).map(withAvatar)
    },
    async setBlocked(id, value) {
      const { error } = await sb.rpc('set_blocked', { p_id: id, p_value: value })
      if (error) fail(error)
    },

    async feed(f: FeedFilter, before) {
      const me = await uid()
      // RPC 결과에는 첨부·좋아요·댓글 조건을 함께 걸 수 없어서, 글 번호만 받은 뒤 posts에서 읽습니다.
      const found = await sb
        .rpc('feed', {
          p_category: f.category ?? null,
          p_query: f.query || null,
          p_author: f.author ?? null,
          p_pinned: f.pinned ?? null,
          p_before: before?.created_at ?? null,
          p_before_id: before?.id ?? null,
          p_limit: PAGE_SIZE,
        })
        .select('id')
      if (found.error) fail(found.error)
      const ids = (found.data as { id: string }[]).map((p) => p.id)
      if (!ids.length) return []
      const { data, error } = await sb
        .from('posts')
        .select(POST)
        .in('id', ids)
        .eq('mine.user_id', me)
        .eq('comments.is_deleted', false)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
      if (error) fail(error)
      return toPosts(data as any[])
    },
    async getPost(id) {
      const me = await uid()
      const { data, error } = await sb
        .from('posts')
        .select(POST)
        .eq('id', id)
        .eq('mine.user_id', me)
        .eq('comments.is_deleted', false)
        .maybeSingle()
      if (error?.code === '22P02') return null // 잘못된 주소
      if (error) fail(error)
      return data ? (await toPosts([data]))[0] : null
    },
    async createPost(category, body, files, onProgress) {
      const me = await uid()
      const saved: { path: string; name: string; size: number; kind: string }[] = []
      try {
        for (const original of files) {
          const kind = kindOf(original.name)!
          const file = kind === 'image' ? await shrinkImage(original, 1800) : original
          saved.push({ path: await upload(file, me), name: original.name, size: file.size, kind })
          onProgress(saved.length)
        }
        const { error } = await sb.rpc('create_post', { p_category: category, p_body: body, p_files: saved })
        if (error) fail(error)
      } catch (e) {
        await removeFiles(saved.map((s) => s.path))
        throw e
      }
    },
    async updatePost(id, category, body) {
      const { data, error } = await sb.from('posts').update({ category, body }).eq('id', id).select('id')
      if (error) fail(error)
      if (!data.length) throw new Error('이미 삭제되었거나 수정할 수 없는 글입니다.')
    },
    async deletePost(post) {
      const { error } = await sb.from('posts').delete().eq('id', post.id)
      if (error) fail(error)
      await removeFiles(post.attachments.map((a) => a.path))
    },
    async setPinned(id, value) {
      const { error } = await sb.rpc('set_pinned', { p_id: id, p_value: value })
      if (error) fail(error)
    },
    async setLike(id, value) {
      const { error } = value
        ? await sb.from('likes').insert({ post_id: id })
        : await sb.from('likes').delete().eq('post_id', id).eq('user_id', await uid())
      if (error && error.code !== '23505') fail(error) // 이미 누른 좋아요는 무시
    },
    async download(file) {
      const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(file.path, 60, { download: file.name })
      if (error) fail(error)
      window.location.assign(data.signedUrl)
    },

    async comments(postId) {
      const { data, error } = await sb
        .from('comments')
        .select(`id, parent_id, body, is_deleted, created_at, author:profiles!comments_author_id_fkey(${AUTHOR})`)
        .eq('post_id', postId)
        .order('created_at')
      if (error) fail(error)
      const rows = data as unknown as Comment[]
      await sign(rows.map((c) => c.author.avatar_path))
      return rows.map((c) => ({ ...c, author: withAvatar(c.author) }))
    },
    async addComment(postId, body, parentId) {
      const { error } = await sb.from('comments').insert({ post_id: postId, body, parent_id: parentId })
      if (error?.code === '23503') throw new Error('삭제된 글이나 댓글에는 쓸 수 없습니다.')
      if (error) fail(error)
    },
    async deleteComment(id) {
      const { error } = await sb.rpc('delete_comment', { p_id: id })
      if (error) fail(error)
    },

    async notices() {
      const { data, error } = await sb
        .from('notifications')
        .select(`id, type, post_id, is_read, created_at, actor:profiles!notifications_actor_id_fkey(${AUTHOR})`)
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) fail(error)
      const rows = data as unknown as Notice[]
      await sign(rows.map((n) => n.actor.avatar_path))
      return rows.map((n) => ({ ...n, actor: withAvatar(n.actor) }))
    },
    async unreadCount() {
      const { count, error } = await sb
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('is_read', false)
      if (error) fail(error)
      return count ?? 0
    },
    async markAllRead() {
      const { error } = await sb.from('notifications').update({ is_read: true }).eq('is_read', false)
      if (error) fail(error)
    },
    watchNotices(userId, cb) {
      const channel = sb
        .channel(`notices-${crypto.randomUUID()}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
          cb,
        )
        .subscribe()
      return () => void sb.removeChannel(channel)
    },
  }
}
