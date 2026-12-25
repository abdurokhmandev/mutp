import type { Metadata } from 'next'
import Link from 'next/link'
import { CourseCard, Footer, Header } from '@/components/ui'
import { Filters, Pick } from '@/components/desk'
import { param, query } from '@/lib/desk'
import { catalog, categories, SORTS } from '@/lib/queries'

export const metadata: Metadata = { title: 'Kurslar' }

export default async function Catalog({ searchParams }: PageProps<'/kurslar'>) {
  const sp = await searchParams
  const [q, category, level, price, sort] = ['q', 'yonalish', 'daraja', 'narx', 'tartib'].map(k => param(sp, k))
  const filtered = !!(q || category || level || price)
  const [courses, cats] = await Promise.all([catalog({ q, category, level, free: price === 'bepul', sort }), categories()])
  const to = (c: string) => `/kurslar${query(sp, { yonalish: c })}`
  return <>
    <main>
      <Header over />
      <section className="shelf"><div className="page stack">
      <h1>{category || 'Nimani oʻrganamiz?'}</h1>
      <div><Filters action="/kurslar">
        <input className="in" type="search" name="q" defaultValue={q} placeholder="Kurs yoki maktab nomi" aria-label="Qidirish" />
        {category && <input type="hidden" name="yonalish" value={category} />}
        <Pick name="daraja" value={level} all="Hamma darajalar" options={['Boshlangʻich', 'Oʻrta', 'Yuqori'].map(l => [l, l])} />
        <Pick name="narx" value={price} all="Pullik va bepul" options={[['bepul', 'Faqat bepul']]} />
        <Pick name="tartib" value={sort} all="Yangilari oldin" options={Object.entries(SORTS).filter(([k]) => k !== 'yangi')} />
      </Filters></div></div></section>
      <div className="page">{cats.length > 1 && <nav className="chips" aria-label="Yoʻnalishlar" style={{ margin: '28px 0 32px' }}>
        {['', ...cats].map(c => <Link key={c} href={to(c)} aria-current={c === category ? 'page' : undefined}>{c || 'Hammasi'}</Link>)}
      </nav>}
      {courses.length
        ? <div className="courses books">{courses.map((c, i) => <CourseCard key={c.id} c={c} first={!i && !filtered && courses.length > 3} wide={!i && !filtered} />)}</div>
        : <div className="empty"><p>{filtered ? 'Bu soʻrovga mos kurs topilmadi.' : 'Hali kurs joylanmagan.'}</p>
          {filtered ? <Link href="/kurslar" className="btn line">Hamma kurslar</Link> : <Link href="/maktab-ochish" className="btn">Birinchi kursni joylash</Link>}</div>}</div>
    </main>
    <Footer />
  </>
}
