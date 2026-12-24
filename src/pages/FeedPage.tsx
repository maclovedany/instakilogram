import { useSearchParams } from 'react-router-dom'
import PostList from '../components/PostList'
import { CATEGORIES } from '../config'
import type { Category } from '../types'

export default function FeedPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('c')
  const category = raw && raw in CATEGORIES ? (raw as Category) : undefined
  return (
    <>
      <h1 className="sr">홈</h1>
      <div className="chips tabs" role="group" aria-label="분류">
        <button className="chip" aria-pressed={!category} onClick={() => setParams({})}>전체</button>
        {(Object.keys(CATEGORIES) as Category[]).map((c) => (
          <button key={c} className="chip" aria-pressed={category === c} onClick={() => setParams({ c })}>{CATEGORIES[c]}</button>
        ))}
      </div>
      <PostList category={category} pinnedFirst empty="아직 글이 없습니다. 글쓰기를 눌러 첫 글을 올려보세요." />
    </>
  )
}
