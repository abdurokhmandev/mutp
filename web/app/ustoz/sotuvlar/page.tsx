import type { Metadata } from 'next'
import Link from 'next/link'
import { Blank, Head, SOURCES } from '@/components/desk-ui'
import { Filters, Pick } from '@/components/desk'
import { Icon } from '@/components/icons'
import { SaleTabs } from './tabs'
import { requireDesk } from '@/lib/auth'
import { schoolPlans } from '@/lib/core/commerce'
import { getDb } from '@/lib/db'
import { idParam, orderFilter, param, query } from '@/lib/desk'
import { dayYear, showPhone, som } from '@/lib/format'
import { ORDER_STATES, schoolCourses, schoolOrders } from '@/lib/queries'

export const metadata: Metadata = { title: 'Sotuvlar' }

export default async function Sales({ searchParams }: PageProps<'/ustoz/sotuvlar'>) {
  const { school } = await requireDesk('sales')
  const sp = await searchParams, filter = orderFilter(sp)
  const [rows, courses, plans] = await Promise.all([schoolOrders(school.id, filter), schoolCourses(school.id, true), schoolPlans(await getDb(), school.id)])
  const filtered = !!(filter.q || filter.status || idParam(sp, 'kurs'))
  const sum = rows.filter(r => r.order.status === 'approved').reduce((n, r) => n + r.order.amount, 0)
  return <>
    <Head title="Sotuvlar" hint={rows.length ? `Roʻyxatdagi tasdiqlangan tushum: ${sum ? som(sum) : '0 soʻm'}` : undefined}>{rows.length > 0 && <a className="btn line sm" href={`/api/export/sotuvlar${query(sp, {})}`} download><Icon name="download" size={18} />Excel uchun</a>}</Head>
    <SaleTabs open={plans.length} />
    {(rows.length > 0 || filtered) && <Filters action="/ustoz/sotuvlar"><input className="in" type="search" name="q" defaultValue={param(sp, 'q')} placeholder="Ism yoki telefon" aria-label="Ism yoki telefon" />
      <Pick name="kurs" value={param(sp, 'kurs')} all="Hamma kurslar" options={courses.map(c => [c.id, c.title])} />
      <Pick name="holat" value={param(sp, 'holat')} all="Hamma holatlar" options={Object.entries(ORDER_STATES).map(([k, [, l]]) => [k, l])} /></Filters>}
    <div className="card flush">{rows.length ? <div className="scroll"><table className="tbl"><thead><tr><th>Oʻquvchi</th><th className="hide-s">Kurs</th><th className="hide-s">Manba</th><th className="hide-s">Sana</th><th className="hide-s">Holati</th><th className="r">Summa</th></tr></thead>
      <tbody>{rows.map(({ order: o, student, phone, title, promo }) => {
        const state = !o.receiptId && o.status === 'approved' ? <span className="tag ok">Naqd</span> : <a href={o.status === 'pending' ? '/ustoz/tekshirish' : `/f/${o.receiptId}`} target={o.status === 'pending' ? undefined : '_blank'} rel="noopener" className={`tag ${ORDER_STATES[o.status][0]}`} title={o.rejectReason || 'Chekni ochish'}>{ORDER_STATES[o.status][1]}</a>
        return <tr key={o.id}><td><strong>{student}</strong><br /><span className="mute small num">{showPhone(phone)}</span></td>
        <td className="hide-s">{title}<br /><span className="mute small">{o.tariffName}{o.parts > 1 && `, ${o.part}/${o.parts}-qism`}{promo && `, ${promo}`}</span></td><td className="hide-s">{SOURCES[o.source] ?? o.source}</td><td className="nw hide-s">{dayYear(o.createdAt)}</td>
        <td className="hide-s">{state}</td>
        <td className="r num nw" style={{ textDecoration: o.status === 'rejected' ? 'line-through' : undefined }}><strong>{som(o.amount)}</strong><span className="only-s">{state}</span></td></tr>
      })}</tbody></table></div>
      : filtered ? <Blank icon="search" title="Mos sotuv topilmadi" action={<Link href="/ustoz/sotuvlar" className="btn line sm">Filtrni tozalash</Link>} />
        : <Blank icon="wallet" title="Hali sotuv yoʻq">Oʻquvchi chek yuborgach, sotuv shu yerda koʻrinadi. Kurs havolasini kanalingizga joylashdan boshlang.</Blank>}</div>
  </>
}
