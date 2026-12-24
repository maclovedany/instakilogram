import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import PostCard from '../components/PostCard'
import { errorText } from '../lib/format'
import type { Post } from '../types'

export default function PostPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [post, setPost] = useState<Post | null>()
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    setPost(undefined)
    setError('')
    api.getPost(id!).then((p) => live && setPost(p), (e) => live && setError(errorText(e)))
    return () => { live = false }
  }, [id])
  if (error) return <p className="empty" role="alert">{error}</p>
  if (post === undefined) return <p className="empty" role="status">불러오는 중…</p>
  if (!post) return <p className="empty">삭제되었거나 없는 글입니다.</p>
  return <PostCard key={post.id} post={post} open onDeleted={() => navigate('/', { replace: true })} />
}
