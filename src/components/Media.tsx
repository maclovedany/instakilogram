import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, FileText } from 'lucide-react'
import { api } from '../api'
import { extOf } from '../config'
import { errorText, fileSize } from '../lib/format'
import type { Attachment } from '../types'

export function Gallery({ items }: { items: Attachment[] }) {
  const track = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const move = (step: number) => {
    const el = track.current!
    el.scrollTo({ left: (index + step) * el.clientWidth, behavior: 'smooth' })
  }
  return (
    <div className="gallery">
      <div className="track" ref={track} onScroll={(e) => {
        const el = e.currentTarget
        setIndex(Math.round(el.scrollLeft / el.clientWidth))
      }}>
        {items.map((m) =>
          !m.url ? <p key={m.id} className="slide missing">불러올 수 없는 파일입니다.</p>
          : m.kind === 'video' ? <video key={m.id} className="slide" src={m.url} controls playsInline preload="metadata" />
          : <a key={m.id} className="slide" href={m.url} target="_blank" rel="noreferrer"><img src={m.url} alt={m.name} loading="lazy" /></a>,
        )}
      </div>
      {items.length > 1 && (
        <>
          {index > 0 && <button className="arrow prev" onClick={() => move(-1)} aria-label="이전 사진"><ChevronLeft /></button>}
          {index < items.length - 1 && <button className="arrow next" onClick={() => move(1)} aria-label="다음 사진"><ChevronRight /></button>}
          <span className="counter">{index + 1}/{items.length}</span>
        </>
      )}
    </div>
  )
}

export function Files({ items }: { items: Attachment[] }) {
  const [error, setError] = useState('')
  return (
    <div className="files">
      {items.map((f) => (
        <button key={f.id} onClick={() => {
          setError('')
          api.download(f).catch((e) => setError(errorText(e)))
        }}>
          <FileText />
          <span className="grow ellipsis">{f.name}</span>
          <small>{extOf(f.name).toUpperCase()} {fileSize(f.size)}</small>
          <Download aria-label="내려받기" />
        </button>
      ))}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  )
}
