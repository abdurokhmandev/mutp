import type { Metadata } from 'next'
import Link from 'next/link'
import { addStudentsAction, cancelInvite } from '../actions'
import { Avatar, Blank, Head, Meter } from '@/components/desk-ui'
import { Filters, Pick } from '@/components/desk'
import { Form } from '@/components/form'
import { Icon } from '@/components/icons'
import { Modal } from '@/components/overlay'
import { requireDesk } from '@/lib/auth'
import { idParam, param, query } from '@/lib/desk'
import { day, showPhone } from '@/lib/format'
import { courseGroups, filterStudents, pendingInvites, schoolCourses, schoolStudents, STATES } from '@/lib/queries'

export const metadata: Metadata = { title: 'Oʻquvchilar' }
const SIZE = 50

export default async function Students({ searchParams }: PageProps<'/ustoz/oquvchilar'>) {
  const { school } = await requireDesk('students')
  const sp = await searchParams, courseId = idParam(sp, 'kurs')
  const [all, courses, invites, groups] = await Promise.all([schoolStudents(school.id), schoolCourses(school.id, true), pendingInvites(school.id), courseId ? courseGroups(courseId) : []])
  const rows = filterStudents(all, sp)
  const pages = Math.max(1, Math.ceil(rows.length / SIZE)), page = Math.min(pages, idParam(sp, 'bet') || 1)
  const add = <Modal label="Oʻquvchi qoʻshish" icon="plus" wide title="Oʻquvchi qoʻshish" hint="Pulni naqd bergan yoki sizda oldin oʻqiganlar uchun: chek talab qilinmaydi.">
    <Form action={addStudentsAction} submit="Kursni ochish">
      <div className="grid2"><label className="field"><span>Kurs</span><select className="in" name="course" required defaultValue={courseId ?? ''}><option value="" disabled>Tanlang</option>{courses.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
        <label className="field"><span>Kirish muddati, kun</span><input className="in num" name="accessDays" inputMode="numeric" placeholder="Muddatsiz" /></label></div>
      <label className="field"><span>Telefon va ism</span><textarea className="in num" name="list" required rows={6} placeholder={'90 123 45 67 Aziza Olimova\n93 765 43 21 Bekzod Aliyev'} /><small className="small">Har bir oʻquvchi alohida qatorda. Exceldan ikki ustunni koʻchirib qoʻysangiz ham boʻladi, bir martada 500 tagacha.</small></label></Form></Modal>
  return <>
    <Head title="Oʻquvchilar" hint={all.length ? `Jami ${new Set(all.map(s => s.userId)).size} kishi` : undefined}>
      {rows.length > 0 && <a className="btn line sm" href={`/api/export/oquvchilar${query(sp, { bet: '' })}`} download><Icon name="download" size={18} />Excel uchun</a>}{all.length > 0 && courses.length > 0 && add}</Head>
    {all.length ? <>
      <Filters action="/ustoz/oquvchilar">
        <input className="in" type="search" name="q" defaultValue={param(sp, 'q')} placeholder="Ism yoki telefon" aria-label="Ism yoki telefon" />
        <Pick name="kurs" value={param(sp, 'kurs')} all="Hamma kurslar" options={courses.map(c => [c.id, c.title])} />
        {groups.length > 0 && <Pick name="guruh" value={param(sp, 'guruh')} all="Hamma guruhlar" options={groups.map(g => [g.id, g.name])} />}
        <Pick name="holat" value={param(sp, 'holat')} all="Hamma holatlar" options={Object.entries(STATES).map(([k, [, l]]) => [k, l])} />
      </Filters>
      <div className="card flush">{rows.length ? <><div className="scroll"><table className="tbl"><thead><tr><th>Oʻquvchi</th><th className="hide-s">Kurs</th><th>Oʻzlashtirish</th><th className="hide-s">Holati</th><th className="hide-s">Oxirgi kirgan</th></tr></thead>
        <tbody>{rows.slice((page - 1) * SIZE, page * SIZE).map(r => <tr key={r.id}>
          <td><Link href={`/ustoz/oquvchilar/${r.id}`} className="person main-link"><Avatar name={r.name} /><span>{r.name}<br /><span className="mute small num">{showPhone(r.phone)}</span></span></Link></td>
          <td className="hide-s">{r.title}{r.group && <><br /><span className="mute small">{r.group}</span></>}</td>
          <td><span className="bar-cell"><Meter value={r.percent} /><span className="num small">{r.done}/{r.lessons}</span></span></td>
          <td className="hide-s"><span className={`tag ${STATES[r.state][0]}`}>{STATES[r.state][1]}</span></td>
          <td className="nw mute hide-s">{r.lastSeenAt ? day(r.lastSeenAt) : 'Kirmagan'}</td></tr>)}</tbody></table></div>
        {pages > 1 && <div className="pages"><span>{rows.length} tadan {(page - 1) * SIZE + 1}–{Math.min(rows.length, page * SIZE)}</span><span className="row">{page > 1 && <Link href={query(sp, { bet: String(page - 1) })}>Oldingi</Link>}{page < pages && <Link href={query(sp, { bet: String(page + 1) })}>Keyingi</Link>}</span></div>}</>
        : <Blank icon="search" title="Mos oʻquvchi topilmadi" action={<Link href="/ustoz/oquvchilar" className="btn line sm">Filtrni tozalash</Link>} />}</div></>
      : <div className="card"><Blank icon="people" title="Hali oʻquvchi yoʻq" action={courses.length ? add : <Link href="/ustoz/kurslar" className="btn">Kurs yaratish</Link>}>Kurs sotilganda oʻquvchi shu yerda oʻzi paydo boʻladi. Oldin oʻqiganlarni telefon raqami bilan qoʻshishingiz ham mumkin.</Blank></div>}
    {invites.length > 0 && <section className="card flush"><header><div className="stack tight"><h2>Roʻyxatdan oʻtishi kutilmoqda</h2><p className="mute small">Shu raqam bilan kirganda kurs oʻzi ochiladi</p></div><span className="tag">{invites.length}</span></header>
      <div className="scroll"><table className="tbl"><tbody>{invites.map(i => <tr key={`${i.courseId}-${i.phone}`}><td className="num nw">{showPhone(i.phone)}</td><td>{i.name}</td><td className="hide-s">{i.title}</td><td className="r"><Form action={cancelInvite.bind(null, i.courseId, i.phone)} submit="Bekor qilish" button="link small" className="" /></td></tr>)}</tbody></table></div></section>}
  </>
}
