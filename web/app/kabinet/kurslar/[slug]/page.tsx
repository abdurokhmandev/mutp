import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { writeToSchool } from '@/app/suhbat'
import { Form } from '@/components/form'
import { Icon } from '@/components/icons'
import { Cover, tint } from '@/components/ui'
import { Weave } from '@/components/weave'
import { myOverview } from '@/lib/cabinet'
import { myNotes } from '@/lib/core/cabinet'
import { getDb } from '@/lib/db'
import { day, dayYear } from '@/lib/format'
import { rulesOf } from '@/lib/site'

export const metadata: Metadata = { title: 'Kurs dasturi' }

export default async function MyCoursePage({ params }: PageProps<'/kabinet/kurslar/[slug]'>) {
  const { slug } = await params
  const { user, courses, results } = await myOverview(`/kabinet/kurslar/${slug}`)
  const c = courses.find(x => x.course.slug === slug)
  if (!c) notFound()
  const noted = new Set((await myNotes(await getDb(), user.id)).filter(n => n.courseId === c.course.id).map(n => n.lessonId))
  const best = new Map<number, number>()
  for (const r of results) if (r.courseId === c.course.id && !r.pending) best.set(r.lessonId, Math.max(best.get(r.lessonId) ?? 0, r.score))
  return <>
    <section className="resume-big" style={tint(c.school.palette)}><div className="cloth"><Cover course wide fileId={c.course.coverId} seed={c.course.title} palette={c.school.palette} /></div>
      <div className="say"><p><Link href="/kabinet/kurslar">Kurslarim</Link></p><h1>{c.course.title}</h1><p className="next"><Link href={`/u/${c.school.handle}`}>{c.school.name}</Link>{c.group && `, ${c.group.name}`}{c.e.expiresAt && `. ${c.active ? `${dayYear(c.e.expiresAt)}gacha ochiq` : 'Kirish muddati tugagan'}`}</p>
        <div className="row">{!c.active ? <Link href={`/k/${slug}/olish`} className="btn gold">Qayta olish</Link> : c.percent === 100 ? c.e.certificateCode && <Link href={`/sertifikat/${c.e.certificateCode}`} className="btn gold">Sertifikatni ochish</Link>
          : c.next && !c.next.at && <Link href={`/oqish/${slug}/${c.next.id}`} className="btn gold">{c.done ? 'Davom ettirish' : 'Boshlash'}</Link>}
          {rulesOf(c.school).chat && <Form action={writeToSchool.bind(null, c.school.id)} submit="Ustozga yozish" button="btn glass" className="" />}</div>
        <div className="track"><Weave percent={c.percent} seed={c.course.title} palette={c.school.palette} /><span className="num">{c.total} darsdan {c.done} tasi tugadi</span></div></div>
    </section>
    <div className="plan">{c.plan.map(m => { const n = m.lessons.filter(l => c.finished.has(l.id)).length; return <section key={m.id} className="card"><div className="row between"><h2>{m.title}</h2><span className="small mute num">{n} / {m.lessons.length}</span></div>
      <ol className="todo">{m.lessons.map(l => {
        const ok = c.finished.has(l.id), at = c.dates.get(l.id), shut = !c.active || (c.locked.has(l.id) && !ok)
        return <li key={l.id} className={shut ? 'shut' : c.next?.id === l.id ? 'here' : undefined}><span className={`ring${ok ? ' on' : ''}`} aria-hidden>{ok ? <Icon name="check" size={14} /> : shut && <Icon name="lock" size={12} />}</span>
          <div className="grow">{shut ? <span>{l.title}</span> : <Link href={`/oqish/${slug}/${l.id}`} className="main-link">{l.title}</Link>}<span className="sr">{ok ? ' tugagan' : shut ? ' yopiq' : ''}</span></div>
          {noted.has(l.id) && <Link href={`/oqish/${slug}/${l.id}#konspekt`} className="small mute">Qaydim</Link>}
          {best.has(l.id) ? <span className="small num">{best.get(l.id)}%</span> : l.quiz && !ok && <span className="tag">Test</span>}{l.task && !ok && <span className="tag brand">Uy vazifasi</span>}{at && !ok && <span className="small mute nowrap">{day(at)}</span>}</li> })}</ol></section> })}</div></>
}
