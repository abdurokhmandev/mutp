import { and, eq, gt, inArray, isNull, or, sql } from 'drizzle-orm'
import Link from 'next/link'
import { dropRoom, saveRoom } from '@/app/suhbat'
import { ChatPage } from '@/components/chat-page'
import { PickStudent } from '@/components/chat-start'
import { Form } from '@/components/form'
import { Modal } from '@/components/overlay'
import { requireDesk } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { showPhone } from '@/lib/format'
import { schoolCourses, schoolStudents } from '@/lib/queries'
import { enrollments, groups } from '@/lib/schema'

const RoomRule = ({ on = false }: { on?: boolean }) => <label className="check"><input type="checkbox" name="readOnly" defaultChecked={on} /><span className="stack tight"><strong>Faqat ustozlar yozsin</strong><span className="mute small">Eʼlon kanali: oʻquvchilar oʻqiydi, yoza olmaydi</span></span></label>

export async function DeskChat({ id }: { id?: number }) {
  const { user, school, can } = await requireDesk('works'), db = await getDb()
  const [students, courses] = await Promise.all([schoolStudents(school.id), schoolCourses(school.id, true)])
  const all = courses.length ? await db.select().from(groups).where(inArray(groups.courseId, courses.map(c => c.id))) : []
  const people = [...Map.groupBy(students, s => s.userId).values()].map(r => ({ id: r[0].userId, name: r[0].name, phone: showPhone(r[0].phone), courses: r.map(x => x.title).join(', ') }))
  const start = <>
    {people.length > 0 && <Modal label="Yozish" icon="pen" className="btn sm" title="Kimga yozasiz?"><PickStudent people={people} /></Modal>}
    {courses.length > 0 && <Modal label="Umumiy" icon="people" className="btn line sm" title="Kurs yoki guruh suhbati" hint="Kirishi ochiq oʻquvchilar oʻzi qoʻshiladi, muddati tugaganlar chiqadi.">
      <Form action={saveRoom} submit="Suhbatni ochish"><label className="field"><span>Kimlar uchun</span><select className="in" name="kim" required defaultValue=""><option value="" disabled>Tanlang</option>
        {courses.map(c => <optgroup key={c.id} label={c.title}><option value={c.id}>Butun kurs</option>{all.filter(g => g.courseId === c.id).map(g => <option key={g.id} value={`${c.id}-${g.id}`}>{g.name}</option>)}</optgroup>)}</select></label><RoomRule /></Form></Modal>}</>
  return <ChatPage side="ustoz" user={user} schoolId={school.id} id={id} start={start}
    empty={<p>{people.length ? 'Oʻquvchiga birinchi boʻlib yozing yoki kurs uchun umumiy suhbat oching. Oʻquvchilar ham kabinetidan sizga yoza oladi.' : 'Birinchi oʻquvchi qoʻshilgach, u bilan shu yerda yozishasiz.'}</p>}
    about={async r => {
      if (r.chat.studentId) {
        const own = students.filter(s => s.userId === r.chat.studentId)
        return { title: r.student!, hint: own.map((s, i) => <span key={s.id}>{i > 0 && ', '}<Link href={`/ustoz/oquvchilar/${s.id}`}>{s.title}, {s.percent}%</Link></span>), tools: <a className="btn line sm only-l" href={`tel:+${r.phone}`}>{showPhone(r.phone!)}</a> }
      }
      const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(enrollments).where(and(eq(enrollments.courseId, r.chat.courseId!), r.chat.groupId ? eq(enrollments.groupId, r.chat.groupId) : undefined, or(isNull(enrollments.expiresAt), gt(enrollments.expiresAt, new Date()))))
      return { title: r.group ?? r.course!, hint: `${r.group ? `${r.course}, ` : ''}${n} ta oʻquvchi${r.chat.readOnly ? ', faqat ustozlar yozadi' : ''}`, tools: can('content') && <Modal label={<span className="sr">Suhbat sozlamalari</span>} icon="gear" className="icon" title="Suhbat sozlamalari">
        <Form action={saveRoom} submit="Saqlash"><input type="hidden" name="kim" value={`${r.chat.courseId}${r.chat.groupId ? `-${r.chat.groupId}` : ''}`} /><RoomRule on={r.chat.readOnly} /></Form>
        <Form action={dropRoom.bind(null, r.chat.id)} submit="Suhbatni oʻchirish" button="link bad" className="" confirm="Suhbat oʻchirilsinmi? Hamma xabar va fayllar oʻchadi, qaytarib boʻlmaydi." /></Modal> }
    }} />
}
