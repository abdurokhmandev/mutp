import type { Metadata } from 'next'
import Link from 'next/link'
import { cashPart, remindPart } from '../../actions'
import { SaleTabs } from '../tabs'
import { Avatar, Blank, Head } from '@/components/desk-ui'
import { Form } from '@/components/form'
import { requireDesk } from '@/lib/auth'
import { schoolPlans } from '@/lib/core/commerce'
import { DAY } from '@/lib/core/people'
import { getDb } from '@/lib/db'
import { day, showPhone, som } from '@/lib/format'

export const metadata: Metadata = { title: 'Boʻlib toʻlayotganlar' }

export default async function Plans() {
  const { school } = await requireDesk('sales'), rows = await schoolPlans(await getDb(), school.id), now = Date.now()
  const late = (r: (typeof rows)[number]) => !!r.dueAt && r.dueAt.getTime() < now, sum = (l: typeof rows) => l.reduce((n, r) => n + r.next, 0)
  const over = rows.filter(r => late(r) && !r.waiting), week = rows.filter(r => r.dueAt && !late(r) && r.dueAt.getTime() < now + 7 * DAY)
  return <>
    <Head title="Sotuvlar" /><SaleTabs open={rows.length} />
    {rows.length ? <>
      <dl className="figures card"><div><dt>Kechikkan</dt><dd>{over.length ? som(sum(over)) : '0 soʻm'}</dd><span className="delta">{over.length} oʻquvchi, darslari yopilgan</span></div>
        <div><dt>Bir hafta ichida</dt><dd>{week.length ? som(sum(week)) : '0 soʻm'}</dd><span className="delta">{week.length} ta toʻlov</span></div>
        <div><dt>Jami qolgan</dt><dd>{som(rows.reduce((n, r) => n + r.left, 0))}</dd><span className="delta">{rows.length} oʻquvchidan</span></div></dl>
      <ul className="card flush plans">{rows.map(r => <li key={r.orderId}><Avatar name={r.name} />
        <div className="grow stack tight"><p><Link href={`/ustoz/oquvchilar/${r.enrollmentId}`} className="main-link">{r.name}</Link> <a className="mute small num" href={`tel:+${r.phone}`}>{showPhone(r.phone)}</a></p><p className="mute small">{r.course}, “{r.tariffName}”</p>
          <span className="parts" role="img" aria-label={`${r.parts} qismdan ${r.paid} tasi toʻlangan`}>{Array.from({ length: r.parts }, (_, i) => <i key={i} className={i < r.paid ? 'on' : i === r.paid ? 'now' : undefined} />)}</span></div>
        <div className="plan-due"><strong className="num">{som(r.next)}</strong><span className={`small ${late(r) && !r.waiting ? 'verdict bad' : 'mute'}`}>{r.dueAt ? late(r) ? `${day(r.dueAt)} kuni kutilgan` : `${day(r.dueAt)}gacha` : 'Muddatsiz ochiq'}</span></div>
        <div className="row">{r.waiting ? <Link href="/ustoz/tekshirish" className="btn sm">Chekini koʻrish</Link> : <><Form action={remindPart.bind(null, r.orderId)} submit="Eslatish" button="btn line sm" className="" />
          <Form action={cashPart.bind(null, r.orderId)} submit="Naqd oldim" button="btn line sm" className="" confirm={`${r.name}dan ${som(r.next)} naqd oldingizmi? Kirish muddati darhol uzayadi.`} /></>}</div></li>)}</ul>
      <p className="mute small">Muddatdan uch kun oldin oʻquvchiga eslatma oʻzi boradi. Toʻlov kechiksa, darslar yopiladi, natijalari saqlanadi.</p></>
      : <div className="card"><Blank icon="wallet" title="Boʻlib toʻlayotgan oʻquvchi yoʻq" action={<Link href="/ustoz/kurslar" className="btn line">Kurslarga oʻtish</Link>}>Kursning “Narx va kirish” sahifasida tarifga “Boʻlib toʻlash”ni yoqing: oʻquvchi birinchi qismini toʻlab boshlaydi, qolganini oyma-oy beradi.</Blank></div>}
  </>
}
