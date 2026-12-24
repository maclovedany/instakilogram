import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import PostList from '../components/PostList'

export default function SearchPage() {
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const [text, setText] = useState(query)
  return (
    <>
      <h1>검색</h1>
      <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); setParams(text.trim() ? { q: text.trim() } : {}) }}>
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} autoFocus maxLength={100}
          placeholder="글 내용, 닉네임, 파일 이름" aria-label="검색어" />
        <button className="btn primary">검색</button>
      </form>
      {query && <PostList query={query} empty={`"${query}"에 맞는 글이 없습니다.`} />}
    </>
  )
}
