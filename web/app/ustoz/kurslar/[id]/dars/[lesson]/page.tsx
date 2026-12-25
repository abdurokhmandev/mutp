import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Head } from '@/components/desk-ui'
import { Icon } from '@/components/icons'
import { LessonEditor } from '@/components/lesson-editor'
import { openLesson } from '@/lib/core/learning'
import { getDb } from '@/lib/db'
import { deskCourse } from '@/lib/desk'

export const metadata: Metadata = { title: 'Darsni tahrirlash' }

export default async function EditLesson({ params, searchParams }: PageProps<'/ustoz/kurslar/[id]/dars/[lesson]'>) {
  const { id, lesson: lid } = await params
  const { user, course } = await deskCourse(id)
  const open = await openLesson(await getDb(), user, /^\d{1,9}$/.test(lid) ? Number(lid) : 0)
  if (!open || open.course.id !== course.id) notFound()
  const { title, blocks, questions, passPercent, maxAttempts, freePreview, openAfterDays, minutes, task, aiDraft } = open.lesson
  const flat = open.plan.flatMap(m => m.lessons), at = flat.findIndex(l => l.id === open.lesson.id)
  const near = (l: (typeof flat)[number] | undefined, icon: 'left' | 'right', label: string) => l ? <Link className="icon" href={`/ustoz/kurslar/${id}/dars/${l.id}`} aria-label={`${label}: ${l.title}`} title={l.title}><Icon name={icon} /></Link> : <span className="icon" style={{ opacity: .3 }}><Icon name={icon} /></span>
  return <>
    <Head back={{ href: `/ustoz/kurslar/${id}`, label: course.title }} title={<span className="place">{open.plan.find(m => m.lessons.some(l => l.id === open.lesson.id))?.title}, {flat.length} darsdan {at + 1}-si</span>}>
      {near(flat[at - 1], 'left', 'Oldingi dars')}{near(flat[at + 1], 'right', 'Keyingi dars')}
      <Link href={`/oqish/${course.slug}/${lid}`} target="_blank" className="btn line sm"><Icon name="eye" size={18} />Oʻquvchi koʻzi bilan</Link>
    </Head>
    <LessonEditor key={lid} id={open.lesson.id} courseId={course.id} initial={{ title, blocks, questions, passPercent, maxAttempts, freePreview, openAfterDays, minutes, task }} ai={(await searchParams).ai === '1'} unread={aiDraft}>
      <nav className="lnav" aria-label="Kursdagi darslar"><p><strong>{course.title}</strong><span className="mute small">{flat.length} ta dars</span></p>{open.plan.map(m => <div key={m.id}><h3>{m.title}</h3><ol>{m.lessons.map(l => <li key={l.id}><Link href={`/ustoz/kurslar/${id}/dars/${l.id}`} aria-current={l.id === open.lesson.id ? 'page' : undefined}><span>{l.title}</span><span className="has"><i className={l.video ? 'on' : ''} title={l.video ? 'Video bor' : 'Video yoʻq'} /><i className={l.words ? 'on' : ''} title={l.words ? 'Konspekt bor' : 'Konspekt yoʻq'} /><i className={l.task ? 'on' : ''} title={l.task ? 'Uy vazifasi bor' : 'Uy vazifasi yoʻq'} /><i className={l.quiz ? 'on' : ''} title={l.quiz ? 'Test bor' : 'Test yoʻq'} /></span></Link></li>)}</ol></div>)}</nav>
    </LessonEditor>
  </>
}
