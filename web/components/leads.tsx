'use client'
import { useEffect, useState } from 'react'
import { addNote, openCourse, removeLead, setStage } from '@/app/ustoz/arizalar/actions'
import { askAbout } from '@/app/actions'
import { ago, day, showPhone } from '@/lib/format'
import type { Lead } from '@/lib/schema'
import { Form } from './form'
import { Icon } from './icons'
import { Modal, toast } from './overlay'

type Row = { id: number; kind: Lead['kind']; name: string; phone: string; question: string; course: string; source: string; stage: Lead['stage']; paying: boolean; log: Lead['log']; at: string; callAt: string }
const COLS: [Lead['stage'], string, string][] = [['new', 'Yangi', 'Hali bogʻlanilmagan'], ['talk', 'Gaplashilmoqda', 'Yangi arizani shu yerga suring'], ['later', 'Keyinroq', 'Oʻylab koʻradiganlar'], ['won', 'Kursga yozildi', 'Toʻlov tasdiqlansa, oʻzi oʻtadi'], ['lost', 'Olmadi', 'Sababini izohga yozib qoʻying']]
const short = (iso: string) => day(new Date(`${iso}T09:00:00+05:00`))

/** Ustunlar orasida sudrab yoki kartaning ichidan holatini almashtirib suriladi. */
export function Board({ leads }: { leads: Row[] }) {
  const [rows, setRows] = useState(leads), [over, setOver] = useState<string | null>(null), [drag, setDrag] = useState<number | null>(null)
  useEffect(() => setRows(leads), [leads])
  const move = async (id: number, stage: Lead['stage']) => {
    const old = rows.find(r => r.id === id)?.stage
    if (!old || old === stage) return
    setRows(r => r.map(x => (x.id === id ? { ...x, stage } : x)))
    const r = await setStage(id, stage).catch(() => ({ error: 'Saqlanmadi. Internetni tekshiring.' }))
    if (r?.error) { toast(r.error, true); setRows(x => x.map(y => (y.id === id ? { ...y, stage: old } : y))) }
  }
  const today = new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10)
  return <div className="board">{COLS.map(([key, title, hint]) => { const list = rows.filter(r => r.stage === key)
    return <section key={key} className={`col ${key}${over === key ? ' over' : ''}`} aria-label={title} onDragOver={e => { if (drag !== null) { e.preventDefault(); setOver(key) } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null) }} onDrop={e => { e.preventDefault(); if (drag !== null) move(drag, key); setDrag(null); setOver(null) }}>
      <header><h2>{title}</h2><span className="num">{list.length}</span></header>
      {list.map(l => <article key={l.id} draggable onDragStart={e => { setDrag(l.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', l.name) }} onDragEnd={() => { setDrag(null); setOver(null) }} className={drag === l.id ? 'going' : undefined}>
        <Modal label={<><strong>{l.name}</strong><span className="mute small">{l.course}</span>{l.question ? <span className="ask">{l.question}</span> : l.kind === 'cart' && <span className="ask cart">Toʻlov sahifasini ochgan, chek yubormagan</span>}</>} className="lead" title={l.name} hint={l.course} wide>
          <div className="row"><a className="btn" href={`tel:+${l.phone}`}><Icon name="phone" size={18} />{showPhone(l.phone)}</a><a className="btn line" href={`https://t.me/+${l.phone}`} target="_blank" rel="noopener">Telegramda yozish</a>{l.paying && <span className="tag warn">Cheki tekshirilmoqda</span>}</div>
          <label className="field"><span>Holati</span><select className="in" value={l.stage} onChange={e => move(l.id, e.target.value as Lead['stage'])}>{COLS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
          <ol className="log">{l.question && <li><p>{l.question}</p><span className="mute small" suppressHydrationWarning>Arizadagi savoli, {ago(new Date(l.at))}. {l.source}</span></li>}{[...l.log].reverse().map((n, i) => <li key={i}><p>{n.text}</p><span className="mute small" suppressHydrationWarning>{n.by}, {ago(new Date(n.at))}</span></li>)}</ol>
          <Form action={addNote.bind(null, l.id)} submit="Izohni saqlash" button="btn line sm"><label className="field"><span>Suhbatdan izoh</span><textarea className="in" name="text" rows={3} maxLength={1000} placeholder="Masalan: maoshdan keyin toʻlaydi" /></label>
            <label className="field"><span>Qayta qoʻngʻiroq kuni</span><input className="in" type="date" name="callAt" min={today} defaultValue={l.callAt} style={{ maxWidth: 200 }} /><small className="small">Kuni kelganda ariza menyudagi sanoqda chiqadi</small></label></Form>
          {l.stage !== 'won' && <details className="fold"><summary>Pulni oldim, kursga yozish</summary><Form action={openCourse.bind(null, l.id)} submit="Kursni ochish" button="btn sm"><label className="field" style={{ marginTop: 12 }}><span>Kirish muddati, kun</span><input className="in num" name="days" inputMode="numeric" placeholder="Boʻsh qolsa, muddatsiz" style={{ maxWidth: 240 }} /></label></Form></details>}
          <Form action={removeLead.bind(null, l.id)} submit="Arizani oʻchirish" button="link small bad" className="" confirm={`${l.name} arizasi oʻchirilsinmi? Izohlari ham oʻchadi.`} />
        </Modal>
        <footer>{l.callAt && <span className={`tag ${l.callAt <= today ? 'bad' : ''}`}><Icon name="phone" size={13} />{l.callAt <= today ? 'Bugun qoʻngʻiroq' : short(l.callAt)}</span>}{!l.callAt && <span className="mute small" suppressHydrationWarning>{ago(new Date(l.at))}</span>}<a className="icon" href={`tel:+${l.phone}`} aria-label={`${l.name}ga qoʻngʻiroq`}><Icon name="phone" size={17} /></a></footer>
      </article>)}
      {!list.length && <p className="mute small">{hint}</p>}
    </section> })}</div>
}

/** Kurs sahifasidagi "Savolim bor": ro'yxatdan o'tmagan odam ham yozadi. */
export function AskForm({ courseId, title, source, name, phone }: { courseId: number; title: string; source: string; name?: string; phone?: string }) {
  return <Modal label="Savolim bor" icon="chat" className="btn line wide" title="Ustozga savol" hint={title}>
    <Form action={askAbout.bind(null, courseId)} submit="Yuborish"><input type="hidden" name="source" value={source} /><input type="text" name="sayt" tabIndex={-1} autoComplete="off" className="sr" aria-hidden />
      <div className="grid2"><label className="field"><span>Ismingiz</span><input className="in" name="name" required maxLength={80} autoComplete="name" defaultValue={name} /></label>
        <label className="field"><span>Telefon</span><input className="in num" type="tel" name="phone" required inputMode="tel" autoComplete="tel" defaultValue={phone} placeholder="90 123 45 67" /></label></div>
      <label className="field"><span>Savolingiz</span><textarea className="in" name="question" rows={3} maxLength={1000} placeholder="Masalan: 0 dan boshlasam boʻladimi?" /></label>
      <p className="mute small">Ustoz shu raqamga qoʻngʻiroq qiladi yoki yozadi.</p></Form></Modal>
}
