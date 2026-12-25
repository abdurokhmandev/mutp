'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { addPlan, saveGift } from '@/app/ustoz/actions'
import type { LessonGift, Part, PlanDraft, Size } from '@/lib/core/ai'
import { newId } from '@/lib/quiz'
import { Icon } from './icons'
import { Section } from './teacher'

const PARTS: [Part, string, string][] = [['blocks', 'Konspekt', 'Matn, misol, jadval, kartochka'], ['questions', 'Test', 'Tushuntirishi bilan savollar'], ['task', 'Uy vazifasi', 'Shart, mezon va namuna yechim']]
const SIZES: [Size, string][] = [['qisqa', 'Qisqa'], ['orta', 'Oʻrtacha'], ['batafsil', 'Batafsil']]

type Line = { names?: string[]; done?: unknown; error?: string }
/** Serverdan qatorma-qator keladigan javobni o'qiydi. */
async function call<T>(what: 'dastur' | 'dars', body: object, signal: AbortSignal, seen: (names: string[]) => void): Promise<T> {
  const r = await fetch(`/api/ai/${what}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal })
  if (!r.ok || !r.body) throw new Error((await r.json().catch(() => null))?.error ?? 'AI javob bermadi. Qayta urining.')
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader()
  let rest = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    const rows = (rest + value).split('\n')
    rest = rows.pop()!
    for (const row of rows) {
      if (!row) continue
      const m = JSON.parse(row) as Line
      if (m.error) throw new Error(m.error)
      if (m.names) seen(m.names)
      if (m.done) return m.done as T
    }
  }
  throw new Error('Aloqa uzildi. Qayta urining.')
}
function useAi() {
  const [busy, setBusy] = useState(false)
  const [names, setNames] = useState<string[]>([])
  const [error, setError] = useState('')
  const stop = useRef<AbortController>(null)
  useEffect(() => () => stop.current?.abort(), [])
  async function run<T>(what: 'dastur' | 'dars', body: object): Promise<T | null> {
    const c = stop.current = new AbortController()
    setBusy(true); setError(''); setNames([])
    try { return await call<T>(what, body, c.signal, setNames) } catch (e) { if (!c.signal.aborted) setError(e instanceof TypeError ? 'Internet bilan aloqa yoʻq. Qayta urining.' : (e as Error).message); return null } finally { setBusy(false) }
  }
  return { busy, names, error, run, cancel: () => stop.current?.abort() }
}

/** AI nima yozayotgani ko'rinib turadi: kutish bo'sh aylanadigan belgi emas. */
function Writing({ names, onStop, what }: { names: string[]; onStop: () => void; what: string }) {
  const [sec, setSec] = useState(0)
  useEffect(() => { const t = setInterval(() => setSec(s => s + 1), 1000); return () => clearInterval(t) }, [])
  return <div className="writing" role="status">
    <div className="row between"><strong>{names.length ? 'Yozyapti' : `${what} oʻylayapti`}<i className="dots" aria-hidden /></strong><span className="num mute small" aria-hidden>{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}</span></div>
    <ul aria-hidden>{names.slice(-7).map((n, i) => <li key={`${names.length - 7 + i}${n}`}>{n}</li>)}</ul>
    <button type="button" className="link small" onClick={onStop}>Toʻxtatish</button>
  </div>
}
function Wishes({ wish, source, set, hint }: { wish: string; source: string; set: (p: { wish?: string; source?: string }) => void; hint: string }) {
  return <>
    <label className="field"><span>Istagingiz</span><textarea className="in" style={{ minHeight: 64 }} rows={2} maxLength={1500} value={wish} onChange={e => set({ wish: e.target.value })} placeholder={hint} /></label>
    <details className="mat"><summary className="link small">{source ? `Materialim (${source.length.toLocaleString('ru-RU')} belgi)` : 'Oʻz materialimni berish'}</summary>
      <textarea className="in" rows={7} maxLength={60000} value={source} onChange={e => set({ source: e.target.value })} aria-label="Material" placeholder="Kitobdan parcha, eski konspekt yoki video matnini shu yerga joylang. AI shunga tayanib yozadi." /></details>
  </>
}

/* 1. Kurs dasturi */
type DraftLesson = { key: string; title: string; goal: string; minutes: number }
type DraftModule = { key: string; title: string; lessons: DraftLesson[] }
export function AiPlan({ course, topic: first }: { course: { id: number; title: string }; topic: string }) {
  const ai = useAi(), router = useRouter()
  const [f, setF] = useState({ topic: first, level: '', lessons: 12, wish: '', source: '' })
  const [plan, setPlan] = useState<DraftModule[] | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (p: Partial<typeof f>) => setF(x => ({ ...x, ...p }))
  const total = plan?.reduce((n, m) => n + m.lessons.length, 0) ?? 0
  const editM = (k: string, p: Partial<DraftModule>) => setPlan(x => x!.map(m => (m.key === k ? { ...m, ...p } : m)))
  const editL = (m: DraftModule, k: string, p: Partial<DraftLesson>) => editM(m.key, { lessons: m.lessons.map(l => (l.key === k ? { ...l, ...p } : l)) })
  async function write() {
    const got = await ai.run<PlanDraft>('dastur', { id: course.id, ...f })
    if (got) setPlan(got.modules.map(m => ({ key: newId(), title: m.title, lessons: m.lessons.map(l => ({ key: newId(), ...l })) })))
  }
  async function add() {
    setSaving(true); setError('')
    const r = await addPlan(course.id, { modules: plan }).catch(() => ({ error: 'Qoʻshilmadi. Internetni tekshiring.' }))
    if (r.error) { setError(r.error); setSaving(false) } else router.push(`/ustoz/ai?kurs=${course.id}&qism=darslar`)
  }
  if (ai.busy) return <Writing names={ai.names} onStop={ai.cancel} what="AI dasturni" />
  if (plan) return <div className="stack">
    <div className="row between"><p><strong>{plan.length} ta modul, {total} ta dars.</strong> <span className="mute">Nomlarni toʻgʻrilang, keraksizini olib tashlang.</span></p>
      <button type="button" className="link small" onClick={() => setPlan(null)}>Qaytadan soʻrash</button></div>
    <div className="ai-plan">{plan.map((m, i) => <section key={m.key}><header><span className="num">{i + 1}</span><input value={m.title} maxLength={200} aria-label={`${i + 1}-modul nomi`} onChange={e => editM(m.key, { title: e.target.value })} />
      <button type="button" className="icon" aria-label={`${m.title} modulini olib tashlash`} onClick={() => setPlan(x => x!.filter(y => y.key !== m.key))}><Icon name="cross" size={18} /></button></header>
      <ol>{m.lessons.map((l, k) => <li key={l.key}><div><input value={l.title} maxLength={200} aria-label={`${i + 1}.${k + 1}-dars nomi`} onChange={e => editL(m, l.key, { title: e.target.value })} />
        <input className="goal" value={l.goal} maxLength={500} aria-label="Dars oxirida oʻquvchi nima qila oladi" onChange={e => editL(m, l.key, { goal: e.target.value })} /></div>{l.minutes > 0 && <span className="num mute small nowrap">{l.minutes} daq</span>}
        <button type="button" className="icon" aria-label={`${l.title} darsini olib tashlash`} onClick={() => editM(m.key, { lessons: m.lessons.filter(y => y.key !== l.key) })}><Icon name="cross" size={16} /></button></li>)}</ol></section>)}</div>
    {error && <p className="note bad" role="alert">{error}</p>}
    <div className="row"><button type="button" className="btn" disabled={saving || !total} onClick={add}>{saving ? 'Qoʻshilmoqda' : 'Kursga qoʻshish'}</button><span className="mute small">“{course.title}” dasturining oxiriga qoʻshiladi.</span></div>
  </div>
  return <form className="stack" onSubmit={e => { e.preventDefault(); write() }}>
    <label className="field"><span>Kurs nima haqida</span><input className="in" required minLength={3} maxLength={300} value={f.topic} onChange={e => set({ topic: e.target.value })} placeholder="Masalan: ingliz tilida kundalik suhbat" /></label>
    <div className="grid2"><label className="field"><span>Kimlar uchun</span><input className="in" maxLength={200} value={f.level} onChange={e => set({ level: e.target.value })} placeholder="Masalan: noldan boshlaydigan kattalar" /></label>
      <label className="field"><span>Nechta dars</span><input className="in num" type="number" min={3} max={60} required value={f.lessons || ''} onChange={e => set({ lessons: e.target.valueAsNumber || 0 })} /></label></div>
    <Wishes {...f} set={set} hint="Masalan: har modul oxirida takrorlash darsi boʻlsin" />
    {ai.error && <p className="note bad" role="alert">{ai.error}</p>}
    <div><button className="btn"><Icon name="spark" size={18} />Dastur tuzish</button></div>
  </form>
}

/* 2. Darslarni birdaniga yozdirish */
export type BulkLesson = { id: number; title: string; module: string; words: boolean; quiz: boolean; task: boolean; aiDraft: boolean }
type Doing = { state: 'wait' | 'now' | 'ok' | 'bad'; text?: string }
export function AiLessons({ course, lessons }: { course: { id: number; live: boolean }; lessons: BulkLesson[] }) {
  const router = useRouter()
  const lacks = (l: BulkLesson, p: Part) => !(p === 'blocks' ? l.words : p === 'questions' ? l.quiz : l.task)
  const [parts, setParts] = useState<Part[]>(['blocks', 'questions', 'task'])
  const [size, setSize] = useState<Size>('orta')
  const [on, setOn] = useState(() => new Set(lessons.filter(l => !l.words).slice(0, 10).map(l => l.id)))
  const [wish, setWish] = useState('')
  const [doing, setDoing] = useState<Record<number, Doing>>({})
  const [busy, setBusy] = useState(false)
  const stop = useRef<AbortController>(null)
  const list = lessons.filter(l => on.has(l.id) && parts.some(p => lacks(l, p)))
  useEffect(() => () => stop.current?.abort(), [])
  useEffect(() => { if (!busy) return; const f = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener('beforeunload', f); return () => window.removeEventListener('beforeunload', f) }, [busy])
  async function go() {
    const c = stop.current = new AbortController()
    setBusy(true)
    const mark = (id: number, d: Doing) => setDoing(x => ({ ...x, [id]: d }))
    setDoing(Object.fromEntries(list.map(l => [l.id, { state: 'wait' } as Doing])))
    for (const l of list) {
      if (c.signal.aborted) break
      mark(l.id, { state: 'now' })
      try {
        const gift = await call<LessonGift>('dars', { id: l.id, parts: parts.filter(p => lacks(l, p)), size, wish }, c.signal, n => mark(l.id, { state: 'now', text: n.at(-1) }))
        const r = await saveGift(l.id, gift)
        if (r?.error) throw new Error(r.error)
        mark(l.id, { state: 'ok' })
      } catch (e) {
        if (c.signal.aborted) break
        mark(l.id, { state: 'bad', text: (e as Error).message })
        if (/ulanmagan|tugadi/.test((e as Error).message)) break // keyingisi ham shu xatoga uchraydi
      }
    }
    setDoing(x => Object.fromEntries(Object.entries(x).filter(([, d]) => d.state === 'ok' || d.state === 'bad')))
    setBusy(false)
    router.refresh()
  }
  const flip = (id: number) => setOn(s => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n })
  if (!lessons.length) return <p className="note">Bu kursda hali dars yoʻq. Avval “Dastur” qismida tuzing.</p>
  return <div className="stack">
    {course.live ? <p className="note warn">Kurs sotuvda, shuning uchun darslar bittalab yoziladi: darsni ochasiz, AI yozganini koʻrib, saqlaysiz.</p> : <>
      <PartPick parts={parts} setParts={setParts} size={size} setSize={setSize} disabled={busy} />
      <label className="field"><span>Hamma darsga istagingiz</span><input className="in" maxLength={1500} value={wish} disabled={busy} onChange={e => setWish(e.target.value)} placeholder="Masalan: misollar savdo mavzusida boʻlsin" /></label>
    </>}
    <ul className="ai-list">{lessons.map(l => { const d = doing[l.id]
      return <li key={l.id} className={d?.state}>
        {!course.live && <input type="checkbox" checked={on.has(l.id)} disabled={busy} onChange={() => flip(l.id)} aria-label={`${l.title}: yozdirish`} />}
        <div><strong>{l.title}</strong><span className="mute small">{d?.text ?? (d?.state === 'wait' ? 'Navbatda' : l.module)}</span></div>
        <span className="has">{PARTS.map(([p, name]) => <i key={p} className={lacks(l, p) ? undefined : 'on'}>{name}</i>)}</span>
        {d?.state === 'now' ? <span className="tag brand">Yozyapti</span> : <Link className="btn line sm" href={`/ustoz/kurslar/${course.id}/dars/${l.id}${course.live && !l.words ? '?ai=1' : ''}`}>{l.aiDraft || d?.state === 'ok' ? 'Koʻrib chiqish' : 'Ochish'}</Link>}
      </li> })}</ul>
    {!course.live && <div className="savebar"><p className="mute">{busy ? 'Sahifani yopmang, darslar ketma-ket yozilyapti.' : list.length ? `${list.length} ta dars yoziladi. Bor qismlariga tegilmaydi.` : 'Belgilangan qismlar yozib boʻlingan.'}</p>
      {busy ? <button type="button" className="btn line" onClick={() => stop.current?.abort()}>Toʻxtatish</button> : <button type="button" className="btn" disabled={!list.length || !parts.length} onClick={go}><Icon name="spark" size={18} />Yozdirish</button>}</div>}
  </div>
}
function PartPick({ parts, setParts, size, setSize, disabled }: { parts: Part[]; setParts: (p: Part[]) => void; size: Size; setSize: (s: Size) => void; disabled?: boolean }) {
  return <fieldset disabled={disabled} className="stack"><legend className="sr">Nima yozilsin</legend>
    <div className="ai-parts">{PARTS.map(([p, name, hint]) => <label key={p}><input type="checkbox" checked={parts.includes(p)} onChange={e => setParts(e.target.checked ? [...parts, p] : parts.filter(x => x !== p))} /><span><strong>{name}</strong><span className="mute small">{hint}</span></span></label>)}</div>
    <div className="row"><span className="label">Hajmi</span><div className="seg">{SIZES.map(([k, l]) => <button key={k} type="button" aria-pressed={size === k} onClick={() => setSize(k)}>{l}</button>)}</div></div></fieldset>
}

/* 3. Bitta dars ichida: natija tahrirga tushadi, saqlashni ustoz o'zi bosadi */
export function AiLesson({ id, title, start, onGift, onClose }: { id: number; title: string; start: Part[]; onGift: (g: LessonGift) => void; onClose: () => void }) {
  const ai = useAi()
  const [parts, setParts] = useState<Part[]>(start)
  const [size, setSize] = useState<Size>('orta')
  const [f, setF] = useState({ wish: '', source: '' })
  return <Section title="AI bilan yozish" hint="Qoralama yozib beradi. Siz oʻqib, tuzatib saqlaysiz." action={<button type="button" className="icon" aria-label="AI oynasini yopish" onClick={() => { ai.cancel(); onClose() }}><Icon name="cross" /></button>}>
    {ai.busy ? <Writing names={ai.names} onStop={ai.cancel} what="AI darsni" /> : <form className="stack" onSubmit={async e => { e.preventDefault(); const g = await ai.run<LessonGift>('dars', { id, title, parts, size, ...f }); if (g) onGift(g) }}>
      <PartPick parts={parts} setParts={setParts} size={size} setSize={setSize} />
      <Wishes {...f} set={p => setF(x => ({ ...x, ...p }))} hint="Masalan: bozorda savdolashish misolida tushuntir, 5-sinf tushunadigan qilib" />
      {ai.error && <p className="note bad" role="alert">{ai.error}</p>}
      <div><button className="btn" disabled={!parts.length}><Icon name="spark" size={18} />Yozib berish</button></div>
    </form>}
  </Section>
}
