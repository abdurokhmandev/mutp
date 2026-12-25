import type { Metadata } from 'next'
import Link from 'next/link'
import { Filters } from '@/components/desk'
import { Blank, Head } from '@/components/desk-ui'
import { requireUser } from '@/lib/auth'
import { myNotes } from '@/lib/core/cabinet'
import { getDb } from '@/lib/db'
import { param } from '@/lib/desk'
import { day } from '@/lib/format'

export const metadata: Metadata = { title: 'Konspektlar' }

export default async function Notes({ searchParams }: PageProps<'/kabinet/konspekt'>) {
  const user = await requireUser('/kabinet/konspekt'), q = param(await searchParams, 'q')
  const notes = await myNotes(await getDb(), user.id, q)
  return <>
    <Head title="Konspektlar" hint="Dars ichida yozganlaringiz. Faqat siz koʻrasiz." />
    {(notes.length > 0 || q) && <Filters action="/kabinet/konspekt"><input className="in" type="search" name="q" defaultValue={q} placeholder="Konspektdan qidirish" aria-label="Konspektdan qidirish" /></Filters>}
    {notes.length ? <div className="notes">{notes.map(n => <article key={n.lessonId} className="card stack tight"><Link href={`/oqish/${n.slug}/${n.lessonId}#konspekt`} className="main-link"><strong>{n.lesson}</strong></Link><p className="mute small">{n.course}, {day(n.at)}</p><p className="text">{n.text}</p></article>)}</div>
      : <section className="card">{q ? <Blank icon="search" title="Bunday yozuv topilmadi">Boshqa soʻz bilan qidirib koʻring.</Blank> : <Blank icon="text" title="Konspekt hali yoʻq" action={<Link href="/kabinet/kurslar" className="btn">Darsni ochish</Link>}>Istalgan darsni oching va video ostidagi “Konspekt” maydoniga yozing.</Blank>}</section>}</>
}
