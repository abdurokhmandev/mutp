'use client'
import { useState } from 'react'
import { writeToStudent } from '@/app/suhbat'
import { Avatar } from './avatar'
import { toast } from './overlay'

/** O'quvchini ism, telefon yoki kurs bo'yicha topib, suhbatni ochadi. */
export function PickStudent({ people }: { people: { id: number; name: string; phone: string; courses: string }[] }) {
  const [q, setQ] = useState(''), [busy, setBusy] = useState(false)
  const bare = (v: string) => v.toLowerCase().replace(/[\s+ʻʼ'’`]/g, ''), low = bare(q), shown = people.filter(p => bare(`${p.name}${p.phone}${p.courses}`).includes(low)).slice(0, 40)
  const go = async (id: number) => { setBusy(true); const r = await writeToStudent(id, null); if (r?.error) { toast(r.error, true); setBusy(false) } }
  return <><input className="in" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Ism, telefon yoki kurs" aria-label="Oʻquvchini qidirish" />
    <ul className="picks">{shown.map(p => <li key={p.id}><button type="button" className="person" disabled={busy} onClick={() => go(p.id)}><Avatar name={p.name} /><span><strong>{p.name}</strong><br /><span className="mute small">{p.courses}</span></span></button></li>)}</ul>
    {!shown.length && <p className="mute">Bunday oʻquvchi topilmadi.</p>}</>
}
