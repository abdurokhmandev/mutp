import type { Metadata } from 'next'
import { desc, eq } from 'drizzle-orm'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { writeToStudent } from '@/app/suhbat'
import { closeAccess, extendAccess, saveStudent } from '../../actions'
import { Avatar, Head, Meter } from '@/components/desk-ui'
import { Form } from '@/components/form'
import { Icon } from '@/components/icons'
import { Modal } from '@/components/overlay'
import { requireDesk } from '@/lib/auth'
import { outline } from '@/lib/core/learning'
import { getDb } from '@/lib/db'
import { day, dayYear, showPhone, som } from '@/lib/format'
import { courseGroups, schoolOrders, schoolStudents, STATES } from '@/lib/queries'
import { attempts, enrollments, progress, works, workVersions } from '@/lib/schema'
import { maxPoints } from '@/lib/task'

export const metadata: Metadata = { title: 'Oʻquvchi' }
const FROM = { order: 'Sotib olgan', free: 'Bepul yozilgan', manual: 'Qoʻlda qoʻshilgan' }

export default async function Student({ params }: PageProps<'/ustoz/oquvchilar/[id]'>) {
  const { school, can } = await requireDesk('students')
  const id = Number((await params).id) || 0
  const all = await schoolStudents(school.id), s = all.find(r => r.id === id)
  if (!s) notFound()
  const db = await getDb()
  const [plan, done, tries, [e], groups, orders] = await Promise.all([outline(db, s.courseId), db.select().from(progress).where(eq(progress.enrollmentId, id)), db.select().from(attempts).where(eq(attempts.enrollmentId, id)),
    db.select().from(enrollments).where(eq(enrollments.id, id)), courseGroups(s.courseId), can('sales') ? schoolOrders(school.id, { courseId: s.courseId, q: s.phone }) : []])
  const jobs = await db.select({ w: works, v: workVersions }).from(works).innerJoin(workVersions, eq(workVersions.workId, works.id)).where(eq(works.enrollmentId, id)).orderBy(desc(workVersions.n))
  const doneAt = new Map(done.map(p => [p.lessonId, p.createdAt]))
  const others = all.filter(r => r.userId === s.userId && r.id !== s.id)
  const open = s.state !== 'closed'
  return <>
    <Head back={{ href: '/ustoz/oquvchilar', label: 'Oʻquvchilar' }} title={<span className="person" style={{ gap: 16 }}><Avatar name={s.name} big /><span>{s.name}</span></span>}>
      <a className="btn line sm" href={`tel:+${s.phone}`}><Icon name="phone" size={18} />{showPhone(s.phone)}</a>
      <Form action={writeToStudent.bind(null, s.userId)} submit="Yozish" button="btn line sm" className="" />
      <Modal label={open ? 'Muddatni uzaytirish' : 'Kirishni ochish'} icon="clock" className="btn sm" title={open ? 'Muddatni uzaytirish' : 'Kirishni ochish'} hint={e.expiresAt ? `Hozirgi muddat: ${dayYear(e.expiresAt)}` : 'Hozir muddatsiz'}>
        <Form action={extendAccess.bind(null, id)} submit="Saqlash"><label className="field"><span>Necha kunga</span><input className="in num" name="days" inputMode="numeric" placeholder="Boʻsh qolsa, muddatsiz" autoFocus /></label></Form></Modal>
    </Head>
    <div className="kpis">
      <div><span className="k">{s.title}</span><span className="v">{s.percent}%</span><Meter value={s.percent} /></div>
      <div><span className="k">Holati</span><span><span className={`tag ${STATES[s.state][0]}`}>{STATES[s.state][1]}</span></span><span className="delta">{s.lastSeenAt ? `Oxirgi marta ${day(s.lastSeenAt)} kirgan` : 'Hali dars ochmagan'}</span></div>
      <div><span className="k">Yozilgan</span><span className="v" style={{ fontSize: '1.2rem' }}>{dayYear(s.createdAt)}</span><span className="delta">{FROM[e.source]}</span></div>
      <div><span className="k">Kirish muddati</span><span className="v" style={{ fontSize: '1.2rem' }}>{s.expiresAt ? dayYear(s.expiresAt) : 'Muddatsiz'}</span>{open && <Form action={closeAccess.bind(null, id)} submit="Kirishni yopish" button="link small bad" className="" confirm={`${s.name} uchun kurs yopilsinmi? Darslarni ocha olmay qoladi, natijalari saqlanadi.`} />}</div>
    </div>
    <div className="cols">
      <section className="card flush"><header><h2>Darslar</h2><span className="mute small">{s.done} / {s.lessons}</span></header>
        <div className="scroll"><table className="tbl"><tbody>{plan.flatMap(m => m.lessons.map(l => {
          const t = tries.filter(x => x.lessonId === l.id), best = t.filter(x => !x.pending).reduce<number | null>((b, x) => Math.max(b ?? 0, x.score), null), at = doneAt.get(l.id), job = jobs.find(j => j.w.lessonId === l.id), given = job && Object.values(job.v.points)
          return <tr key={l.id}><td><span className="person"><span className={`ring${at ? ' on' : ''}`}>{at && <Icon name="check" size={14} />}</span><span>{l.title}<br /><span className="mute small">{m.title}</span></span></span></td>
            <td className="nw">{t.some(x => x.pending) ? <Link href="/ustoz/tekshirish?tur=ishlar" className="tag warn">Tekshirish kerak</Link> : best !== null ? <span className="num">{Math.round(best)}%<span className="mute small">, {t.length} urinish</span></span> : ''}{l.task && <>{(t.length > 0) && <br />}{job ? <Link className={`tag ${job.w.status === 'sent' ? 'warn' : job.w.status === 'accepted' ? 'ok' : ''}`} href={`/ustoz/tekshirish/${job.w.id}`}>{job.w.status === 'sent' ? 'Ishni tekshirish' : given!.length ? `Uy vazifasi: ${given!.reduce((x, y) => x + y, 0)}/${maxPoints(job.v.criteria)}` : 'Tuzatmoqda'}</Link> : <span className="mute small">Uy vazifasi yoʻq</span>}</>}</td><td className="r nw mute">{at ? day(at) : ''}</td></tr>
        }))}</tbody></table></div></section>
      <div className="stack" style={{ gap: 22 }}>
        <Form action={saveStudent.bind(null, id)} submit="Saqlash" button="btn line sm" className="card stack"><h2>Jamoa uchun</h2>
          {groups.length > 0 ? <label className="field"><span>Guruh</span><select className="in" name="group" defaultValue={e.groupId ?? ''}><option value="">Guruhsiz</option>{groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label> : null}
          <label className="field"><span>Eslatma</span><textarea className="in" name="note" defaultValue={e.note} maxLength={2000} placeholder="Oʻquvchi buni koʻrmaydi" /></label></Form>
        {orders.length > 0 && <section className="card stack"><h2>Toʻlovlari</h2><ul className="todo">{orders.map(({ order: o }) => <li key={o.id}><div className="grow"><strong className="num">{som(o.amount)}</strong><p className="mute small">{dayYear(o.createdAt)}, “{o.tariffName}”{o.parts > 1 && `, ${o.part}/${o.parts}-qism`}</p></div>{o.receiptId ? <a href={`/f/${o.receiptId}`} target="_blank" rel="noopener" className="link small">Chek</a> : <span className="small mute">Naqd</span>}</li>)}</ul></section>}
        {others.length > 0 && <section className="card stack"><h2>Boshqa kurslari</h2><ul className="todo">{others.map(o => <li key={o.id}><Link className="grow" href={`/ustoz/oquvchilar/${o.id}`}>{o.title}</Link><span className="num small">{o.percent}%</span></li>)}</ul></section>}
      </div>
    </div>
  </>
}
