'use client'
import { useEffect, useState } from 'react'
import { countAudience, sendBroadcast } from '@/app/ustoz/actions'
import { Form } from './form'

export function NewsForm({ audiences, courses, initial, school }: { audiences: [string, string][]; courses: [number, string][]; initial: string; school: string }) {
  const [to, setTo] = useState(initial), [course, setCourse] = useState(''), [title, setTitle] = useState(''), [body, setBody] = useState('')
  const [n, setN] = useState<number | null>(null)
  useEffect(() => { let live = true; setN(null); countAudience(to, Number(course) || null).then(x => { if (live) setN(x) }, () => {}); return () => { live = false } }, [to, course])
  return <Form action={sendBroadcast} submit={n ? `${n} kishiga yuborish` : 'Yuborish'} confirm={n ? `Xabar ${n} kishiga yuborilsinmi? Uni qaytarib boʻlmaydi.` : undefined}>
    <div className="grid2"><label className="field"><span>Kimga</span><select className="in" name="audience" value={to} onChange={e => setTo(e.target.value)}>{audiences.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="field"><span>Kurs</span><select className="in" name="course" value={course} onChange={e => setCourse(e.target.value)}><option value="">Hamma kurslar</option>{courses.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label></div>
    <label className="field"><span>Sarlavha</span><input className="in" name="title" required maxLength={100} value={title} onChange={e => setTitle(e.target.value)} placeholder="Yangi dars chiqdi" /></label>
    <label className="field"><span>Matn</span><textarea className="in" name="body" required maxLength={1000} value={body} onChange={e => setBody(e.target.value)} /></label>
    {(title || body) && <div className="quote small"><p className="mute">Oʻquvchi shunday koʻradi</p><strong>{school}: {title}</strong>{'\n'}{body}</div>}
    {n === 0 && <p className="mute small">Bu shartga mos oʻquvchi hozir yoʻq.</p>}
  </Form>
}
