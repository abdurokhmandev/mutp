import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { LessonBody } from '@/components/body'
import { Avatar, Head } from '@/components/desk-ui'
import { Icon } from '@/components/icons'
import { ReviewDesk } from '@/components/review-desk'
import { requireDesk } from '@/lib/auth'
import { oneWork } from '@/lib/core/works'
import { getDb } from '@/lib/db'
import { day, showPhone } from '@/lib/format'

export const metadata: Metadata = { title: 'Ishni tekshirish' }

export default async function ReviewWork({ params }: PageProps<'/ustoz/tekshirish/[work]'>) {
  const { school } = await requireDesk('works')
  const raw = (await params).work, w = await oneWork(await getDb(), school.id, /^\d{1,9}$/.test(raw) ? Number(raw) : 0)
  if (!w) notFound()
  const at = w.queue.indexOf(w.work.id), left = w.queue.filter(id => id !== w.work.id)
  const next = at >= 0 ? w.queue[at + 1] ?? left[0] ?? null : null
  const due = w.due, first = w.versions.at(-1)!
  return <>
    <Head back={{ href: '/ustoz/tekshirish?tur=ishlar', label: 'Uy vazifalari' }} title={<span className="person" style={{ gap: 14 }}><Avatar name={w.student.name} big /><span>{w.student.name}</span></span>}
      hint={<>{w.course.title}, <Link href={`/oqish/${w.course.slug}/${w.lesson.id}`}>{w.lesson.title}</Link>{w.group && `. ${w.group}`}{due && `. Muddati ${day(due)}`} {first.late && <span className="tag bad">Kechikkan</span>}</>}>
      <a className="btn line sm" href={`tel:+${w.student.phone}`}><Icon name="phone" size={18} />{showPhone(w.student.phone)}</a>
      {at >= 0 && w.queue.length > 1 && <span className="row" style={{ gap: 2 }}><span className="mute small num">Navbatda {at + 1}/{w.queue.length}</span>
        {([[-1, 'left', 'Oldingi ish'], [1, 'right', 'Keyingi ish']] as const).map(([by, icon, label]) => w.queue[at + by] ? <Link key={icon} className="icon" href={`/ustoz/tekshirish/${w.queue[at + by]}`} aria-label={label} title={label}><Icon name={icon} /></Link> : <span key={icon} className="icon" style={{ opacity: .3 }}><Icon name={icon} /></span>)}</span>}
    </Head>
    {w.lesson.task && <details className="card foldcard"><summary><strong>Vazifa sharti{w.lesson.task.sample.length > 0 && ' va namuna'}</strong><Icon name="down" size={18} /></summary><div className="stack loose"><LessonBody blocks={w.lesson.task.brief} />{w.lesson.task.sample.length > 0 && <div className="stack"><h3>Namuna yechim</h3><LessonBody blocks={w.lesson.task.sample} /></div>}</div></details>}
    <ReviewDesk key={w.versions[0].id} workId={w.work.id} lessonId={w.lesson.id} status={w.work.status} versions={w.versions} criteria={w.lesson.task?.criteria ?? w.versions[0].criteria} next={next} replies={school.replies} />
  </>
}
