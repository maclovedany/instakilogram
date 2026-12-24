import { useCallback, useEffect, useRef, useState } from 'react'
import { api, PAGE_SIZE } from '../api'
import { useApp } from '../context'
import { errorText } from '../lib/format'
import type { Category, Post } from '../types'
import PostCard from './PostCard'

export default function PostList({ category, query, author, pinnedFirst, empty }: {
  category?: Category
  query?: string
  author?: string
  /** 고정된 글을 맨 위에 따로 보여줍니다. */
  pinnedFirst?: boolean
  empty: string
}) {
  const { feedVersion } = useApp()
  const [posts, setPosts] = useState<Post[]>([])
  const [cursor, setCursor] = useState<Post | null>(null)
  const [state, setState] = useState<'loading' | 'idle' | 'done' | 'error'>('loading')
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const request = useRef(0)
  const end = useRef<HTMLDivElement>(null)

  const load = useCallback(async (after: Post | null) => {
    const ticket = ++request.current
    setState('loading')
    try {
      const filter = { category, query, author }
      const [pinned, page] = await Promise.all([
        pinnedFirst && !after ? api.feed({ ...filter, pinned: true }) : [],
        api.feed(pinnedFirst ? { ...filter, pinned: false } : filter, after ?? undefined),
      ])
      if (ticket !== request.current) return
      setPosts((old) => (after ? [...old, ...page] : [...pinned, ...page]))
      setCursor(page.at(-1) ?? null)
      setState(page.length < PAGE_SIZE ? 'done' : 'idle')
    } catch (e) {
      if (ticket !== request.current) return
      setError(errorText(e))
      setState('error')
    }
  }, [category, query, author, pinnedFirst])

  useEffect(() => {
    setPosts([])
    setCursor(null)
    load(null)
    return () => { request.current++ }
  }, [load, feedVersion, version])

  useEffect(() => {
    if (state !== 'idle') return
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) load(cursor) }, { rootMargin: '600px' })
    seen.observe(end.current!)
    return () => seen.disconnect()
  }, [state, cursor, load])

  return (
    <div className="posts">
      {posts.map((p) => (
        <PostCard key={p.id} post={p}
          onDeleted={() => setPosts((old) => old.filter((x) => x.id !== p.id))}
          onPinned={() => setVersion((n) => n + 1)} />
      ))}
      {state === 'done' && posts.length === 0 && <p className="empty">{empty}</p>}
      {state === 'loading' && <p className="empty" role="status">불러오는 중…</p>}
      {state === 'error' && (
        <div className="empty" role="alert">
          <p>{error}</p>
          <button className="btn" onClick={() => load(cursor)}>다시 시도</button>
        </div>
      )}
      <div ref={end} />
    </div>
  )
}
