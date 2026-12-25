import type { Metadata } from 'next'
import { desc, eq } from 'drizzle-orm'
import { addPromo, togglePromo } from '../actions'
import { Blank, Head } from '@/components/desk-ui'
import { Copy, Form } from '@/components/form'
import { Modal } from '@/components/overlay'
import { requireDesk } from '@/lib/auth'
import { promoUses } from '@/lib/core/commerce'
import { getDb } from '@/lib/db'
import { dayYear } from '@/lib/format'
import { schoolCourses } from '@/lib/queries'
import { courses, promos } from '@/lib/schema'

export const metadata: Metadata = { title: 'Promokodlar' }

export default async function Promos() {
  const { school } = await requireDesk('sales')
  const [rows, list] = await Promise.all([(await getDb()).select({ p: promos, course: courses.title, used: promoUses }).from(promos).leftJoin(courses, eq(courses.id, promos.courseId)).where(eq(promos.schoolId, school.id)).orderBy(desc(promos.id)), schoolCourses(school.id, true)])
  const add = <Modal label="Yangi promokod" icon="plus" title="Yangi promokod" hint="Oʻquvchi kodni toʻlov sahifasida yozadi."><Form action={addPromo} submit="Yaratish">
    <div className="grid2"><label className="field"><span>Kod</span><input className="in" name="code" required maxLength={20} autoFocus autoCapitalize="characters" autoComplete="off" placeholder="YANGIYIL" style={{ textTransform: 'uppercase' }} /></label>
      <label className="field"><span>Chegirma, %</span><input className="in num" name="percent" type="number" min={1} max={95} required placeholder="20" /></label></div>
    <label className="field"><span>Qaysi kursga</span><select className="in" name="course"><option value="">Hamma kurslarga</option>{list.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
    <div className="grid2"><label className="field"><span>Necha marta</span><input className="in num" name="maxUses" type="number" min={1} placeholder="Cheklanmagan" /></label>
      <label className="field"><span>Oxirgi kuni</span><input className="in" name="until" type="date" /></label></div></Form></Modal>
  const now = new Date()
  return <><Head title="Promokodlar">{rows.length > 0 && add}</Head>
    <div className="card flush">{rows.length ? <div className="scroll"><table className="tbl"><thead><tr><th>Kod</th><th className="r">Chegirma</th><th className="hide-s">Kurs</th><th className="r">Ishlatilgan</th><th className="hide-s">Muddati</th><th>Holati</th><th /></tr></thead>
      <tbody>{rows.map(({ p, course, used }) => {
        const state = !p.active ? ['', 'Toʻxtatilgan'] : p.expiresAt && p.expiresAt <= now ? ['', 'Muddati oʻtgan'] : p.maxUses && used >= p.maxUses ? ['', 'Tugagan'] : ['ok', 'Ishlayapti']
        return <tr key={p.id}><td><strong>{p.code}</strong></td><td className="r num">{p.percent}%</td><td className="hide-s">{course ?? 'Hammasi'}</td><td className="r num">{used}{p.maxUses && ` / ${p.maxUses}`}</td><td className="nw hide-s">{p.expiresAt ? dayYear(p.expiresAt) : 'Cheklanmagan'}</td><td><span className={`tag ${state[0]}`}>{state[1]}</span></td>
          <td className="r nw"><span className="row" style={{ justifyContent: 'end', flexWrap: 'nowrap' }}><Copy text={p.code} className="link small">Nusxalash</Copy><Form action={togglePromo.bind(null, p.id, !p.active)} submit={p.active ? 'Toʻxtatish' : 'Yoqish'} button="link small" className="" /></span></td></tr>
      })}</tbody></table></div>
      : <Blank icon="ticket" title="Promokod yoʻq" action={add}>Kanalingiz obunachilariga chegirma bering va qaysi kod koʻproq sotganini shu yerda kuzating.</Blank>}</div></>
}
