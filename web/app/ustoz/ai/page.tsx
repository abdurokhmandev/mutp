import type { Metadata } from 'next'
import Link from 'next/link'
import { AiLessons, AiPlan } from '@/components/ai'
import { Filters } from '@/components/desk'
import { Blank, Head } from '@/components/desk-ui'
import { requireDesk } from '@/lib/auth'
import { aiReady } from '@/lib/core/ai'
import { outline } from '@/lib/core/learning'
import { getDb } from '@/lib/db'
import { param } from '@/lib/desk'
import { schoolCourses } from '@/lib/queries'

export const metadata: Metadata = { title: 'AI yordamchi' }

/** Haydarov loyihasidagidek AI menyuda o'z o'rniga ega: avval dastur, keyin darslar. */
export default async function Ai({ searchParams }: PageProps<'/ustoz/ai'>) {
  const { school } = await requireDesk('content')
  const sp = await searchParams, all = await schoolCourses(school.id, true)
  const course = all.find(c => String(c.id) === param(sp, 'kurs')) ?? all[0]
  if (!course) return <><Head title="AI yordamchi" /><div className="card"><Blank icon="book" title="Avval kurs oching" action={<Link className="btn" href="/ustoz/kurslar">Kurslarga oʻtish</Link>}>AI kurs ichiga mavzu, dars va uy vazifasi yozadi.</Blank></div></>
  const plan = await outline(await getDb(), course.id)
  const lessons = plan.flatMap(m => m.lessons.map(l => ({ id: l.id, title: l.title, module: m.title, words: l.words, quiz: l.quiz, task: l.task, aiDraft: l.aiDraft })))
  const step = param(sp, 'qism') || (lessons.length ? 'darslar' : 'dastur'), href = (q: string) => `/ustoz/ai?kurs=${course.id}&qism=${q}`
  return <>
    <Head title="AI yordamchi" hint="Mavzular, dars konspekti, test va uy vazifasini qoralama qilib yozadi. Oʻquvchiga faqat siz koʻrib chiqqani boradi.">
      <Filters action="/ustoz/ai"><input type="hidden" name="qism" value={step} /><select className="in" name="kurs" key={course.id} defaultValue={course.id} aria-label="Kurs">{all.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select></Filters></Head>
    {!aiReady() && <p className="note warn">AI hali ulanmagan. Sayt boshqaruvchisi server sozlamasiga <code>ANTHROPIC_API_KEY</code> kalitini qoʻysa, tugmalar ishlaydi.</p>}
    <nav className="tabs" aria-label="AI ishlari"><Link href={href('dastur')} aria-current={step === 'dastur' ? 'page' : undefined}>Mavzular</Link><Link href={href('darslar')} aria-current={step === 'darslar' ? 'page' : undefined}>Darslar va uy vazifasi{lessons.length > 0 && <span className="count soft">{lessons.length}</span>}</Link></nav>
    <div className="card">{step === 'dastur' ? <AiPlan key={course.id} course={course} topic={course.title} /> : <AiLessons key={course.id} course={{ id: course.id, live: course.status === 'published' }} lessons={lessons} />}</div>
  </>
}
