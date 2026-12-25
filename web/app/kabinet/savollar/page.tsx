import type { Metadata } from 'next'
import Link from 'next/link'
import { Blank, Head } from '@/components/desk-ui'
import { requireUser } from '@/lib/auth'
import { myQuestions } from '@/lib/cabinet'
import { day } from '@/lib/format'

export const metadata: Metadata = { title: 'Savollarim' }

export default async function Questions() {
  const list = await myQuestions((await requireUser('/kabinet/savollar')).id)
  return <>
    <Head title="Savollarim" hint="Darslarda bergan savollaringiz va javoblar." />
    <section className="card">{list.length ? <ul className="todo">{list.map(q => <li key={q.id} style={{ alignItems: 'start' }}><div className="grow stack tight">
      <p className="mute small"><Link href={`/oqish/${q.slug}/${q.lessonId}#savollar`} className="link">{q.lesson}</Link>, {day(q.at)}</p><p style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{q.text}</p>
      {q.replies.map(r => <div key={r.id} className="quote"><strong className="small">{r.author}</strong><p>{r.text}</p></div>)}</div>
      <span className={`tag ${q.replies.length ? 'ok' : 'warn'}`}>{q.replies.length ? 'Javob bor' : 'Javob kutilmoqda'}</span></li>)}</ul>
      : <Blank icon="quiz" title="Hali savol bermagansiz">Darsda tushunmagan joyingiz boʻlsa, dars ostidagi “Savollar” boʻlimiga yozing.</Blank>}</section></>
}
