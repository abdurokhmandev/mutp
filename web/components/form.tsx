'use client'
import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from 'react'
import type { FormState } from '@/lib/auth'
import { checkType, tooBig, type Access } from '@/lib/file-rules'
import { confirmBox, toast, useClose } from './overlay'

type Action = (state: FormState, data: FormData) => Promise<FormState>

/** Xatoda yozilgan ma'lumot o'chib ketmaydi, natija formaning o'zida ko'rinadi. */
export function Form({ action, children, submit, className = 'stack', button = 'btn', confirm: ask, onDone, showOk }: {
  action: Action; children?: ReactNode; submit?: ReactNode; className?: string; button?: string; confirm?: string; onDone?: () => void; showOk?: boolean
}) {
  const close = useClose()
  const el = useRef<HTMLFormElement>(null)
  const [state, dispatch, pending] = useActionState<FormState, FormData>(async (prev, data) => {
    const next = await action(prev, data)
    // Amaldan keyin forma sahifadan yo'qolishi mumkin, shuning uchun xabar shu yerda chiqadi
    if (next?.ok && !showOk) { toast(next.ok); close?.() }
    if (next?.error && !el.current) toast(next.error, true)
    return next
  }, null)
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => { if (state?.ok) done.current?.() }, [state])
  return (
    // Skript yuklanmay turib yuborilsa ham parol va matn manzil satriga tushmaydi
    <form ref={el} className={className} method="post" onSubmit={async e => {
      e.preventDefault()
      const by = (e.nativeEvent as SubmitEvent).submitter, data = new FormData(e.currentTarget, by)
      if (ask && !await confirmBox(ask, by?.textContent?.trim() || undefined)) return
      startTransition(() => dispatch(data))
    }}>
      {children}
      {state?.error && <p className="note bad" role="alert">{state.error}</p>}
      {showOk && state?.ok && !pending && <p className="note ok" role="status">{state.ok}</p>}
      {submit && <button className={button} disabled={pending}>{submit}</button>}
    </form>
  )
}

export type Uploaded = { id: string; url: string; name: string; mime: string; size: number }
export async function uploadFile(file: File, query: { access: Access; course?: string; lesson?: string; chat?: string }, onProgress?: (p: number) => void) {
  // Server ham tekshiradi. Bu yerda esa katta faylni behuda yubormaslik va sababini darhol aytish uchun
  const { max } = checkType(file.name, query.access)
  if (file.size > max) throw tooBig(max)
  const to = (extra?: { id: string }) => `/api/upload?${new URLSearchParams({ ...query, name: file.name, ...extra })}`
  if (process.env.NEXT_PUBLIC_CLOUD_FILES) {
    const ask = async (url: string) => {
      const res = await fetch(url, { method: 'POST' }).catch(() => { throw new Error('Internet uzildi. Qayta urining.') })
      const body = await res.json().catch(() => null)
      if (!res.ok || !body) throw new Error(body?.error ?? 'Fayl yuklanmadi. Qayta urining.')
      return body
    }
    const { id, token, mime } = await ask(to())
    const { put } = await import('@vercel/blob/client')
    await put(`f/${id}`, file, { access: 'private', token, contentType: mime, multipart: file.size > 20 * 1024 * 1024, onUploadProgress: e => onProgress?.(e.loaded / e.total) })
      .catch(() => { throw new Error('Fayl yuklanmadi. Internetni tekshirib, qayta urining.') })
    return await ask(to({ id })) as Uploaded
  }
  return new Promise<Uploaded>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', to())
    xhr.responseType = 'json'
    xhr.upload.onprogress = e => onProgress?.(e.loaded / e.total)
    xhr.onload = () => (xhr.status === 200 ? resolve(xhr.response) : reject(new Error(xhr.response?.error ?? 'Fayl yuklanmadi. Qayta urining.')))
    xhr.onerror = () => reject(new Error('Internet uzildi. Qayta urining.'))
    xhr.send(file)
  })
}

export function FileDrop({ name, access, course, lesson, accept, label, hint, initial, preview = true, onUploaded }: {
  name?: string; access: Access; course?: number; lesson?: number; accept: string; label: string; hint: string
  initial?: string | null; preview?: boolean; onUploaded?: (f: { id: string; url: string; name: string }) => void
}) {
  const [file, setFile] = useState<{ id: string; name: string } | null>(initial ? { id: initial, name: '' } : null)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [over, setOver] = useState(false)

  async function take(f?: File) {
    if (!f) return
    setError(''); setProgress(0)
    try {
      const done = await uploadFile(f, { access, ...(course ? { course: String(course) } : {}), ...(lesson ? { lesson: String(lesson) } : {}) }, setProgress)
      setFile(done); onUploaded?.(done)
    } catch (e) { setError((e as Error).message) }
    setProgress(null)
  }
  const isImage = file && (!file.name || /\.(jpe?g|png|webp|gif)$/i.test(file.name))
  return (
    <div className="stack tight">
      <label className={`drop${over ? ' over' : ''}`}
        onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={e => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]) }}>
        <input type="file" className="sr" accept={accept} onChange={e => { take(e.target.files?.[0]); e.target.value = '' }} />
        {file && preview && isImage && <img src={`/f/${file.id}`} alt="Yuklangan rasm" />}
        <strong>{progress !== null ? `Yuklanmoqda: ${Math.round(progress * 100)}%` : file ? (file.name || 'Yuklangan') : label}</strong>
        <span className="small mute">{file ? 'Almashtirish uchun bosing' : hint}</span>
        {progress !== null && <span className="meter"><i style={{ width: `${progress * 100}%` }} /></span>}
      </label>
      {name && <input type="hidden" name={name} value={file?.id ?? ''} />}
      {error && <p className="note bad" role="alert">{error}</p>}
    </div>
  )
}

export function Copy({ text, children, className = 'btn line sm' }: { text: string; children: ReactNode; className?: string }) {
  const [done, setDone] = useState(false)
  return <button type="button" className={className} onClick={async () => {
    await navigator.clipboard.writeText(text)
    setDone(true); setTimeout(() => setDone(false), 1800)
  }}>{done ? 'Nusxa olindi' : children}</button>
}

export function PrintButton() {
  return <button className="btn noprint" onClick={() => window.print()}>Chop etish yoki PDF saqlash</button>
}
