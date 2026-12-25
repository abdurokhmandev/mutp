import type { Metadata } from 'next'
import Link from 'next/link'
import { addGroup, deleteGroup, toggleGroup } from '../../../../actions'
import { Blank } from '@/components/desk-ui'
import { Form } from '@/components/form'
import { Icon } from '@/components/icons'
import { Menu, Modal } from '@/components/overlay'
import { deskCourse } from '@/lib/desk'
import { dayYear } from '@/lib/format'
import { courseGroups } from '@/lib/queries'

export const metadata: Metadata = { title: 'Guruhlar' }

export default async function Groups({ params }: PageProps<'/ustoz/kurslar/[id]/guruhlar'>) {
  const { course } = await deskCourse((await params).id)
  const rows = await courseGroups(course.id)
  const add = <Modal label="Yangi guruh" icon="plus" className="btn sm" title="Yangi guruh" hint="Qabul shu guruhga ochiladi, oldingi guruhda yopiladi."><Form action={addGroup.bind(null, course.id)} submit="Guruh ochish">
    <label className="field"><span>Nomi</span><input className="in" name="name" required maxLength={60} autoFocus placeholder="Masalan: Yanvar guruhi" /></label>
    <label className="field"><span>Boshlanish sanasi</span><input className="in" name="start" type="date" required /><small className="small">Darslar shu kundan ochila boshlaydi</small></label></Form></Modal>
  if (!rows.length) return <div className="card"><Blank icon="calendar" title="Guruh ochilmagan" action={add}>Guruhsiz ham kurs ishlaydi: har kim yozilgan kunidan boshlaydi. Hamma bir kunda boshlasin desangiz, guruh oching.</Blank></div>
  return <section className="card flush"><header><h2>Guruhlar</h2>{add}</header><div className="scroll" style={{ overflow: 'visible' }}><table className="tbl"><thead><tr><th>Guruh</th><th className="r hide-s">Oʻquvchi</th><th>Qabul</th><th /></tr></thead>
    <tbody>{rows.map(g => <tr key={g.id}><td><Link className="main-link" href={`/ustoz/oquvchilar?kurs=${course.id}&guruh=${g.id}`}>{g.name}</Link><br /><span className="small mute">{dayYear(g.startsAt)} dan</span></td><td className="r num hide-s">{g.students}</td><td><span className={`tag ${g.open ? 'ok' : ''}`}>{g.open ? 'Ochiq' : 'Yopiq'}</span></td>
      <td className="r"><Menu label={`${g.name}: amallar`}>
        <Form action={toggleGroup.bind(null, g.id)} className="" button="" submit={<><Icon name={g.open ? 'lock' : 'check'} size={18} />{g.open ? 'Qabulni yopish' : 'Qabulni ochish'}</>} />
        <Form action={deleteGroup.bind(null, g.id)} className="" button="bad" submit={<><Icon name="trash" size={18} />Oʻchirish</>} confirm={`“${g.name}” oʻchirilsinmi? ${g.students} oʻquvchi kursda qoladi, faqat guruhsiz boʻladi.`} /></Menu></td></tr>)}</tbody></table></div></section>
}
