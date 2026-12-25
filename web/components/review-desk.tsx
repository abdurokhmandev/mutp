'use client'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { forgetReply, gradeWork } from '@/app/ustoz/actions'
import { day, time } from '@/lib/format'
import { maxPoints, wordsIn, type Attach, type Criterion, type Mark } from '@/lib/task'
import { Attacher, FileList } from './files'
import { Icon } from './icons'
import { toast } from './overlay'
import { useUnsaved } from './teacher'
import { Feedback, MarkedText, MarkNotes, Sent, SentLink, sumOf, TONE, type Version } from './work-view'

/** Bitta ishni tekshirish: chapda o'quvchi yuborgani, o'ngda baho. */
export function ReviewDesk({ workId, lessonId, versions, criteria: now, status, next, replies }: { workId: number; lessonId: number; versions: Version[]; criteria: Criterion[]; status: string; next: number | null; replies: string[] }) {
  const last = versions[0], router = useRouter()
  const [shown, setShown] = useState(last.id)
  const [edit, setEdit] = useState(status === 'sent')
  const [points, setPoints] = useState<Record<string, number | ''>>(last.points)
  const [marks, setMarks] = useState<Mark[]>(last.marks)
  const [comment, setComment] = useState(last.comment)
  const [files, setFiles] = useState<Attach[]>(last.replyFiles)
  const [remember, setRemember] = useState(false)
  const [pick, setPick] = useState<{ from: number; to: number } | null>(null)
  const [on, setOn] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [dirty, setDirty] = useState(false)
  const [busy, start] = useTransition()
  useUnsaved(dirty && !busy)
  const criteria = last.decision ? last.criteria : now, v = versions.find(x => x.id === shown) ?? last, current = v.id === last.id && edit
  const touch = <T,>(f: (x: T) => void) => (x: T) => { f(x); setDirty(true); setError('') }
  const send = (accept: boolean) => start(async () => {
    setError('')
    const r = await gradeWork(workId, last.id, next, { points, marks, comment, files: files.map(f => f.id), accept, remember }).catch(() => ({ error: 'Baho yuborilmadi. Internetni tekshirib, qayta urining.' }))
    if (r && 'error' in r && r.error) { setError(r.error); return }
    setDirty(false); toast(accept ? 'Ish qabul qilindi' : 'Ish tuzatishga qaytarildi')
    if (!next) { setEdit(false); router.refresh() }
  })
  const full = criteria.every(c => points[c.id] !== undefined && points[c.id] !== '')

  return <div className="rdesk">
    <section className="card stack">
      <div className="row between">
        {versions.length > 1 ? <div className="seg" role="group" aria-label="Yuborilgan nusxalar">{[...versions].reverse().map(x => <button key={x.id} type="button" aria-pressed={x.id === v.id} onClick={() => setShown(x.id)}>{x.n}-nusxa</button>)}</div> : <h2>Yuborilgan ish</h2>}
        <span className="mute small">{day(v.createdAt)}, {time(v.createdAt)}{v.text && `. ${wordsIn(v.text)} soʻz`}</span></div>
      {current ? <>
        {v.text && <><MarkedText text={v.text} marks={marks} on={on} setOn={setOn} onSelect={setPick} />
          {pick ? <NewMark key={`${pick.from}-${pick.to}`} quote={v.text.slice(pick.from, pick.to)} clash={marks.some(m => m.from < pick.to && m.to > pick.from)} onClose={() => setPick(null)}
            onAdd={m => { touch(setMarks)([...marks, { ...pick, ...m }].sort((a, b) => a.from - b.from)); setPick(null); getSelection()?.removeAllRanges() }} />
            : <p className="mute small row" style={{ gap: 7 }}><Icon name="pen" size={16} />Matndan kerakli joyni belgilang, izoh shu yerga yoziladi.</p>}
          <MarkNotes text={v.text} marks={marks} on={on} setOn={setOn} onRemove={i => touch(setMarks)(marks.filter((_, k) => k !== i))} /></>}
        {v.link && <SentLink url={v.link} />}
        <FileList files={v.files} />
      </> : <><Sent v={v} /><Feedback v={v} /></>}
    </section>
    <aside className="card stack">
      {!edit ? <><h2>{status === 'accepted' ? 'Qabul qilingan' : 'Oʻquvchi tuzatmoqda'}</h2><p className="mute">{status === 'accepted' ? 'Baho va izohni istalgan payt oʻzgartirasiz, oʻquvchiga xabar boradi.' : 'Tuzatilgan nusxa kelganda yana navbatga tushadi.'}</p>
        <div><button type="button" className="btn line sm" onClick={() => { setEdit(true); setShown(last.id) }}>Bahoni oʻzgartirish</button></div></> : <>
        <div className="row between"><h2>Baho</h2><span className="pts num"><b>{sumOf(Object.fromEntries(Object.entries(points).map(([k, x]) => [k, Number(x) || 0])))}</b> / {maxPoints(criteria)}</span></div>
        {criteria.map(c => <fieldset key={c.id} className="crit"><legend>{c.text}</legend>
          {c.points <= 10 ? <div className="dots" role="radiogroup" aria-label={c.text}>{Array.from({ length: c.points + 1 }, (_, n) => <button key={n} type="button" role="radio" aria-checked={points[c.id] === n} onClick={() => touch(setPoints)({ ...points, [c.id]: n })}>{n}</button>)}</div>
            : <label className="row"><input className="in num" style={{ width: 96 }} type="number" min={0} max={c.points} value={points[c.id] ?? ''} onChange={e => touch(setPoints)({ ...points, [c.id]: Number.isNaN(e.target.valueAsNumber) ? '' : e.target.valueAsNumber })} aria-label={c.text} /><span className="mute small">/ {c.points}</span></label>}
        </fieldset>)}
        <label className="field"><span>Izoh</span><textarea className="in" rows={4} maxLength={4000} value={comment} onChange={e => touch(setComment)(e.target.value)} placeholder="Nima yaxshi chiqqan, nimani tuzatish kerak" /></label>
        {replies.length > 0 && <details className="ready"><summary className="link small">Tayyor javoblar ({replies.length})</summary><ul>{replies.map(r => <li key={r}><button type="button" onClick={() => touch(setComment)(comment ? `${comment}\n${r}` : r)}>{r}</button>
          <button type="button" className="icon" aria-label="Tayyor javobni oʻchirish" onClick={() => start(async () => { await forgetReply(r); router.refresh() })}><Icon name="cross" size={16} /></button></li>)}</ul></details>}
        {comment.trim().length > 3 && !replies.includes(comment.trim()) && <label className="check small"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /><span>Tayyor javoblarga qoʻshish</span></label>}
        <Attacher lessonId={lessonId} files={files} onChange={f => { setFiles(f); setDirty(true) }} />
        {error && <p className="note bad" role="alert">{error}</p>}
        <div className="stack" style={{ gap: 10 }}>
          <button type="button" className="btn" disabled={busy || !full} onClick={() => send(true)}>{busy ? 'Yuborilmoqda' : 'Qabul qilish'}</button>
          {status !== 'accepted' && <button type="button" className="btn line" disabled={busy} onClick={() => send(false)}>Tuzatishga qaytarish</button>}
          <p className="mute small">{!full ? 'Qabul qilish uchun hamma mezonga ball qoʻying.' : next ? 'Yuborilgach, keyingi ish ochiladi.' : 'Oʻquvchiga darhol xabar boradi.'}</p></div></>}
    </aside>
  </div>
}

