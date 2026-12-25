import type { Metadata } from 'next'
import Link from 'next/link'
import { Blank, Head } from '@/components/desk-ui'
import { requireUser } from '@/lib/auth'
import { openPlan } from '@/lib/core/commerce'
import { getDb } from '@/lib/db'
import { day, dayYear, som } from '@/lib/format'
import { enrollmentOf, myOrders, ORDER_STATES } from '@/lib/queries'

export const metadata: Metadata = { title: 'Toʻlovlar' }

export default async function Payments() {
  const user = await requireUser('/kabinet/tolovlar'), db = await getDb(), rows = await myOrders(user.id)
  const plans = (await Promise.all([...new Map(rows.map(r => [r.order.courseId, r])).values()].map(async r => ({ ...r, plan: await openPlan(db, r.order.courseId, user.id), mine: await enrollmentOf(user.id, r.order.courseId) })))).flatMap(p => (p.plan ? [{ ...p, plan: p.plan }] : []))
  return <>
    <Head title="Toʻlovlar" hint="Yuborgan cheklaringiz va ularning holati." />
    {plans.map(({ plan: p, mine, title, slug, order }) => { const wait = rows.some(r => r.order.courseId === order.courseId && r.order.status === 'pending'), late = !!mine?.expiresAt && mine.expiresAt < new Date()
      return <section key={slug} className="card plan-card"><div className="grow stack tight"><h2>{title}</h2><p className={late && !wait ? 'verdict bad' : 'mute'}>{wait ? 'Chekingiz tekshirilmoqda' : late ? 'Toʻlov kechikdi, darslar yopilgan' : mine?.expiresAt ? `Keyingi toʻlov ${day(mine.expiresAt)}gacha` : 'Keyingi toʻlov kutilmoqda'}</p>
        <span className="parts" role="img" aria-label={`${p.parts} qismdan ${p.paid} tasi toʻlangan`}>{Array.from({ length: p.parts }, (_, i) => <i key={i} className={i < p.paid ? 'on' : i === p.paid ? 'now' : undefined} />)}</span><p className="small mute">{p.paid} / {p.parts} toʻlangan, {som(p.left)} qoldi</p></div>
        <div className="stack tight" style={{ justifyItems: 'end' }}><span className="price big">{som(p.next)}</span>{!wait && <Link href={`/k/${slug}/olish`} className="btn">Toʻlash</Link>}</div></section> })}
    <section className="card flush">{rows.length ? <div className="scroll"><table className="tbl"><thead><tr><th>Kurs</th><th className="hide-s">Tarif</th><th className="hide-s">Sana</th><th>Summa</th><th>Holati</th></tr></thead>
      <tbody>{rows.map(({ order: o, title, slug }) => <tr key={o.id}><td><Link href={o.status === 'approved' ? `/kabinet/kurslar/${slug}` : `/k/${slug}/olish`} className="main-link">{title}</Link>{o.rejectReason && <p className="mute small">Sababi: {o.rejectReason}</p>}</td><td className="hide-s">{o.tariffName}{o.parts > 1 && `, ${o.part}/${o.parts}-qism`}</td><td className="hide-s nw">{dayYear(o.createdAt)}</td><td className="nw num">{som(o.amount)}</td>
        <td><span className={`tag ${ORDER_STATES[o.status][0]}`}>{ORDER_STATES[o.status][1]}</span></td></tr>)}</tbody></table></div>
      : <Blank icon="wallet" title="Toʻlov hali boʻlmagan">Pullik kurs olganingizda chek va uning holati shu yerda turadi.</Blank>}</section></>
}
