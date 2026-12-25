'use client'
import Link from 'next/link'
import { useEffect, useState, useTransition, type ReactNode } from 'react'
import { addLesson, copyLesson, deleteLesson, deleteModule, renameModule, reorder } from '@/app/ustoz/actions'
import { Form } from './form'
import { sumParts } from '@/lib/parts'
import { som } from '@/lib/format'
import { Icon } from './icons'
import { confirmBox, Menu, toast } from './overlay'

export function ModuleTitle({ id, title }: { id: number; title: string }) {
  return <input className="ghost" defaultValue={title} aria-label="Modul nomi" maxLength={200}
    onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
    onBlur={e => { const v = e.target.value.trim(); if (!v) e.target.value = title; else if (v !== title) renameModule(id, v) }} />
}
type PlanLesson = { id: number; title: string; freePreview: boolean; quiz: boolean; task: boolean; video: boolean; words: boolean; aiDraft: boolean; minutes: number; openAfterDays: number }
type Plan = { id: number; title: string; lessons: PlanLesson[] }[]
/** Dastur: sudrab yoki menyudan ko'chiriladi, tartib darhol saqlanadi. */
export function Builder({ courseId, initial }: { courseId: number; initial: Plan }) {
  const [plan, setPlan] = useState(initial)
  const [drag, setDrag] = useState<{ kind: 'm' | 'l'; id: number } | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const [busy, start] = useTransition()
  useEffect(() => setPlan(initial), [initial])
  const save = (next: Plan) => {
    setPlan(next)
    start(async () => {
      const r = await reorder(courseId, next.map(m => ({ id: m.id, lessons: m.lessons.map(l => l.id) }))).catch(() => ({ error: 'Tartib saqlanmadi. Internetni tekshiring.' }))
      if (r && 'error' in r && r.error) { setPlan(initial); toast(r.error, true) }
    })
  }
  const moveModule = (id: number, to: number) => {
    const from = plan.findIndex(m => m.id === id)
    if (to < 0 || to >= plan.length || from === to) return
    const next = [...plan]; next.splice(to, 0, ...next.splice(from, 1)); save(next)
  }
  /** before bo'sh bo'lsa modul oxiriga */
  const moveLesson = (id: number, moduleId: number, before: number | null) => {
    const lesson = plan.flatMap(m => m.lessons).find(l => l.id === id)
    if (!lesson || before === id) return
    save(plan.map(m => {
      const rest = m.lessons.filter(l => l.id !== id)
      if (m.id !== moduleId) return { ...m, lessons: rest }
      const at = before === null ? rest.length : rest.findIndex(l => l.id === before)
      return { ...m, lessons: [...rest.slice(0, at), lesson, ...rest.slice(at)] }
    }))
  }
  const step = (mi: number, li: number, by: -1 | 1) => {
    const m = plan[mi], l = m.lessons[li], next = li + by
    if (next >= 0 && next < m.lessons.length) moveLesson(l.id, m.id, by < 0 ? m.lessons[next].id : m.lessons[next + 1]?.id ?? null)
    else if (plan[mi + by]) moveLesson(l.id, plan[mi + by].id, by < 0 ? null : plan[mi + by].lessons[0]?.id ?? null)
  }
  const drop = (moduleId: number, before: number | null, at: number) => ({
    onDragOver: (e: React.DragEvent) => { if (drag) { e.preventDefault(); e.stopPropagation(); setOver(drag.kind === 'm' ? `m${moduleId}` : `${moduleId}-${before}`) } },
    onDrop: (e: React.DragEvent) => {
      if (!drag) return
      e.preventDefault(); e.stopPropagation()
      if (drag.kind === 'm') moveModule(drag.id, at); else moveLesson(drag.id, moduleId, before)
      setDrag(null); setOver(null)
    },
  })
  const grab = (kind: 'm' | 'l', id: number) => ({ draggable: true, onDragStart: (e: React.DragEvent) => { e.stopPropagation(); e.dataTransfer.effectAllowed = 'move' as const; setDrag({ kind, id }) }, onDragEnd: () => { setDrag(null); setOver(null) } })
  return <div className="builder" aria-busy={busy}>
    {plan.map((m, i) => <section key={m.id} className={`mod${over === `m${m.id}` ? ' over' : ''}${drag?.kind === 'm' && drag.id === m.id ? ' lifted' : ''}`} {...drop(m.id, null, i)}>
      <header><span className="grip" {...grab('m', m.id)} title="Sudrab koʻchiring"><Icon name="drag" /></span><ModuleTitle key={m.title} id={m.id} title={m.title} /><span className="small mute">{m.lessons.length} ta dars</span>
        <Menu label={`${m.title}: amallar`}>
          <button type="button" disabled={!i} onClick={() => moveModule(m.id, i - 1)}><Icon name="up" size={18} />Yuqoriga</button>
          <button type="button" disabled={i === plan.length - 1} onClick={() => moveModule(m.id, i + 1)}><Icon name="down" size={18} />Pastga</button>
          <Form action={deleteModule.bind(null, m.id)} className="" button="bad" confirm={`“${m.title}” moduli oʻchirilsinmi?`} submit={<><Icon name="trash" size={18} />Oʻchirish</>} />
        </Menu></header>
      <ol>{m.lessons.map((l, k) => <li key={l.id} className={`${over === `${m.id}-${l.id}` ? 'over ' : ''}${drag?.kind === 'l' && drag.id === l.id ? 'lifted' : ''}`} {...drop(m.id, l.id, i)}>
        <span className="grip" {...grab('l', l.id)} title="Sudrab koʻchiring"><Icon name="drag" /></span>
        <span className="kind"><Icon name={l.quiz ? 'quiz' : l.video ? 'play' : 'text'} size={18} /></span>
        <Link href={`/ustoz/kurslar/${courseId}/dars/${l.id}`}>{l.title}</Link>
        {l.aiDraft && <span className="tag warn">Koʻrib chiqing</span>}<span className="has"><i className={l.video ? 'on' : undefined}>Video</i><i className={l.words ? 'on' : undefined}>Konspekt</i><i className={l.task ? 'on' : undefined}>Vazifa</i><i className={l.quiz ? 'on' : undefined}>Test</i></span>{l.minutes > 0 && <span className="num mute small nowrap">{l.minutes} daq</span>}{l.openAfterDays > 0 && <span className="tag">{l.openAfterDays}-kundan</span>}{l.freePreview && <span className="tag ok">Bepul</span>}
        <Menu label={`${l.title}: amallar`}>
          <button type="button" disabled={!i && !k} onClick={() => step(i, k, -1)}><Icon name="up" size={18} />Yuqoriga</button>
          <button type="button" disabled={i === plan.length - 1 && k === m.lessons.length - 1} onClick={() => step(i, k, 1)}><Icon name="down" size={18} />Pastga</button>
          <Form action={copyLesson.bind(null, l.id)} className="" button="" submit={<><Icon name="copy" size={18} />Nusxa olish</>} />
          <Form action={deleteLesson.bind(null, l.id)} className="" button="bad" submit={<><Icon name="trash" size={18} />Oʻchirish</>} confirm={`“${l.title}” darsi oʻchirilsinmi? Savollari va oʻquvchilarning undagi natijalari ham butunlay oʻchadi.`} />
        </Menu></li>)}</ol>
      <Form action={addLesson.bind(null, m.id)} submit="Qoʻshish" button="btn line sm" className="add"><input name="title" required maxLength={200} aria-label={`${m.title}: yangi dars nomi`} placeholder="+ Yangi dars nomi" /></Form>
    </section>)}
  </div>
}


