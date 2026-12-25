import type { Metadata } from 'next'
import { replyReview } from '../../../../actions'
import { Avatar, Blank } from '@/components/desk-ui'
import { Form } from '@/components/form'
import { Stars } from '@/components/icons'
import { rating } from '@/lib/core/stats'
import { getDb } from '@/lib/db'
import { deskCourse } from '@/lib/desk'
import { dayYear } from '@/lib/format'
import { courseReviews } from '@/lib/queries'

export const metadata: Metadata = { title: 'Sharhlar' }

export default async function Reviews({ params }: PageProps<'/ustoz/kurslar/[id]/sharhlar'>) {
  const { course } = await deskCourse((await params).id)
  const [rows, score] = await Promise.all([courseReviews(course.id), rating(await getDb(), course.id)])
  if (!rows.length) return <div className="card"><Blank icon="star" title="Hali sharh yoʻq">Oʻquvchi kursning uchdan birini oʻtgach baho va sharh qoldira oladi. Sharhlar kurs sahifasida koʻrinadi.</Blank></div>
  return <><p className="row"><strong style={{ fontSize: '1.3rem' }}>{score.avg.toFixed(1)}</strong><Stars value={score.avg} size={20} /><span className="mute">{score.n} ta sharh</span></p>
    {rows.map(({ r, name }) => <article key={r.enrollmentId} className="card stack" style={{ gap: 12 }}>
      <div className="person"><Avatar name={name} /><div><strong>{name}</strong><p className="row small" style={{ gap: 8 }}><Stars value={r.rating} /><span className="mute">{dayYear(r.createdAt)}</span></p></div></div>
      {r.text && <p style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{r.text}</p>}
      <Form action={replyReview.bind(null, r.enrollmentId)} submit={r.reply ? 'Javobni yangilash' : 'Javob berish'} button="btn line sm"><textarea className="in" name="reply" defaultValue={r.reply} maxLength={1000} aria-label={`${name}ga javob`} placeholder="Javobingiz ham kurs sahifasida koʻrinadi" style={{ minHeight: 56 }} /></Form>
    </article>)}</>
}
