'use client'
import type { Block } from '@/lib/blocks'
import { newId } from '@/lib/quiz'
import { GATES, maxPoints, newTask, WAYS, type Criterion, type Gate, type Task, type Way } from '@/lib/task'
import { bare, BlocksEditor, keyed, type Keyed } from './blocks-editor'
import { confirmBox } from './overlay'
import { Icon } from './icons'
import { Remove, Section } from './teacher'

export type TaskDraft = Omit<Task, 'brief' | 'sample'> & { brief: Keyed[]; sample: Keyed[] }
export const openTask = (t: Task | null): TaskDraft | null => t && { ...t, brief: keyed(t.brief), sample: keyed(t.sample) }
export const closeTask = (t: TaskDraft | null): Task | null => t && { ...t, brief: bare(t.brief), sample: bare(t.sample) }

const PARTS: Block['type'][] = ['text', 'image', 'audio', 'video', 'file', 'button', 'note', 'table']
// Boshlash uchun tayyor mezonlar: ustoz keyin o'zinikiga moslaydi
const SETS: [string, string, [string, number][], Way[]][] = [
  ['Yozma ish', 'Insho, xat, bayon', [['Topshiriq shartini bajargan', 5], ['Fikrlar izchil va tushunarli', 5], ['Grammatika va imlo', 5], ['Soʻz boyligi', 5]], ['text', 'files']],
  ['Masala yechish', 'Matematika, fizika', [['Yechim yoʻli toʻgʻri', 5], ['Javob toʻgʻri', 3], ['Yechim toʻliq yozilgan', 2]], ['files', 'text']],
  ['Ogʻzaki javob', 'Til, qiroat, nutq', [['Talaffuz', 5], ['Ravonlik', 5], ['Mazmun', 5]], ['voice']],
  ['Amaliy ish', 'Hunar, dizayn, dastur', [['Ish oxirigacha yetkazilgan', 5], ['Sifati', 5]], ['files', 'link', 'text']],
]

export function TaskEditor({ task, onChange, courseId }: { task: TaskDraft | null; onChange: (f: (t: TaskDraft | null) => TaskDraft | null) => void; courseId: number }) {
  const start = (criteria?: [string, number][], ways?: Way[]) => onChange(() => {
    const t = newTask()
    return { ...t, brief: keyed([{ type: 'text', text: '' }]), sample: [], ...(criteria && { criteria: criteria.map(([text, points]) => ({ id: newId(), text, points })) }), ...(ways && { ways }) }
  })
  if (!task) return <Section title="Uy vazifasi" hint="Oʻquvchi ishini yuboradi, siz mezonlar boʻyicha baholab, izoh yozasiz. Qaysi turdagi vazifa?">
    <ul className="starts">{SETS.map(([name, hint, criteria, ways]) => <li key={name}><button type="button" onClick={() => start(criteria, ways)}><strong>{name}</strong><span className="mute small">{hint}</span></button></li>)}
      <li><button type="button" onClick={() => start()}><strong>Boʻsh vazifa</strong><span className="mute small">Hammasini oʻzim yozaman</span></button></li></ul></Section>
  const set = (p: Partial<TaskDraft>) => onChange(t => t && { ...t, ...p })
  const edit = (id: string, p: Partial<Criterion>) => set({ criteria: task.criteria.map(c => (c.id === id ? { ...c, ...p } : c)) })
  return <>
    <Section title="Vazifa sharti" hint="Nima qilish kerakligi, hajmi va kerakli fayllar."><BlocksEditor blocks={task.brief} types={PARTS} courseId={courseId} onChange={f => onChange(t => t && { ...t, brief: f(t.brief) })} /></Section>
    <Section title="Baholash mezonlari" hint="Oʻquvchi ishni boshlashdan oldin nimaga ball berilishini koʻradi.">
      <div className="stack" style={{ gap: 10 }}>{task.criteria.map((c, i) => <div key={c.id} className="opt"><input className="in" value={c.text} maxLength={200} onChange={e => edit(c.id, { text: e.target.value })} aria-label={`${i + 1}-mezon`} placeholder="Masalan: grammatika va imlo" />
        <input className="in num" style={{ width: 84, flex: 'none' }} type="number" min={1} max={100} value={c.points || ''} onChange={e => edit(c.id, { points: e.target.valueAsNumber || 0 })} aria-label={`${i + 1}-mezon bali`} /><span className="mute small">ball</span>
        <Remove label={`${i + 1}-mezonni olib tashlash`} onClick={() => set({ criteria: task.criteria.filter(x => x.id !== c.id) })} /></div>)}</div>
      <div className="row between">{task.criteria.length < 12 ? <button type="button" className="link small" onClick={() => set({ criteria: [...task.criteria, { id: newId(), text: '', points: 5 }] })}>Mezon qoʻshish</button> : <span />}<strong className="num">Jami {maxPoints(task.criteria)} ball</strong></div>
    </Section>
    <Section title="Topshirish tartibi">
      <fieldset><legend>Nima koʻrinishda topshiradi</legend><div className="ways">{(Object.keys(WAYS) as Way[]).map(w => <label key={w} className="check"><input type="checkbox" checked={task.ways.includes(w)} onChange={e => set({ ways: e.target.checked ? [...task.ways, w] : task.ways.filter(x => x !== w) })} /><span>{WAYS[w]}</span></label>)}</div></fieldset>
      <label className="check"><input type="checkbox" checked={task.dueDays !== null} onChange={e => set({ dueDays: e.target.checked ? 3 : null })} /><span>Topshirish muddati bor</span></label>
      {task.dueDays !== null && <><label className="field"><span>Dars ochilgandan keyin necha kun</span><input className="in num" style={{ width: 120 }} type="number" min={0} max={365} value={task.dueDays} onChange={e => set({ dueDays: Math.min(365, Math.max(0, e.target.valueAsNumber || 0)) })} /><small className="small">Muddat oʻsha kuni 23:59 da tugaydi. Bitta oʻquvchiga jurnaldan uzaytira olasiz.</small></label>
        <label className="check"><input type="checkbox" checked={task.late} onChange={e => set({ late: e.target.checked })} /><span>Kechikkan ish ham qabul qilinadi<br /><span className="mute small">“Kechikkan” belgisi bilan keladi</span></span></label></>}
      <label className="field"><span>Dars qachon tugagan hisoblanadi</span><select className="in" value={task.gate} onChange={e => set({ gate: e.target.value as Gate })}>{Object.entries(GATES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <small className="small">{task.gate === 'accepted' ? 'Darslar ketma-ket ochiladigan kursda oʻquvchi tekshiruvingizni kutib turadi.' : task.gate === 'sent' ? 'Oʻquvchi ishni yuborib, keyingi darsga oʻtaveradi.' : 'Vazifani bajarmasa ham dars tugaydi.'}</small></label>
    </Section>
    <Section title="Namuna yechim" hint="Oʻquvchi buni faqat ishi qabul qilingandan keyin koʻradi. Shart emas."><BlocksEditor blocks={task.sample} types={PARTS} courseId={courseId} onChange={f => onChange(t => t && { ...t, sample: f(t.sample) })} /></Section>
    <div><button type="button" className="link bad small row" style={{ gap: 6 }} onClick={async () => { if (await confirmBox('Uy vazifasi darsdan olib tashlansinmi? Topshirilgan ishlar bazada qoladi.', 'Olib tashlash')) onChange(() => null) }}><Icon name="trash" size={16} />Uy vazifasini olib tashlash</button></div>
  </>
}
