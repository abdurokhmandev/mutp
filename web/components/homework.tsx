'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'
import { draftWork, recallWork, submitWork } from '@/app/actions'
import { day, time } from '@/lib/format'
import type { Work } from '@/lib/schema'
import { maxPoints, wordsIn, type Attach, type Task, type WorkInput } from '@/lib/task'
import { cheer } from './cheer'
import { Attacher } from './files'
import { Icon } from './icons'
import { toast } from './overlay'
import { Feedback, Sent, type Version } from './work-view'

type Draft = { text: string; link: string; files: Attach[] }
const pack = (d: Draft): WorkInput => ({ text: d.text, link: d.link, files: d.files.map(f => f.id) })
const same = (a: Draft, b: Draft) => JSON.stringify(pack(a)) === JSON.stringify(pack(b))

/** O'quvchining ishi: qoralama, yuborish, qaytarib olish va oldingi nusxalar tarixi. */
export function Homework({ lessonId, task, work, versions, closed, palette, seed }: { lessonId: number; task: Pick<Task, 'ways' | 'criteria'>; work: Work | null; versions: Version[]; closed: boolean; palette: string; seed: string }) {
  const status = work?.status ?? 'draft', last = versions[0], router = useRouter()
  const [busy, start] = useTransition()
  const recall = () => start(async () => {
    const r = await recallWork(lessonId).catch(() => ({ error: 'Internet uzildi. Qayta urining.' }))
    if (r.error) toast(r.error, true)
    router.refresh()
  })
  const old = versions.slice(status === 'draft' ? 0 : 1)
  return <div className="stack loose">
    {status === 'sent' && last && <div className="sentbox stack"><div className="row between"><div><strong>Ishingiz ustozda</strong><p className="mute small">{day(last.createdAt)}, {time(last.createdAt)} da yuborilgan. Tekshirilganda xabar keladi.</p></div>
      <button type="button" className="btn line sm" disabled={busy} onClick={recall}>Qaytarib olish</button></div><Sent v={last} /></div>}
    {(status === 'accepted' || status === 'returned') && last && <div className="stack"><Feedback v={last} />
      <details className="history" open={last.marks.length > 0}><summary>Yuborgan ishingiz{last.marks.length > 0 && ` va ${last.marks.length} ta belgi`}<Icon name="down" size={18} /></summary><Sent v={last} /></details></div>}
    {(status === 'draft' || status === 'returned') && (closed ? <p className="note bad">Topshirish muddati tugagan. Muddatni uzaytirishni ustozdan soʻrang.</p>
      : <Editor key={`${status}${last?.id ?? 0}`} lessonId={lessonId} task={task} initial={{ text: work?.text ?? '', link: work?.link ?? '', files: work?.files ?? [] }} again={status === 'returned'} onSent={cert => { cheer(palette, seed); if (cert) toast('Kurs tugadi! Sertifikatingiz tayyor.') }} />)}
    {old.length > 0 && <details className="history"><summary>Oldingi nusxalar ({old.length})<Icon name="down" size={18} /></summary><div className="stack loose">{old.map(v => <div key={v.id} className="stack"><p className="mute small">{v.n}-nusxa, {day(v.createdAt)}, {time(v.createdAt)}</p><Sent v={v} /><Feedback v={v} /></div>)}</div></details>}
  </div>
}

