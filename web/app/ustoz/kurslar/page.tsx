import type { Metadata } from 'next'
import Link from 'next/link'
import { createCourse } from '../actions'
import { Blank, Head } from '@/components/desk-ui'
import { Form } from '@/components/form'
import { Modal } from '@/components/overlay'
import { Cover } from '@/components/ui'
import { requireDesk } from '@/lib/auth'
import { param } from '@/lib/desk'
import { som } from '@/lib/format'
import { courseHealth, schoolCourses } from '@/lib/queries'

export const metadata: Metadata = { title: 'Kurslar' }
const FILTERS = [['', 'Hammasi'], ['published', 'Sotuvda'], ['draft', 'Qoralama']] as const

export default async function Courses({ searchParams }: PageProps<'/ustoz/kurslar'>) {
  const { school, can } = await requireDesk('content')
  const status = param(await searchParams, 'holat')
  const [all, health] = await Promise.all([schoolCourses(school.id, true), courseHealth(school.id)])
  const money = can('sales')
  const list = all.filter(c => !status || c.status === status)
  const create = <Modal label="Yangi kurs" icon="plus" title="Yangi kurs" hint="Hozircha faqat nomi kerak. Dars, narx va muqovani keyin qoʻshasiz.">
    <Form action={createCourse} submit="Yaratish"><label className="field"><span>Kurs nomi</span><input className="in" name="title" required maxLength={120} autoFocus placeholder="Masalan: Grammatika asoslari" /></label></Form></Modal>
  return <>
    <Head title="Kurslar">{all.length > 0 && create}</Head>
    {all.length ? <>
      <nav className="seg" aria-label="Holati" style={{ justifySelf: 'start' }}>{FILTERS.map(([v, l]) => <Link key={v} href={v ? `?holat=${v}` : '?'} aria-current={v === status ? 'true' : undefined}>{l}</Link>)}</nav>
      <div className="crows card desk-courses">{list.map(c => { const h = health.get(c.id), avg = c.students && c.lessons ? Math.min(100, Math.round((h?.done ?? 0) / (c.students * c.lessons) * 100)) : null; return <Link key={c.id} href={`/ustoz/kurslar/${c.id}`} className="crow">
        <div className="cloth"><Cover course fileId={c.coverId} seed={c.title} palette={c.palette} /></div>
        <div className="grow"><h3>{c.title}</h3><p className="mute">{c.lessons} ta dars, {c.price === null ? 'narxi yoʻq' : <>{som(c.price)}{c.hasMore && ' dan'}</>}{c.split && `, ${c.split.parts} qismga boʻlinadi`}</p>
          <p className="row"><span className={`tag ${c.status === 'published' ? 'ok' : ''}`}>{c.status === 'published' ? 'Sotuvda' : 'Qoralama'}</span>{!!h?.waiting && <span className="tag warn">{h.waiting} ta vazifa kutyapti</span>}</p></div>
        <dl className="cstats"><div><dt>Oʻquvchi</dt><dd>{c.students}</dd></div><div><dt>Oʻtilgan</dt><dd>{avg === null ? <span className="mute">yoʻq</span> : <>{avg}%</>}</dd></div><div><dt>Baho</dt><dd>{c.score === null ? <span className="mute">yoʻq</span> : c.score.toFixed(1)}</dd></div>{money && <div className="wide"><dt>30 kunlik tushum</dt><dd>{h?.income ? som(h.income) : <span className="mute">yoʻq</span>}</dd></div>}</dl></Link> })}</div>
      {!list.length && <p className="mute">Bu holatda kurs yoʻq.</p>}</>
      : <div className="card"><Blank icon="book" title="Birinchi kursingizni yarating" action={create}>Nom bering, keyin modullar va darslarni birma-bir qoʻshasiz.</Blank></div>}
  </>
}
