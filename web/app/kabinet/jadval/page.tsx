import type { Metadata } from 'next'
import Link from 'next/link'
import { Blank, Head } from '@/components/desk-ui'
import { Icon } from '@/components/icons'
import { myOverview } from '@/lib/cabinet'
import { shift, weekOf } from '@/lib/core/cabinet'
import { isoDay } from '@/lib/core/stats'
import { param } from '@/lib/desk'
import { day, time } from '@/lib/format'

export const metadata: Metadata = { title: 'Jadval' }
const MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr']
const KIND = { live: 'Jonli dars', start: 'Guruh boshlanadi', lesson: 'Dars ochiladi', end: 'Kirish tugaydi', due: 'Vazifa muddati' }

export default async function Schedule({ searchParams }: PageProps<'/kabinet/jadval'>) {
  const { events, activity, today } = await myOverview('/kabinet/jadval')
  const asked = param(await searchParams, 'oy'), month = /^20\d\d-(0[1-9]|1[0-2])$/.test(asked) ? asked : today.slice(0, 7)
  const [y, m] = month.split('-').map(Number), to = (by: number) => new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7)
  const start = weekOf(`${month}-01`)[0], days = Array.from({ length: 42 }, (_, i) => shift(start, i)).filter((d, i, all) => i < 35 || all[35].startsWith(month))
  const by = Map.groupBy(events, e => isoDay(e.at)), soon = events.filter(e => isoDay(e.at) >= today)
  return <>
    <Head title="Jadval" hint="Jonli darslar, darslar ochiladigan kunlar, vazifa muddatlari, guruh boshlanishi va kirish muddatlari." />
    <div className="cols"><section className="card stack">
      <div className="row between"><h2>{MONTHS[m - 1]} {y}</h2><nav className="row" style={{ gap: 2 }} aria-label="Oy"><Link className="icon" href={`?oy=${to(-1)}`} replace scroll={false} aria-label="Oldingi oy"><Icon name="left" /></Link>{month !== today.slice(0, 7) && <Link className="link small" href="/kabinet/jadval" replace scroll={false}>Bugun</Link>}<Link className="icon" href={`?oy=${to(1)}`} replace scroll={false} aria-label="Keyingi oy"><Icon name="right" /></Link></nav></div>
      <div className="cal" role="table" aria-label={`${MONTHS[m - 1]} ${y}`}><div role="row">{['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'].map(d => <span key={d} role="columnheader">{d}</span>)}</div>
        {Array.from({ length: days.length / 7 }, (_, w) => <div key={w} role="row">{days.slice(w * 7, w * 7 + 7).map(d => <div key={d} role="cell" className={`${d.startsWith(month) ? '' : 'other '}${d === today ? 'today ' : ''}${activity.has(d) ? 'did' : ''}`}><b>{Number(d.slice(8))}</b>{activity.has(d) && <span className="sr">oʻqilgan kun</span>}
          {(by.get(d) ?? []).slice(0, 2).map((e, i) => <Link key={i} href={e.href} className={`ev ${e.kind}`} title={`${KIND[e.kind]}: ${e.title}`}>{e.title}</Link>)}{(by.get(d)?.length ?? 0) > 2 && <span className="small mute">yana {by.get(d)!.length - 2}</span>}</div>)}</div>)}</div>
      <p className="mute small">Rangli raqam: shu kuni oʻqigansiz.</p></section>
      <section className="card stack"><h2>Oldinda</h2>{soon.length ? <ul className="todo">{soon.slice(0, 12).map((e, i) => <li key={i}><span className="date"><b>{day(e.at).split('-')[0]}</b>{day(e.at).split('-')[1]?.slice(0, 3)}</span><div className="grow"><Link href={e.href} className="main-link">{e.title}</Link><p className="mute small">{KIND[e.kind]}, {time(e.at)}. {e.course}</p></div></li>)}</ul>
        : <Blank icon="calendar" title="Belgilangan sana yoʻq">Darslaringiz hozir ochiq, istalgan payt oʻqiysiz.</Blank>}</section></div></>
}