function NewMark({ quote, clash, onAdd, onClose }: { quote: string; clash: boolean; onAdd: (m: { tone: Mark['tone']; text: string }) => void; onClose: () => void }) {
  const [tone, setTone] = useState<Mark['tone']>('xato')
  const [text, setText] = useState('')
  if (clash) return <div className="newmark"><p className="small">Bu joyda belgi bor. Avval uni olib tashlang yoki boshqa joyni belgilang.</p><div><button type="button" className="link small" onClick={onClose}>Yopish</button></div></div>
  return <form className="newmark" method="post" onSubmit={e => { e.preventDefault(); onAdd({ tone, text: text.trim() }) }}>
    <q>{quote.slice(0, 90)}{quote.length > 90 && '…'}</q>
    <div className="seg" role="group" aria-label="Belgi turi">{(Object.keys(TONE) as Mark['tone'][]).map(t => <button key={t} type="button" aria-pressed={tone === t} onClick={() => setTone(t)}>{TONE[t]}</button>)}</div>
    <input className="in" value={text} maxLength={500} onChange={e => setText(e.target.value)} aria-label="Belgi izohi" placeholder={tone === 'xato' ? 'Masalan: goes boʻlishi kerak' : 'Nega yaxshi? Shart emas'} />
    <div className="row"><button className="btn sm">Belgilash</button><button type="button" className="link small" onClick={onClose}>Bekor qilish</button></div></form>
}
