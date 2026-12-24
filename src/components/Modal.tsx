import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export default function Modal({ title, busy, onClose, children }: {
  title: string
  busy?: boolean
  onClose(): void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog ref={ref} className="modal" aria-label={title} onCancel={(e) => {
      if (e.target !== e.currentTarget) return // 파일 선택 창 취소는 무시
      e.preventDefault()
      if (!busy) onClose()
    }}>
      <header>
        <h2>{title}</h2>
        <button type="button" className="icon" onClick={onClose} disabled={busy} aria-label="닫기"><X /></button>
      </header>
      {children}
    </dialog>
  )
}
