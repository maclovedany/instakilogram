// Supabase 연결 전에 화면을 둘러보기 위한 가짜 데이터입니다. 새로고침하면 초기화되며 배포판에는 포함되지 않습니다.
import { PAGE_SIZE } from './index'
import { kindOf } from '../config'
import type { Api, Attachment, Author, Category, Comment, Notice, Post, Profile } from '../types'

const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString()
const id = () => crypto.randomUUID()
const svg = (body: string) =>
  'data:image/svg+xml,' +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">${body}</svg>`)

const hills = svg(
  '<rect width="800" height="800" fill="#f4c79a"/><circle cx="560" cy="270" r="88" fill="#fff2d8"/><path d="M0 520 210 330 400 510 560 390 800 560V800H0z" fill="#c9785c"/><path d="M0 640 240 500 470 650 650 560 800 640V800H0z" fill="#5d4150"/>',
)
const table = svg(
  '<rect width="800" height="800" fill="#dfe7e2"/><circle cx="400" cy="400" r="270" fill="#fff"/><circle cx="400" cy="400" r="205" fill="#e8ece9"/><circle cx="340" cy="360" r="82" fill="#d8583f"/><circle cx="470" cy="350" r="62" fill="#e9b44c"/><circle cx="430" cy="475" r="88" fill="#4e7d5b"/>',
)

export function createDemoApi(): Api {
  const person = (nickname: string, role: Profile['role'] = 'member', days = 30): Profile => ({
    id: id(), nickname, role, avatar_path: null, is_blocked: false, created_at: ago(days * 1440),
  })
  const me = person('나(체험)', 'admin', 90)
  const [sun, tree, cat] = [person('햇살', 'member', 60), person('느티나무'), person('고양이집사', 'member', 5)]
  const people = [me, sun, tree, cat]

  const att = (name: string, size: number, url?: string): Attachment => ({
    id: id(), path: name, name, size, kind: kindOf(name)!, url,
  })
  const post = (author: Author, category: Category, body: string, min: number, attachments: Attachment[] = [], likes = 0): Post => ({
    id: id(), author, category, body, attachments, created_at: ago(min), edited_at: null,
    is_pinned: false, like_count: likes, comment_count: 0, liked: false,
  })
  const posts: Post[] = [
    post(sun, 'daily', '주말에 다녀온 산이에요. 점심때 먹은 것도 같이 올려요!', 12, [att('산.jpg', 420000, hills), att('점심.jpg', 380000, table)], 4),
    post(tree, 'file', '회의 때 말씀드린 양식입니다. 필요하신 분은 내려받아 쓰세요.', 95, [att('회의록 양식.hwp', 48000), att('1분기 일정표.xlsx', 132000)], 2),
    post(cat, 'question', '3층 프린터 연결이 안 되는데, 저만 그런가요?', 260, [], 1),
    { ...post(me, 'notice', '사내 소통 게시판을 열었습니다.\n사진, 자료, 궁금한 점을 편하게 올려주세요.', 1500, [], 7), is_pinned: true },
  ]
  const comments = new Map<string, Comment[]>()
  const say = (p: Post, author: Author, body: string, min: number, parent_id: string | null = null) => {
    const c: Comment = { id: id(), parent_id, body, author, is_deleted: false, created_at: ago(min) }
    comments.set(p.id, [...(comments.get(p.id) ?? []), c])
    p.comment_count++
    return c
  }
  const q = say(posts[0], tree, '와, 어느 산이에요?', 9)
  say(posts[0], sun, '북한산이요. 생각보다 안 힘들어요.', 6, q.id)
  say(posts[2], sun, '저도 아침에 안 됐는데 껐다 켜니 됐어요.', 200)

  let notices: Notice[] = [
    { id: id(), type: 'comment', post_id: posts[3].id, is_read: false, created_at: ago(30), actor: cat },
    { id: id(), type: 'like', post_id: posts[3].id, is_read: false, created_at: ago(70), actor: sun },
  ]
  let notifyAuth: (id: string | null) => void = () => {}
  const find = (pid: string) => posts.find((p) => p.id === pid)!
  const copy = <T,>(v: T): T => structuredClone(v)
  const wait = () => new Promise((r) => setTimeout(r, 150))

  return {
    onAuth(cb) { notifyAuth = cb; cb(me.id); return () => {} },
    async signUp(_e, _p, nickname) { me.nickname = nickname; notifyAuth(me.id); return 'ok' },
    async signIn() { await wait(); notifyAuth(me.id) },
    async signOut() { notifyAuth(null) },
    async changePassword() { await wait() },
    async getProfile(pid) { return copy(people.find((p) => p.id === pid) ?? null) },
    async updateProfile(_me, nickname, avatar) {
      me.nickname = nickname
      if (avatar) me.avatar_url = URL.createObjectURL(avatar)
      return copy(me)
    },
    async members() { return copy(people) },
    async setBlocked(pid, value) { people.find((p) => p.id === pid)!.is_blocked = value },
    async feed(f, before) {
      await wait()
      const text = f.query?.toLowerCase()
      return copy(
        posts
          .filter((p) =>
            (!f.category || p.category === f.category) && (!f.author || p.author.id === f.author) &&
            (f.pinned === undefined || p.is_pinned === f.pinned) && (!before || p.created_at < before.created_at) &&
            (!text || [p.body, p.author.nickname, ...p.attachments.map((a) => a.name)].some((s) => s.toLowerCase().includes(text))))
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .slice(0, PAGE_SIZE),
      )
    },
    async getPost(pid) { return copy(find(pid) ?? null) },
    async createPost(category, body, files, onProgress) {
      const list: Attachment[] = []
      for (const f of files) {
        await wait()
        list.push(att(f.name, f.size, URL.createObjectURL(f)))
        onProgress(list.length)
      }
      posts.unshift(post(me, category, body, 0, list))
    },
    async updatePost(pid, category, body) { Object.assign(find(pid), { category, body, edited_at: ago(0) }) },
    async deletePost(p) { posts.splice(posts.findIndex((x) => x.id === p.id), 1) },
    async setPinned(pid, value) { find(pid).is_pinned = value },
    async setLike(pid, value) {
      const p = find(pid)
      p.liked = value
      p.like_count += value ? 1 : -1
    },
    async download() { throw new Error('체험 모드에서는 내려받을 수 없습니다.') },
    async comments(pid) { await wait(); return copy(comments.get(pid) ?? []) },
    async addComment(pid, body, parentId) { say(find(pid), me, body, 0, parentId) },
    async deleteComment(cid) {
      for (const [pid, list] of comments) {
        const c = list.find((x) => x.id === cid)
        if (!c) continue
        find(pid).comment_count--
        if (list.some((x) => x.parent_id === cid)) Object.assign(c, { body: '', is_deleted: true })
        else comments.set(pid, list.filter((x) => x !== c))
      }
    },
    async notices() { return copy(notices) },
    async unreadCount() { return notices.filter((n) => !n.is_read).length },
    async markAllRead() { notices = notices.map((n) => ({ ...n, is_read: true })) },
    watchNotices() { return () => {} },
  }
}
