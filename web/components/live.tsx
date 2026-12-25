'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { markAttendance } from '@/app/ustoz/jonli/actions'
import { EARLY, liveState, until } from '@/lib/live'
import { toast } from './overlay'

/** Sanoq va kirish tugmasi: vaqti kelganda sahifani yangilamasdan o'zi ochiladi. */
export function LiveJoin({ id, at, minutes, now, big, staff }: { id: number; at: string; minutes: number; now: string; big?: boolean; staff?: boolean }) {
  const [clock, setClock] = useState(() => new Date(now))
  useEffect(() => { setClock(new Date()); const t = setInterval(() => setClock(new Date()), 1000); return () => clearInterval(t) }, [])
  const startsAt = new Date(at), state = liveState({ startsAt, minutes, cancelled: false }, clock), left = startsAt.getTime() - clock.getTime()
  const go = <a className={`btn${big ? ' gold big' : ' sm'}`} href={`/jonli/${id}`} target="_blank" rel="noopener">Darsga kirish</a>
  if (state === 'over') return <span className="mute small">Tugagan</span>
  return <span className="live-go">{state === 'open' || staff ? go : null}<span className={state === 'open' ? 'live-on' : 'mute small'} role="timer">{left > 0 ? `${until(left)}dan keyin${state === 'soon' && !staff ? `, kirish ${EARLY} daqiqa oldin ochiladi` : ''}` : 'Hozir ketmoqda'}</span></span>
}

/** Davomat belgisi: bosilishi bilan saqlanadi. */
export function Present({ live, enrollment, on, children }: { live: number; enrollment: number; on: boolean; children: ReactNode }) {
  const [came, setCame] = useState(on), router = useRouter()
  return <label className="check"><input type="checkbox" checked={came} onChange={async e => {
    const v = e.target.checked; setCame(v)
    const r = await markAttendance(live, enrollment, v).catch(() => ({ error: 'Saqlanmadi. Internetni tekshiring.' }))
    if (r?.error) { setCame(!v); toast(r.error, true) } else router.refresh()
  }} /><span>{children}</span></label>
}

const DAYS = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya']
/** Haftalik takror: necha hafta va qaysi kunlar. Nechta dars chiqishini darhol aytadi. */
export function Repeat() {
  const [on, setOn] = useState(false), [weeks, setWeeks] = useState(4), [days, setDays] = useState<number[]>([])
  return <div className="stack" style={{ gap: 12 }}>
    <label className="check"><input type="checkbox" checked={on} onChange={e => setOn(e.target.checked)} /><span>Har hafta takrorlansin</span></label>
    {on && <><div className="row"><span>Kunlari</span><span className="nums days">{DAYS.map((d, i) => <label key={d}><input type="checkbox" name="days" value={i} checked={days.includes(i)} onChange={e => setDays(x => (e.target.checked ? [...x, i] : x.filter(y => y !== i)))} /><span>{d}</span></label>)}</span></div>
      <label className="field"><span>Necha hafta</span><input className="in num" type="number" name="weeks" min={2} max={26} value={weeks} onChange={e => setWeeks(Number(e.target.value))} style={{ maxWidth: 120 }} /><small className="small">Birinchi sana tushgan kun oʻzi qoʻshiladi. Hammasi bitta havolada boʻladi, keyin har birini alohida oʻzgartirasiz.</small></label></>}
  </div>
}

/** Kurs tanlansa, faqat shu kursning guruhlari chiqadi. */
export function CourseGroup({ courses, course = 0 }: { courses: { id: number; title: string; groups: { id: number; name: string }[] }[]; course?: number }) {
  const [id, setId] = useState(course || (courses.length === 1 ? courses[0].id : 0)), groups = courses.find(c => c.id === id)?.groups ?? []
  return <div className="grid2"><label className="field"><span>Kurs</span><select className="in" name="course" required value={id || ''} onChange={e => setId(Number(e.target.value))}><option value="" disabled>Tanlang</option>{courses.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
    <label className="field"><span>Kimlar uchun</span><select className="in" name="group" key={id} defaultValue="" disabled={!groups.length}><option value="">Kursdagi hammaga</option>{groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label></div>
}