type Row = { id?: number; name: string; price: string; oldPrice: string; days: string; description: string; parts: number; partDays: string }
const digits = (v: string) => v.replace(/\D/g, '').slice(0, 10)
const spaced = (v: string) => v.replace(/\B(?=(\d{3})+$)/g, ' ')

export function TariffEditor({ initial }: { initial: { id: number; name: string; price: number; oldPrice: number | null; accessDays: number | null; parts: number; partDays: number; description: string }[] }) {
  const [rows, setRows] = useState<Row[]>(initial.length
    ? initial.map(t => ({ ...t, price: String(t.price), oldPrice: t.oldPrice ? String(t.oldPrice) : '', days: t.accessDays ? String(t.accessDays) : '', partDays: String(t.partDays) }))
    : [{ name: 'Asosiy', price: '', oldPrice: '', days: '', description: '', parts: 1, partDays: '30' }])
  const edit = (i: number, patch: Partial<Row>) => setRows(r => r.map((x, k) => (k === i ? { ...x, ...patch } : x)))
  return <div className="stack">
    <input type="hidden" name="tariffs" value={JSON.stringify(rows.map(({ days, ...r }) => ({ ...r, partDays: Number(r.partDays), accessDays: days ? Number(days) : null, price: r.price === '' ? NaN : Number(r.price), oldPrice: r.oldPrice ? Number(r.oldPrice) : null })))} />
    {rows.map((r, i) => <div key={i} className="panel stack">
      <div className="grid2">
        <label className="field"><span>Tarif nomi</span><input className="in" value={r.name} maxLength={40} onChange={e => edit(i, { name: e.target.value })} /></label>
        <label className="field"><span>Narxi, soʻm</span><input className="in num" inputMode="numeric" value={spaced(r.price)} onChange={e => edit(i, { price: digits(e.target.value) })} placeholder="0 yozsangiz, bepul" /></label>
      </div>
      <label className="field"><span>Nimalar kiradi</span><input className="in" value={r.description} maxLength={300} onChange={e => edit(i, { description: e.target.value })} placeholder="Masalan: darslar va ustoz bilan haftalik suhbat" /></label>
      <div className="grid2">
        <label className="field"><span>Eski narxi</span><input className="in num" inputMode="numeric" value={spaced(r.oldPrice)} onChange={e => edit(i, { oldPrice: digits(e.target.value) })} placeholder="Ixtiyoriy" /><small className="small">Ustiga chizib koʻrsatiladi</small></label>
        <label className="field"><span>Kirish muddati, kun</span><input className="in num" inputMode="numeric" value={r.days} onChange={e => edit(i, { days: digits(e.target.value).slice(0, 4) })} placeholder="Muddatsiz" /><small className="small">Muddat oʻtgach darslar yopiladi</small></label>
      </div>
      {Number(r.price) > 0 && <div className="stack" style={{ gap: 12 }}><label className="check"><input type="checkbox" checked={r.parts > 1} onChange={e => edit(i, { parts: e.target.checked ? 3 : 1 })} /><span>Boʻlib toʻlash mumkin<br /><span className="small mute">Birinchi qismdan keyin kurs ochiladi, keyingisi kechiksa yopiladi</span></span></label>
        {r.parts > 1 && <><div className="grid2"><label className="field"><span>Necha qismga</span><select className="in" value={r.parts} onChange={e => edit(i, { parts: Number(e.target.value) })}>{[2, 3, 4, 5, 6, 8, 10, 12].map(n => <option key={n} value={n}>{n} qism</option>)}</select></label>
          <label className="field"><span>Qismlar orasi, kun</span><input className="in num" inputMode="numeric" value={r.partDays} onChange={e => edit(i, { partDays: digits(e.target.value).slice(0, 3) })} /></label></div>
          <p className="small">Oʻquvchi har {r.partDays || '…'} kunda {som(sumParts(Number(r.price), r.parts, 0, 1))} toʻlaydi.</p></>}</div>}
      {rows.length > 1 && <div><button type="button" className="link bad small" onClick={() => setRows(x => x.filter((_, k) => k !== i))}>Tarifni olib tashlash</button></div>}
    </div>)}
    {rows.length < 4 && <div><button type="button" className="btn line sm" onClick={() => setRows(r => [...r, { name: '', price: '', oldPrice: '', days: '', description: '', parts: 1, partDays: '30' }])}>Yana tarif qoʻshish</button></div>}
  </div>
}

