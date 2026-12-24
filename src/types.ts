export type Category = 'notice' | 'daily' | 'file' | 'question'
export type Kind = 'image' | 'video' | 'file'

export interface Profile {
  id: string
  nickname: string
  avatar_path: string | null
  avatar_url?: string
  role: 'member' | 'admin'
  is_blocked: boolean
  created_at: string
}
export type Author = Pick<Profile, 'id' | 'nickname' | 'avatar_path' | 'avatar_url'>

export interface Attachment {
  id: string
  path: string
  name: string
  size: number
  kind: Kind
  url?: string
}

export interface Post {
  id: string
  category: Category
  body: string
  is_pinned: boolean
  created_at: string
  edited_at: string | null
  author: Author
  attachments: Attachment[]
  like_count: number
  comment_count: number
  liked: boolean
}

export interface Comment {
  id: string
  parent_id: string | null
  body: string
  is_deleted: boolean
  created_at: string
  author: Author
}

export interface Notice {
  id: string
  type: 'like' | 'comment' | 'reply'
  post_id: string
  is_read: boolean
  created_at: string
  actor: Author
}

export interface FeedFilter {
  category?: Category
  query?: string
  author?: string
  pinned?: boolean
}

export interface Api {
  /** 로그인 상태가 바뀔 때마다 사용자 id(또는 null)를 알려줍니다. */
  onAuth(cb: (userId: string | null) => void): () => void
  /** 메일 인증이 필요하면 'confirm'을 돌려줍니다. */
  signUp(email: string, password: string, nickname: string): Promise<'ok' | 'confirm'>
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  changePassword(password: string): Promise<void>

  getProfile(id: string): Promise<Profile | null>
  updateProfile(me: Profile, nickname: string, avatar?: File): Promise<Profile>
  members(): Promise<Profile[]>
  setBlocked(id: string, value: boolean): Promise<void>

  feed(filter: FeedFilter, before?: Post): Promise<Post[]>
  getPost(id: string): Promise<Post | null>
  createPost(category: Category, body: string, files: File[], onProgress: (done: number) => void): Promise<void>
  updatePost(id: string, category: Category, body: string): Promise<void>
  deletePost(post: Post): Promise<void>
  setPinned(id: string, value: boolean): Promise<void>
  setLike(id: string, value: boolean): Promise<void>
  download(file: Attachment): Promise<void>

  comments(postId: string): Promise<Comment[]>
  addComment(postId: string, body: string, parentId: string | null): Promise<void>
  deleteComment(id: string): Promise<void>

  notices(): Promise<Notice[]>
  unreadCount(): Promise<number>
  markAllRead(): Promise<void>
  watchNotices(userId: string, cb: () => void): () => void
}
