'use client'
import { useEffect, useRef, useState } from 'react'
import { saveLesson } from '@/app/ustoz/actions'
import { cleanBlocks, type Block } from '@/lib/blocks'
import { byTeacher, KINDS, newId, type Kind, type Option, type Question } from '@/lib/quiz'
import type { Task } from '@/lib/task'
import type { Part } from '@/lib/core/ai'
import { AiLesson } from './ai'
import { bare, BlocksEditor, keyed, onlyTypes, swap, type Keyed } from './blocks-editor'
import { LessonBody } from './body'
import { Icon } from './icons'
import { closeTask, openTask, TaskEditor, type TaskDraft } from './task-editor'
import { Remove, Section, useUnsaved } from './teacher'

type Rules = { title: string; questions: Question[]; passPercent: number; maxAttempts: number; freePreview: boolean; openAfterDays: number; minutes: number }
export type LessonData = Rules & { blocks: Block[]; task: Task | null }
type Draft = Rules & { blocks: Keyed[]; task: TaskDraft | null }
const open = (x: LessonData): Draft => ({ ...x, blocks: keyed(x.blocks), task: openTask(x.task) })
const close = (d: Draft): LessonData => ({ ...d, blocks: bare(d.blocks), task: closeTask(d.task) })

const HINTS: Partial<Record<Kind, string>> = {
  short: 'Toʻgʻri deb olinadigan har bir yozilishni alohida qatorga yozing.',
  order: 'Toʻgʻri tartibda yozing. Oʻquvchiga aralashtirib koʻrsatiladi.',
  match: 'Har bir qatorga juftini yozing.',
  blank: 'Savolda boʻsh joyni ___ bilan belgilang, javoblarini shu tartibda yozing. Bir nechta toʻgʻri javobni | bilan ajrating.',
  long: 'Javob “Tekshirish” boʻlimiga keladi va uni siz baholaysiz. Mezon, ball va muddat kerak boʻlsa, “Uy vazifasi” boʻlimidan foydalaning.',
  file: 'Oʻquvchi bitta fayl yuklaydi. Bir nechta fayl, ball va muddat uchun “Uy vazifasi” boʻlimi qulayroq.',
}
type Tab = 'video' | 'mazmun' | 'fayl' | 'vazifa' | 'test' | 'sozlama'
const GROUPS: Record<'video' | 'mazmun' | 'fayl', Block['type'][]> = { video: ['video', 'audio'], mazmun: ['text', 'heading', 'image', 'note', 'cards', 'table', 'fold'], fayl: ['file', 'button'] }
const AI_FOR: Partial<Record<Tab, Part>> = { mazmun: 'blocks', test: 'questions', vazifa: 'task' }