export function Remove({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className="icon" aria-label={label} title={label} onClick={onClick}><Icon name="cross" size={18} /></button>
}
export function useUnsaved(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return
    const stop = (e: BeforeUnloadEvent) => e.preventDefault()
    // Sayt ichidagi havolalar sahifani qayta yuklamaydi, ularni alohida ushlaymiz
    let leaving = false
    const click = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href^="/"]')
      if (leaving || !a || a.closest('[data-preview]') || a.hasAttribute('target') || e.ctrlKey || e.metaKey) return
      e.preventDefault(); e.stopPropagation()
      confirmBox('Saqlamay chiqasizmi? Oxirgi oʻzgarishlar yoʻqoladi.', 'Saqlamay chiqish').then(ok => { if (ok) { leaving = true; a.click() } })
    }
    window.addEventListener('beforeunload', stop); document.addEventListener('click', click, true)
    return () => { window.removeEventListener('beforeunload', stop); document.removeEventListener('click', click, true) }
  }, [dirty])
}
export const Section = ({ title, hint, action, children }: { title: string; hint?: ReactNode; action?: ReactNode; children: ReactNode }) =>
  <section className="card stack"><div className="row between"><div className="stack tight"><h2>{title}</h2>{hint && <p className="mute small">{hint}</p>}</div>{action}</div>{children}</section>
