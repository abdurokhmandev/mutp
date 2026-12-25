'use client'
import { useEffect, useRef, useState } from 'react'
import type { WorkVersion } from '@/lib/schema'
import { maxPoints, type Mark } from '@/lib/task'
import { ago, day, time } from '@/lib/format'
import { FileList } from './files'
import { Icon } from './icons'

export type Version = WorkVersion & { reviewer: string | null }
export const TONE = { xato: 'Tuzatish kerak', yaxshi: 'Yaxshi chiqqan' } as const

/** Matn va undagi belgilar. Belgi raqami CSS'da turadi: matn ichiga qo'shilsa, tanlangan joy surilib ketadi. */
export function MarkedText({ text, marks, onSelect, on, setOn }: { text: string; marks: Mark[]; onSelect?: (s: { from: number; to: number } | null) => void; on: number | null; setOn: (i: number | null) => void }) {
  const box = useRef<HTMLParagraphElement>(null), tell = useRef(onSelect)
  tell.current = onSelect
  useEffect(() => {
    if (!tell.current) return
    const look = () => {
      const s = getSelection(), el = box.current
      // Izoh maydoniga bosilganda tanlov yo'qoladi, shuning uchun bo'sh tanlovga e'tibor berilmaydi
      if (!s?.rangeCount || s.isCollapsed || !el) return
      const r = s.getRangeAt(0)
      if (!el.contains(r.startContainer) || !el.contains(r.endContainer)) return
      const before = document.createRange(); before.selectNodeContents(el); before.setEnd(r.startContainer, r.startOffset)
      const from = before.toString().length, raw = r.toString(), lead = raw.length - raw.trimStart().length, len = raw.trim().length
      if (len) tell.current?.({ from: from + lead, to: from + lead + len })
    }
    document.addEventListener('selectionchange', look)
    return () => document.removeEventListener('selectionchange', look)
  }, [])
  const parts: React.ReactNode[] = []
  let at = 0
  marks.forEach((m, i) => {
    if (m.from > at) parts.push(text.slice(at, m.from))
    parts.push(<mark key={i} className={`${m.tone}${on === i ? ' on' : ''}`} data-n={i + 1} tabIndex={0} role="button" aria-label={`${text.slice(m.from, m.to)}: ${m.text || TONE[m.tone]}`} onClick={() => setOn(on === i ? null : i)} onKeyDown={e => { if (e.key === 'Enter') setOn(on === i ? null : i) }}>{text.slice(m.from, m.to)}</mark>)
    at = m.to
  })
  parts.push(text.slice(at))
  return <p ref={box} className="written">{parts}</p>
}

export function MarkNotes({ text, marks, on, setOn, onRemove }: { text: string; marks: Mark[]; on: number | null; setOn: (i: number | null) => void; onRemove?: (i: number) => void }) {
  if (!marks.length) return null
  return <ol className="mnotes">{marks.map((m, i) => <li key={`${m.from}-${m.to}`} className={`${m.tone}${on === i ? ' on' : ''}`} onMouseEnter={() => setOn(i)} onMouseLeave={() => setOn(null)}>
    <span><q>{text.slice(m.from, m.to).slice(0, 60)}{m.to - m.from > 60 && '…'}</q> {m.text || TONE[m.tone]}</span>
    {onRemove && <button type="button" className="icon" aria-label="Belgini olib tashlash" onClick={() => onRemove(i)}><Icon name="cross" size={16} /></button>}</li>)}</ol>
}

/** Yuborilgan nusxaning o'zi: matn, havola, fayllar. */
export function Sent({ v }: { v: Version }) {
  const [on, setOn] = useState<number | null>(null)
  return <div className="stack">
    {v.text && <><MarkedText text={v.text} marks={v.marks} on={on} setOn={setOn} /><MarkNotes text={v.text} marks={v.marks} on={on} setOn={setOn} /></>}
    {v.link && <SentLink url={v.link} />}
    <FileList files={v.files} />
  </div>
}
export const SentLink = ({ url }: { url: string }) => <a className="filelink" href={url} target="_blank" rel="noopener noreferrer nofollow"><span className="row" style={{ minWidth: 0 }}><Icon name="link" /><span className="cut">{url}</span></span><span className="mute">Ochish</span></a>

export const sumOf = (points: Record<string, number>) => Object.values(points).reduce((a, b) => a + b, 0)
/** Ustozning javobi: ball, mezonlar, izoh, ovoz. */
export function Feedback({ v }: { v: Version }) {
  if (!v.decision) return null
  const given = Object.keys(v.points).length > 0
  return <div className={`feedback ${v.decision}`}>
    <div className="row between"><strong>{v.decision === 'accepted' ? 'Qabul qilindi' : 'Tuzatishga qaytarildi'}</strong>{given && <span className="pts num"><b>{sumOf(v.points)}</b> / {maxPoints(v.criteria)}</span>}</div>
    {given && <ul className="crits">{v.criteria.filter(c => v.points[c.id] !== undefined).map(c => <li key={c.id}><span>{c.text}</span><span className="lane" aria-hidden><i style={{ width: `${(v.points[c.id] / c.points) * 100}%` }} /></span><span className="num">{v.points[c.id]}/{c.points}</span></li>)}</ul>}
    {v.comment && <p style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{v.comment}</p>}
    <FileList files={v.replyFiles} />
    <p className="mute small">{v.reviewer ?? 'Ustoz'}{v.reviewedAt && `, ${day(v.reviewedAt)}, ${time(v.reviewedAt)}`}</p>
  </div>
}
export const When = ({ at }: { at: Date }) => <time dateTime={new Date(at).toISOString()} suppressHydrationWarning>{ago(new Date(at))}</time>