function Editor({ lessonId, task, initial, again, onSent }: { lessonId: number; task: Pick<Task, 'ways' | 'criteria'>; initial: Draft; again: boolean; onSent: (certificate?: string | null) => void }) {
  const [d, setD] = useState(initial)
  const [state, setState] = useState<'saved' | 'typing' | 'error'>('saved')
  const [error, setError] = useState('')
  const [busy, start] = useTransition()
  const router = useRouter(), key = `vazifa-${lessonId}`
  const saved = useRef(initial), now = useRef(d), going = useRef<Promise<void> | null>(null), sending = useRef(false)
  now.current = d
  const change = (f: (x: Draft) => Draft) => { setD(f); setState('typing'); setError('') }
  const save = () => {
    if (going.current) return going.current
    if (sending.current || same(now.current, saved.current)) return Promise.resolve()
    const sent = now.current
    going.current = (async () => {
      const r = await draftWork(lessonId, pack(sent)).catch(() => ({ error: 'Internet uzildi. Yozganingiz shu qurilmada turibdi.' }))
      going.current = null
      if (r.error) { setState('error'); setError(r.error); return }
      saved.current = sent
      if (same(now.current, sent)) { setState('saved'); try { localStorage.removeItem(key) } catch {} } else await save()
    })()
    return going.current
  }
  const latest = useRef(save); latest.current = save
  useEffect(() => {
    try { const raw = localStorage.getItem(key); if (raw) { const k = JSON.parse(raw) as Draft; if (typeof k.text === 'string' && Array.isArray(k.files) && !same(k, saved.current)) { setD(k); setState('typing') } } } catch {}
    const back = () => { latest.current() }
    window.addEventListener('online', back)
    return () => { window.removeEventListener('online', back); latest.current() }
  }, [key])
  useEffect(() => {
    if (same(d, saved.current)) return
    try { localStorage.setItem(key, JSON.stringify(d)) } catch {}
    const t = setTimeout(() => latest.current(), 1200)
    return () => clearTimeout(t)
  }, [d, key])
  const empty = !d.text.trim() && !d.link.trim() && !d.files.length
  return <div className="hw-edit stack">
    <div className="row between"><h3>{again ? 'Tuzatilgan nusxa' : 'Javobingiz'}</h3><span className={`small ${state === 'error' ? 'verdict bad' : 'mute'}`} role="status">{state === 'typing' ? 'Saqlanmoqda' : state === 'error' ? '' : empty ? '' : 'Qoralama saqlangan'}</span></div>
    {task.ways.includes('text') && <div className="stack tight"><textarea className="in" rows={8} maxLength={20000} value={d.text} onChange={e => { const text = e.target.value; change(x => ({ ...x, text })) }} onBlur={() => save()} aria-label="Ish matni" placeholder="Shu yerga yozing. Qoralama oʻzi saqlanadi." /><span className="mute small num" style={{ justifySelf: 'end' }}>{wordsIn(d.text)} soʻz</span></div>}
    {task.ways.includes('link') && <label className="field"><span>Havola</span><input className="in" type="url" inputMode="url" value={d.link} maxLength={500} onChange={e => { const link = e.target.value; change(x => ({ ...x, link })) }} onBlur={() => save()} placeholder="https://docs.google.com/…" /></label>}
    {(task.ways.includes('files') || task.ways.includes('voice')) && <Attacher lessonId={lessonId} files={d.files} allowFiles={task.ways.includes('files')} allowVoice={task.ways.includes('voice')} onChange={f => change(x => ({ ...x, files: f(x.files) }))} />}
    {error && <p className="note bad" role="alert">{error}</p>}
    <div className="row"><button type="button" className="btn" disabled={busy || empty} onClick={() => start(async () => {
      await going.current // qoralama yuborilgan ishning ustiga yozilib qolmasin
      sending.current = true
      const r = await submitWork(lessonId, pack(now.current)).catch(() => ({ error: 'Ish yuborilmadi. Internetni tekshirib, qayta urining.' }))
      sending.current = false
      if ('error' in r && r.error) { setError(r.error); return }
      saved.current = now.current
      try { localStorage.removeItem(key) } catch {}
      onSent('certificate' in r ? r.certificate : null)
      router.refresh()
    })}>{busy ? 'Yuborilmoqda' : again ? 'Qayta yuborish' : 'Ustozga yuborish'}</button><span className="mute small">Eng koʻpi {maxPoints(task.criteria)} ball</span></div>
  </div>
}