export function LessonEditor({ id, courseId, initial, ai = false, unread = false, children }: { id: number; courseId: number; initial: LessonData; ai?: boolean; unread?: boolean; children?: React.ReactNode }) {
  const [d, setDraft] = useState<Draft>(() => open(initial))
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState<Tab>(ai || !initial.blocks.some(b => b.type === 'video') && initial.blocks.length ? 'mazmun' : 'video')
  const [helper, setHelper] = useState(ai)
  const [before, setBefore] = useState<Draft | null>(null) // AI qo'shgandan oldingi holat, bir bosishda qaytadi
  const [show, setShow] = useState(false)
  const [kept, setKept] = useState<{ at: number; data: LessonData } | null>(null)
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({})
  const key = `dars-${id}`, version = useRef(0)
  useUnsaved(dirty)
  const change = (f: (x: Draft) => Draft) => { version.current++; setDraft(f); setDirty(true); setMsg({}) }
  const set = (patch: Partial<Draft>) => change(x => ({ ...x, ...patch }))
  const setQ = (qid: string, patch: Partial<Question>) => change(x => ({ ...x, questions: x.questions.map(q => (q.id === qid ? { ...q, ...patch } : q)) }))

  // Brauzer yopilib qolsa ham yozilgani shu qurilmada turadi
  useEffect(() => {
    try { const raw = localStorage.getItem(key); if (raw) { const k = JSON.parse(raw); if (JSON.stringify(k.data) !== JSON.stringify(initial)) setKept(k); else localStorage.removeItem(key) } } catch {}
  }, [key]) // eslint-disable-line
  useEffect(() => {
    if (!dirty) return
    const t = setTimeout(() => { try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), data: close(d) })) } catch {} }, 700)
    return () => clearTimeout(t)
  }, [d, dirty, key])

  async function save() {
    if (busy) return
    setBusy(true)
    const sent = version.current
    try {
      const r = await saveLesson(id, close(d))
      setMsg(r ?? {})
      // Saqlash paytida yozilgan gap "saqlandi" deb ko'rinmasin
      if (r?.ok && version.current === sent) { setDirty(false); setKept(null); try { localStorage.removeItem(key) } catch {} }
    } catch { setMsg({ error: 'Saqlanmadi. Internetni tekshirib, qayta urining.' }) }
    setBusy(false)
  }
  const latest = useRef(save); latest.current = save
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); latest.current() } }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])
  const has = (g: keyof typeof GROUPS) => d.blocks.some(b => GROUPS[g].includes(b.type))
  const tabs: [Tab, string, string][] = [['video', 'Video', has('video') ? 'bor' : 'yoʻq'], ['mazmun', 'Konspekt', has('mazmun') ? 'bor' : 'yoʻq'], ['fayl', 'Fayllar', has('fayl') ? 'bor' : 'yoʻq'],
    ['vazifa', 'Uy vazifasi', d.task ? `${d.task.criteria.reduce((n, c) => n + c.points, 0)} ball` : 'yoʻq'], ['test', 'Test', d.questions.length ? `${d.questions.length} savol` : 'yoʻq'], ['sozlama', 'Sozlamalar', d.minutes ? `${d.minutes} daqiqa` : '']]
  const part = (g: keyof typeof GROUPS) => <BlocksEditor blocks={d.blocks.filter(b => GROUPS[g].includes(b.type))} types={GROUPS[g]} courseId={courseId} onChange={f => change(x => ({ ...x, blocks: onlyTypes(x.blocks, GROUPS[g], f) }))} />

  return <div className="ledit"><div>
    <input className="title-in" value={d.title} onChange={e => set({ title: e.target.value })} aria-label="Dars nomi" placeholder="Dars nomi" maxLength={200} />
    {kept && <div className="note warn row between"><span>Shu qurilmada saqlanmagan qoralama bor ({new Date(kept.at).toLocaleString('uz-UZ', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}).</span>
      <span className="row"><button type="button" className="btn sm" onClick={() => { change(() => open(kept.data)); setKept(null) }}>Tiklash</button><button type="button" className="link small" onClick={() => { setKept(null); try { localStorage.removeItem(key) } catch {} }}>Kerak emas</button></span></div>}
    {unread && !msg.ok && <p className="note warn">Bu darsni AI yozgan. Oʻqib chiqing, tuzating va saqlang: shunda koʻrib chiqilgan hisoblanadi.</p>}
    <div className="steps" role="tablist" aria-label="Dars qismlari">{tabs.map(([k, label, n]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={n && n !== 'yoʻq' ? 'has' : undefined} onClick={() => setTab(k)}><strong>{label}</strong><span>{n || 'Vaqti, kirish'}</span></button>)}</div>
    {before && <div className="note ok row between"><span>AI yozgani qoʻshildi{before.task && d.task !== before.task ? ', avvalgi uy vazifasi almashtirildi' : ''}. Oʻqib chiqib, keyin saqlang.</span><button type="button" className="link small" onClick={() => { change(() => before); setBefore(null) }}>AI yozganini olib tashlash</button></div>}
    {helper ? <AiLesson key={tab} id={id} title={d.title} start={AI_FOR[tab] ? [AI_FOR[tab]] : ['blocks', 'questions', 'task']} onClose={() => setHelper(false)} onGift={g => {
      setBefore(d); setHelper(false)
      change(x => ({ ...x, minutes: x.minutes || g.minutes, blocks: [...x.blocks, ...keyed(g.blocks)], questions: [...x.questions, ...g.questions].slice(0, 50), task: g.task ? openTask(g.task) : x.task }))
      setTab(g.blocks.length ? 'mazmun' : g.questions.length ? 'test' : 'vazifa')
    }} /> : AI_FOR[tab] && <button type="button" className="ai-call" onClick={() => setHelper(true)}><Icon name="spark" size={20} /><span><strong>AI bilan yozish</strong><span>{tab === 'mazmun' ? 'Konspektni misol va mashqlari bilan' : tab === 'test' ? 'Shu dars boʻyicha savollar, tushuntirishi bilan' : 'Shart, baholash mezonlari va namuna yechim'}</span></span><Icon name="right" size={18} /></button>}

    {tab === 'video' && <Section title="Video yoki audio" hint="YouTube, Vimeo havolasi yoki oʻz faylingiz. Darsning eng tepasida turadi.">{part('video')}</Section>}
    {tab === 'fayl' && <Section title="Fayllar va havolalar" hint="Oʻquvchi yuklab oladigan material: PDF, jadval, taqdimot.">{part('fayl')}</Section>}

    {tab === 'mazmun' && <Section title="Konspekt" hint={has('mazmun') ? undefined : 'Matn, sarlavha, eslatma, kartochka va jadvallardan yigʻiladi.'} action={d.blocks.length > 0 && <button type="button" className="link small" aria-pressed={show} onClick={() => setShow(s => !s)}>{show ? 'Tahrirga qaytish' : 'Oʻquvchiga koʻrinishi'}</button>}>
      {show ? <Preview blocks={bare(d.blocks)} /> : part('mazmun')}</Section>}

    {tab === 'vazifa' && <TaskEditor task={d.task} courseId={courseId} onChange={f => change(x => ({ ...x, task: f(x.task) }))} />}

    {tab === 'test' && <Section title="Test" hint={d.questions.length ? undefined : 'Savol qoʻshsangiz, dars faqat testdan oʻtganda tugaydi.'}>
      {d.questions.map((q, i) => <div key={q.id} className="qcard stack">
        <div className="row between">
          <label className="row"><strong className="num">{i + 1}.</strong><span className="sr">Savol turi</span>
            <select className="in" style={{ width: 'auto' }} value={q.kind} onChange={e => {
              const kind = e.target.value as Kind
              setQ(q.id, { kind, options: byTeacher(kind) ? [] : kind === 'single' ? q.options.map((o, k) => ({ ...o, correct: k === q.options.findIndex(x => x.correct) })) : q.options.length ? q.options : [blank()] })
            }}>{Object.entries(KINDS).filter(([k]) => k !== 'file' || q.kind === 'file').map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></label>
          <div className="row" style={{ gap: 0 }}>
            <button type="button" className="icon" disabled={!i} aria-label="Savolni yuqoriga" onClick={() => set({ questions: swap(d.questions, i, -1) })}><Icon name="up" size={18} /></button>
            <button type="button" className="icon" disabled={i === d.questions.length - 1} aria-label="Savolni pastga" onClick={() => set({ questions: swap(d.questions, i, 1) })}><Icon name="down" size={18} /></button>
            <button type="button" className="icon" aria-label="Savolni nusxalash" title="Nusxalash" onClick={() => set({ questions: [...d.questions.slice(0, i + 1), { ...structuredClone(q), id: newId(), options: q.options.map(o => ({ ...o, id: newId() })) }, ...d.questions.slice(i + 1)] })}><Icon name="copy" size={18} /></button>
            <Remove label="Savolni oʻchirish" onClick={() => set({ questions: d.questions.filter(x => x.id !== q.id) })} />
          </div>
        </div>
        <textarea className="in" style={{ minHeight: 64 }} value={q.text} onChange={e => setQ(q.id, { text: e.target.value })} aria-label="Savol matni" placeholder={q.kind === 'blank' ? 'She ___ to school every day.' : 'Savolni yozing'} />
        {HINTS[q.kind] && <p className="small mute">{HINTS[q.kind]}</p>}
        <OptionRows q={q} set={options => setQ(q.id, { options })} />
        {!byTeacher(q.kind) && <label className="field"><span>Tushuntirish</span><textarea className="in" style={{ minHeight: 44 }} rows={1} maxLength={1000} value={q.why ?? ''} onChange={e => setQ(q.id, { why: e.target.value })} placeholder="Nega shunday? Javob yuborilgandan keyin koʻrinadi" /></label>}
      </div>)}
      <div><button type="button" className="btn line" onClick={() => set({ questions: [...d.questions, { id: newId(), kind: 'single', text: '', options: [blank(), blank()] }] })}>Savol qoʻshish</button></div>
    </Section>}

    {tab === 'sozlama' && <>
    <Section title="Vaqti va kirish">
      <label className="field"><span>Taxminiy vaqti, daqiqa</span><input className="in num" type="number" min={0} max={600} value={d.minutes || ''} placeholder="Koʻrsatilmaydi" onChange={e => set({ minutes: e.target.valueAsNumber || 0 })} /></label>
      <label className="check"><input type="checkbox" checked={d.freePreview} onChange={e => set({ freePreview: e.target.checked })} />
        <span>Bepul koʻrish darsi<br /><span className="small mute">Kursni olmaganlar ham ochib koʻradi</span></span></label>
      <label className="field"><span>Necha kundan keyin ochilsin</span><input className="in num" type="number" min={0} max={365} value={d.openAfterDays} onChange={e => set({ openAfterDays: e.target.valueAsNumber || 0 })} /><small className="small">Yozilgan yoki guruh boshlangan kundan. 0 boʻlsa, darhol.</small></label>
    </Section>
    {d.questions.length > 0 && <Section title="Test qoidalari">
      <label className="field"><span>Oʻtish uchun, %</span><input className="in num" type="number" min={1} max={100} value={d.passPercent} onChange={e => set({ passPercent: e.target.valueAsNumber || 0 })} /></label>
      <label className="field"><span>Urinishlar soni</span><input className="in num" type="number" min={0} max={20} value={d.maxAttempts} onChange={e => set({ maxAttempts: e.target.valueAsNumber || 0 })} /><small className="small">0 boʻlsa, cheklanmaydi</small></label>
    </Section>}
</>}

    <div className="savebar">
      <p role="status" className={msg.error ? 'verdict bad' : 'mute'}>{msg.error ?? (dirty ? 'Saqlanmagan oʻzgarish bor (Ctrl+S)' : msg.ok ?? 'Hammasi saqlangan')}</p>
      <button type="button" className="btn" disabled={busy} onClick={save}>{busy ? 'Saqlanmoqda' : 'Darsni saqlash'}</button>
    </div>
  </div>
  <aside>{children}</aside></div>
}

/** Bo'sh bloklar tashlab ketiladi, xatosi bo'lsa sababi aytiladi: saqlashdagi qoida bilan bir xil. */
function Preview({ blocks }: { blocks: Block[] }) {
  try { return <LessonBody blocks={cleanBlocks(blocks)} /> } catch (e) { return <p className="note bad">{(e as Error).message}</p> }
}

const blank = (): Option => ({ id: newId(), text: '', correct: false, pair: '' })

function OptionRows({ q, set }: { q: Question; set: (o: Option[]) => void }) {
  if (byTeacher(q.kind)) return null
  const choice = q.kind === 'single' || q.kind === 'multiple'
  const edit = (id: string, patch: Partial<Option>) => set(q.options.map(o => (o.id === id ? { ...o, ...patch } : o)))
  return <div className="stack" style={{ gap: 10 }}>
    {q.options.map((o, i) => <div key={o.id} className="opt">
      {choice ? <input type={q.kind === 'single' ? 'radio' : 'checkbox'} name={`right-${q.id}`} checked={!!o.correct} aria-label={`${i + 1}-variant toʻgʻri`} title="Toʻgʻri javob"
        onChange={e => (q.kind === 'single' ? set(q.options.map(x => ({ ...x, correct: x.id === o.id }))) : edit(o.id, { correct: e.target.checked }))} />
        : (q.kind === 'order' || q.kind === 'blank') && <span className="num mute">{i + 1}</span>}
      <input className="in" value={o.text} maxLength={300} onChange={e => edit(o.id, { text: e.target.value })} aria-label={`${i + 1}-qator`} placeholder={choice ? 'Variant' : q.kind === 'match' ? 'Soʻz' : 'Javob'} />
      {q.kind === 'match' && <input className="in" value={o.pair ?? ''} maxLength={300} onChange={e => edit(o.id, { pair: e.target.value })} aria-label={`${i + 1}-qator jufti`} placeholder="Jufti" />}
      <Remove label={`${i + 1}-qatorni olib tashlash`} onClick={() => set(q.options.filter(x => x.id !== o.id))} />
    </div>)}
    {q.options.length < 12 && <div><button type="button" className="link small" onClick={() => set([...q.options, blank()])}>Qator qoʻshish</button></div>}
    {choice && <p className="small mute">Toʻgʻri variantni chap tomonidan belgilang.</p>}
  </div>
}
