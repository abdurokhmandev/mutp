import type { Metadata } from 'next'
import Link from 'next/link'
import { Board } from '@/components/leads'
import { Filters, Pick } from '@/components/desk'
import { Blank, Head, SOURCES } from '@/components/desk-ui'
import { requireDesk } from '@/lib/auth'
import { schoolLeads } from '@/lib/core/leads'
import { getDb } from '@/lib/db'
import { idParam, param } from '@/lib/desk'
import { showPhone, tashkent } from '@/lib/format'
import { schoolCourses } from '@/lib/queries'
import { rulesOf } from '@/lib/site'

export const metadata: Metadata = { title: 'Arizalar' }

export default async function Leads({ searchParams }: PageProps<'/ustoz/arizalar'>) {
  const { school } = await requireDesk('sales'), sp = await searchParams, courseId = idParam(sp, 'kurs') || undefined, q = param(sp, 'q').trim().toLowerCase()
  const [all, courses] = await Promise.all([schoolLeads(await getDb(), school.id, courseId), schoolCourses(school.id, true)])
  const rows = all.filter(l => !q || `${l.name} ${l.phone} ${showPhone(l.phone)}`.toLowerCase().includes(q))
  const won = all.filter(l => l.stage === 'won').length, closed = won + all.filter(l => l.stage === 'lost').length
  return <>
    <Head title="Arizalar" hint={closed ? `Yakunlangan ${closed} arizadan ${won} tasi kursga yozildi` : 'Savol qoldirganlar va toʻlovni boshlab, oxiriga yetkazmaganlar'} />
    {!rulesOf(school).leads && <p className="note warn">Kurs sahifasida savol qoldirish oʻchirilgan. <Link href="/ustoz/maktab/qoidalar">Qoidalardan yoqing</Link>.</p>}
    {(all.length > 0 || courseId) && <Filters action="/ustoz/arizalar"><input className="in" type="search" name="q" defaultValue={param(sp, 'q')} placeholder="Ism yoki telefon" aria-label="Ism yoki telefon" /><Pick name="kurs" value={param(sp, 'kurs')} all="Hamma kurslar" options={courses.map(c => [c.id, c.title])} /></Filters>}
    {rows.length ? <Board leads={rows.map(l => ({ id: l.id, kind: l.kind, name: l.name, phone: l.phone, question: l.question, course: l.course, source: SOURCES[l.source] ?? l.source, stage: l.stage, paying: l.paying, log: l.log, at: l.updatedAt.toISOString(), callAt: l.callAt ? tashkent(l.callAt).toISOString().slice(0, 10) : '' }))} />
      : <div className="card"><Blank icon="funnel" title={all.length || courseId ? 'Mos ariza topilmadi' : 'Hali ariza yoʻq'}>{all.length || courseId ? undefined : 'Kurs sahifangizdagi “Savolim bor” tugmasidan yozganlar shu yerga tushadi. Toʻlov sahifasini ochib, yarim soatda chek yubormaganlar ham chiqadi: qoʻngʻiroq qilib yordam bering.'}</Blank></div>}
  </>
}
