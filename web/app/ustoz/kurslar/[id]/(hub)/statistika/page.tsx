import { Count } from '@/components/count'
import type { Metadata } from 'next'
import Link from 'next/link'
import { Bars } from '@/components/charts'
import { Blank, Range, toBars } from '@/components/desk-ui'
import { can } from '@/lib/roles'
import { lessonFunnel, revenueByDay, totals } from '@/lib/core/stats'
import { getDb } from '@/lib/db'
import { deskCourse, rangeOf } from '@/lib/desk'
import { som } from '@/lib/format'

export const metadata: Metadata = { title: 'Kurs statistikasi' }

export default async function CourseStats({ params, searchParams }: PageProps<'/ustoz/kurslar/[id]/statistika'>) {
  const { course, school, role } = await deskCourse((await params).id)
  const sp = await searchParams, days = rangeOf(sp), db = await getDb(), scope = { schoolId: school.id, courseId: course.id }
  const [sum, byDay, steps] = await Promise.all([totals(db, scope, days), revenueByDay(db, scope, days), lessonFunnel(db, course.id)])
  // Eng katta tushish: shu darsgacha kelib, uni tugatmaganlar
  const drops = steps.rows.map((r, i) => (i ? steps.rows[i - 1].done : steps.students) - r.done)
  const worst = Math.max(...drops)
  return <>
    <Range sp={sp} value={days} />
    <div className="kpis">
      {can(role, 'sales') && <div><span className="k">Tushum</span><Count>{String(sum.amount ? som(sum.amount) : '0 soʻm')}</Count><span className="delta">{sum.sales} ta sotuv</span></div>}
      <div><span className="k">Oʻquvchilar</span><Count>{String(sum.students)}</Count><span className="delta">{sum.joined} tasi shu davrda yozilgan</span></div>
      <Link href={`/ustoz/oquvchilar?kurs=${course.id}&holat=stalled`}><span className="k">Toʻxtab qolgan</span><Count>{String(sum.stalled)}</Count><span className="delta">Bir haftadan beri kirmagan</span></Link>
      <div><span className="k">Tugatganlar</span><Count>{String(sum.all ? Math.round((sum.done / sum.all) * 100) : 0) + '%'}</Count><span className="delta">{sum.all} kishidan {sum.done} tasi</span></div>
    </div>
    <section className="card stack"><div className="stack tight"><h2>Darslar boʻyicha oʻtish</h2><p className="mute small">Yozilgan {steps.students} oʻquvchidan nechtasi har bir darsni tugatgan</p></div>
      {steps.students && steps.rows.length ? <ol className="hbars">{steps.rows.map((r, i) => {
        const pct = Math.round((r.done / steps.students) * 100)
        return <li key={r.id}><span>{r.title}{worst > 1 && drops[i] === worst && drops.indexOf(worst) === i && <> <span className="tag warn">{worst} kishi shu yerda toʻxtagan</span></>}</span>
          <span className="track" aria-hidden><i style={{ width: `${pct}%` }} /></span><span className="val">{r.done} <span className="mute">({pct}%)</span></span></li>
      })}</ol> : <Blank icon="chart" title="Hali maʼlumot yoʻq">Oʻquvchilar dars oʻta boshlagach, kim qayerda toʻxtagani shu yerda koʻrinadi.</Blank>}
    </section>
    {steps.rows.some(r => r.score !== null) && <section className="card stack"><h2>Testlarda oʻrtacha natija</h2><ol className="hbars">{steps.rows.filter(r => r.score !== null).map(r => <li key={r.id}><span>{r.title}</span><span className="track" aria-hidden><i style={{ width: `${r.score}%` }} /></span><span className="val">{r.score}%</span></li>)}</ol></section>}
    {can(role, 'sales') && <section className="card stack"><h2>Tushum</h2><Bars data={toBars(byDay)} title="Kurs tushumi" money /></section>}
  </>
}
