import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ImagePlus, Paperclip, X } from 'lucide-react'
import { api } from '../api'
import { CATEGORIES, FILE_ACCEPT, MAX_FILES, MAX_SIZE, MEDIA_ACCEPT, kindOf } from '../config'
import { useApp } from '../context'
import { errorText, fileSize } from '../lib/format'
import type { Category, Post } from '../types'
import Modal from './Modal'

interface Picked { file: File; url: string }

export default function Composer({ post, onClose, onSaved }: {
  post?: Post
  onClose(): void
  onSaved(category: Category, body: string): void
}) {
  const { me } = useApp()
  const [category, setCategory] = useState<Category>(post?.category ?? 'daily')
  const [body, setBody] = useState(post?.body ?? '')
  const [picked, setPicked] = useState<Picked[]>([])
  const [error, setError] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const media = useRef<HTMLInputElement>(null)
  const docs = useRef<HTMLInputElement>(null)
  const urls = useRef<string[]>([])
  const busy = progress !== null
  const hasContent = body.trim() !== '' || picked.length > 0 || (post?.attachments.length ?? 0) > 0

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])

  function add(files: File[]) {
    if (busy || post) return
    const problems: string[] = []
    const next = [...picked]
    for (const file of files) {
      if (!kindOf(file.name)) problems.push(`${file.name}: 올릴 수 없는 파일 형식입니다.`)
      else if (file.size > MAX_SIZE) problems.push(`${file.name}: 50MB보다 큽니다.`)
      else if (next.length >= MAX_FILES) {
        problems.push(`파일은 한 번에 ${MAX_FILES}개까지 올릴 수 있습니다.`)
        break
      } else {
        const url = URL.createObjectURL(file)
        urls.current.push(url)
        next.push({ file, url })
      }
    }
    setPicked(next)
    setError(problems.join('\n'))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setProgress(0)
    try {
      if (post) await api.updatePost(post.id, category, body.trim())
      else await api.createPost(category, body.trim(), picked.map((p) => p.file), setProgress)
      onSaved(category, body.trim())
    } catch (err) {
      setError(errorText(err))
      setProgress(null)
    }
  }

  const picker = (ref: typeof media, accept: string) => (
    <input ref={ref} type="file" multiple hidden accept={accept} onChange={(e) => {
      add([...(e.target.files ?? [])])
      e.target.value = ''
    }} />
  )

  return (
    <Modal title={post ? '글 수정' : '새 글'} busy={busy} onClose={onClose}>
      <form className="composer" onSubmit={submit}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); add([...e.dataTransfer.files]) }}>
        <fieldset className="chips" disabled={busy}>
          <legend className="sr">분류</legend>
          {(Object.keys(CATEGORIES) as Category[])
            .filter((c) => c !== 'notice' || me.role === 'admin' || post?.category === 'notice')
            .map((c) => (
              <label key={c} className="chip">
                <input type="radio" name="category" checked={category === c} onChange={() => setCategory(c)} />
                {CATEGORIES[c]}
              </label>
            ))}
        </fieldset>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={5000} rows={6} autoFocus
          disabled={busy} aria-label="내용" placeholder="무슨 이야기를 나눠볼까요?" />
        {picked.length > 0 && (
          <ul className="picked">
            {picked.map((p) => {
              const kind = kindOf(p.file.name)
              return (
                <li key={p.url}>
                  {kind === 'image' ? <img src={p.url} alt="" /> : <Paperclip />}
                  <span className="grow ellipsis">{p.file.name}</span>
                  <small>{fileSize(p.file.size)}</small>
                  <button type="button" className="icon" disabled={busy} aria-label={`${p.file.name} 빼기`}
                    onClick={() => setPicked(picked.filter((x) => x !== p))}><X /></button>
                </li>
              )
            })}
          </ul>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <footer>
          {!post && (
            <>
              {picker(media, MEDIA_ACCEPT)}
              {picker(docs, FILE_ACCEPT)}
              <button type="button" className="btn" disabled={busy} onClick={() => media.current!.click()}><ImagePlus />사진·동영상</button>
              <button type="button" className="btn" disabled={busy} onClick={() => docs.current!.click()}><Paperclip />자료</button>
            </>
          )}
          <button className="btn primary push" disabled={busy || !hasContent}>
            {busy ? (picked.length ? `올리는 중 ${progress}/${picked.length}` : '저장 중…') : post ? '저장' : '올리기'}
          </button>
        </footer>
      </form>
    </Modal>
  )
}
