import type { Metadata } from 'next'
import { desc, eq } from 'drizzle-orm'
import { Blank, Head } from '@/components/desk-ui'
import { NewsForm } from '@/components/news-form'
import { botEnabled, requireDesk } from '@/lib/auth'
import { AUDIENCES, type Audience } from '@/lib/core/people'
import { getDb } from '@/lib/db'
import { param } from '@/lib/desk'
import { day, time } from '@/lib/format'
import { schoolCourses } from '@/lib/queries'
import { broadcasts, courses } from '@/lib/schema'

export const metadata: Metadata = { title: 'Xabarlar' }

export default async function News({ searchParams }: PageProps<'/ustoz/xabarlar'>) {
  const { school } = await requireDesk('news')
  const to = param(await searchParams, 'kimga')
  const [sent, list] = await Promise.all([(await getDb()).select({ b: broadcasts, course: courses.title }).from(broadcasts).leftJoin(courses, eq(courses.id, broadcasts.courseId)).where(eq(broadcasts.schoolId, school.id)).orderBy(desc(broadcasts.id)).limit(50), schoolCourses(school.id, true)])
  return <>
    <Head title="Xabarlar" hint={botEnabled() ? 'Xabar saytda va Telegramda (uni ulaganlarga) chiqadi' : 'Xabar oʻquvchining bildirishnomalarida chiqadi'} />
    <div className="cols even">
      <section className="card stack"><h2>Yangi xabar</h2><NewsForm key={sent[0]?.b.id ?? 0} audiences={Object.entries(AUDIENCES)} courses={list.map(c => [c.id, c.title])} initial={(Object.hasOwn(AUDIENCES, to) ? to : 'all') as Audience} school={school.name} /></section>
      <section className="card stack"><h2>Yuborilganlar</h2>{sent.length ? <ul className="todo">{sent.map(({ b, course }) => <li key={b.id}><div className="grow stack tight"><strong>{b.title}</strong><p className="small" style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{b.body}</p><p className="mute small">{AUDIENCES[b.audience]}{course && `, ${course}`}. {b.recipients} kishi, {day(b.createdAt)}, {time(b.createdAt)}</p></div></li>)}</ul>
        : <Blank icon="send" title="Hali xabar yuborilmagan">Yangi dars, chegirma yoki eslatmani bir martada hammaga yozing.</Blank>}</section>
    </div>
  </>
}
