'use client'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { writeNote } from '@/app/kabinet/actions'
import { clock } from '@/lib/blocks'
import { videoBus } from '@/lib/video-bus'
import { Icon } from './icons'

// Konspektdagi [12:30] belgisi videoning shu joyiga olib boradi
const STAMP = /\[(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)\]([^\n]*)/g
const stamps = (text: string) => [...text.matchAll(STAMP)].map(m => ({ at: Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]), text: m[4].trim().slice(0, 60) })).slice(0, 40)

/** O'zi saqlanadigan konspekt. Saqlanmagan matn shu brauzerda ham turadi, internet uzilsa yo'qolmaydi. */
export function NotePad({ lessonId, initial, video = false }: { lessonId: number; initial: string; video?: boolean }) {
  const [text, setText] = useState(initial)
  const [state, setState] = useState<'saved' | 'typing' | 'error'>('saved')
  const [error, setError] = useState('')
  const saved = useRef(initial), now = useRef(initial), busy = useRef(false)
  const key = `konspekt-${lessonId}`
  now.current = text
  const area = useRef<HTMLTextAreaElement>(null)
  const player = useSyncExternalStore(videoBus.subscribe, videoBus.get, () => null)
  const write = (v: string) => { setText(v); setState('typing'); try { localStorage.setItem(key, v) } catch {} }
  const stamp = () => {
    const el = area.current!, at = el.selectionStart, before = text.slice(0, at), piece = `${before && !before.endsWith('\n') ? '\n' : ''}[${clock(player!.time())}] `
    write(before + piece + text.slice(at))
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(at + piece.length, at + piece.length) })
  }
  const marks = video ? stamps(text) : []
  const save = async () => {
    if (busy.current || now.current === saved.current) return
    busy.current = true
    const sent = now.current
    const r = await writeNote(lessonId, sent).catch(() => ({ error: 'Internet uzildi. Matn shu qurilmada turibdi, ulanganda saqlanadi.' }))
    busy.current = false
    if (r.error) { setError(r.error); setState('error'); return }
    saved.current = sent
    if (now.current === sent) { try { localStorage.removeItem(key) } catch {} setState('saved') } else save()
  }
  const latest = useRef(save); latest.current = save
  useEffect(() => {
    try { const kept = localStorage.getItem(key); if (kept !== null && kept !== saved.current) { setText(kept); setState('typing') } } catch {}
    const back = () => latest.current()
    window.addEventListener('online', back)
    return () => { window.removeEventListener('online', back); latest.current() }
  }, [key])
  useEffect(() => {
    if (text === saved.current) return
    const t = setTimeout(() => latest.current(), 900)
    return () => clearTimeout(t)
  }, [text])
  return <section className="notepad">
    <div className="row between"><h2>Qaydlarim</h2><span className="small" role="status">{state === 'saved' ? (text ? 'Saqlangan' : '') : state === 'typing' ? 'Saqlanmoqda' : error}</span></div>
    {video && player && <div><button type="button" className="link small row" style={{ gap: 6 }} onClick={stamp}><Icon name="clock" size={16} />Videodagi hozirgi vaqtni qoʻyish</button></div>}
    <textarea ref={area} value={text} maxLength={20000} aria-label="Dars qaydlari" placeholder="Oʻzingiz uchun yozib boring. Faqat siz koʻrasiz." onBlur={() => save()}
      onChange={e => write(e.target.value)} />
    {player && marks.length > 0 && <ul className="stamps">{marks.map((m, i) => <li key={i}><button type="button" onClick={() => player.seek(m.at)}><Icon name="play" size={14} /><span className="num">{clock(m.at)}</span>{m.text}</button></li>)}</ul>}
  </section>
}
