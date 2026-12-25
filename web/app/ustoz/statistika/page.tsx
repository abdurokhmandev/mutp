import { Count } from '@/components/count'
import type { Metadata } from 'next'
import Link from 'next/link'
import { Bars } from '@/components/charts'
import { Blank, Delta, Head, Range, SOURCES, toBars } from '@/components/desk-ui'
import { requireDesk } from '@/lib/auth'
import { funnel, revenueByDay, topCourses, totals } from '@/lib/core/stats'
import { getDb } from '@/lib/db'
import { rangeOf } from '@/lib/desk'
import { som } from '@/lib/format'

export const metadata: Metadata = { title: 'Statistika' }

export default async function Stats({ searchParams }: PageProps<'/ustoz/statistika'>) {
  const { school } = await requireDesk('sales')
  const sp = await searchParams, days = rangeOf(sp), db = await getDb(), scope = { schoolId: school.id }
  const [sum, byDay, f, top] = await Promise.all([totals(db, scope, days), revenueByDay(db, scope, days), funnel(db, scope, days), topCourses(db, school.id, days)])
  const steps: [string, number][] = [['Kurs sahifasi ochildi', f.views], ['Chek yuborildi', f.sent], ['Toʻlov tasdiqlandi', f.paid]]
  const max = Math.max(1, ...steps.map(s => s[1]))
  return <>
    <Head title="Statistika"><Range sp={sp} value={days} /></Head>
    <div className="kpis">
      <div><span className="k">Tushum</span><Count>{String(sum.amount ? som(sum.amount) : '0 soʻm')}</Count><Delta now={sum.amount} before={sum.amountPrev} days={days} /></div>
      <div><span className="k">Sotuvlar</span><Count>{String(sum.sales)}</Count><Delta now={sum.sales} before={sum.salesPrev} days={days} /></div>
      <div><span className="k">Oʻrtacha toʻlov</span><Count>{String(sum.payments ? som(Math.round(sum.amount / sum.payments / 1000) * 1000) : '—')}</Count></div>
      <div><span className="k">Faol oʻquvchilar</span><Count>{String(sum.active)}</Count><span className="delta">Jami {sum.students} kishidan</span></div>
      <Link href="/ustoz/oquvchilar?holat=stalled"><span className="k">Toʻxtab qolgan</span><Count>{String(sum.stalled)}</Count><span className="delta">Bir haftadan beri kirmagan</span></Link>
    </div>
    <section className="card stack"><h2>Tushum</h2><Bars data={toBars(byDay)} title="Tushum" money /></section>
    <div className="cols even">
      <section className="card stack"><div className="stack tight"><h2>Koʻrishdan toʻlovgacha</h2><p className="mute small">Odamlar qaysi bosqichda ketib qolayotgani</p></div>
        {f.views || f.sent ? <ol className="hbars">{steps.map(([label, n], i) => <li key={label}><span>{label}</span><span className="track" aria-hidden><i style={{ width: `${(n / max) * 100}%` }} /></span><span className="val">{n}{i > 0 && steps[i - 1][1] > 0 && n <= steps[i - 1][1] && <span className="mute"> ({Math.round((n / steps[i - 1][1]) * 100)}%)</span>}</span></li>)}</ol>
          : <p className="mute">Bu davrda kurs sahifasini hech kim ochmagan.</p>}</section>
      <section className="card stack"><div className="stack tight"><h2>Eng koʻp sotilgan kurslar</h2><p className="mute small">Tushum boʻyicha</p></div>
        {top.length ? <ol className="hbars">{top.map(c => <li key={c.id} style={{ gridTemplateColumns: 'minmax(0, 4fr) minmax(0, 4fr) auto' }}><Link href={`/ustoz/kurslar/${c.id}/statistika?kun=${days}`}>{c.title}</Link><span className="track" aria-hidden><i style={{ width: `${(c.amount / top[0].amount) * 100}%` }} /></span><span className="val">{som(c.amount)}</span></li>)}</ol> : <p className="mute">Bu davrda sotuv boʻlmagan.</p>}</section>
    </div>
    <section className="card flush"><header><div className="stack tight"><h2>Xaridorlar qayerdan keladi</h2><p className="mute small">Kurs sahifasidagi “Ulashish” tugmasidan har kanal uchun alohida havola oling</p></div></header>
      {f.sources.length ? <div className="scroll"><table className="tbl"><thead><tr><th>Manba</th><th className="r">Ochilgan</th><th className="r">Chek</th><th className="r">Toʻlov</th><th className="r">Tushum</th></tr></thead><tbody>{f.sources.map(s => <tr key={s.source}><td>{SOURCES[s.source] ?? s.source}</td><td className="r num">{s.views}</td><td className="r num">{s.sent}</td><td className="r num">{s.paid}</td><td className="r num nw">{s.amount ? som(s.amount) : '—'}</td></tr>)}</tbody></table></div>
        : <Blank icon="link" title="Hali tashrif yoʻq" />}</section>
  </>
}
