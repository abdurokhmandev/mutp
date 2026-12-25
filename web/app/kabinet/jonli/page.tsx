import type { Metadata } from 'next'
import { Blank, Head } from '@/components/desk-ui'
import { LiveJoin } from '@/components/live'
import { tint } from '@/components/ui'
import { myOverview } from '@/lib/cabinet'
import { param } from '@/lib/desk'
import { day, time } from '@/lib/format'
import { lasts } from '@/lib/live'

export const metadata: Metadata = { title: 'Jonli darslar' }

export default async function MyLives({ searchParams }: PageProps<'/kabinet/jonli'>) {
  const { lives } = await myOverview('/kabinet/jonli'), error = param(await searchParams, 'xato').slice(0, 200), now = new Date().toISOString()
  const ahead = lives.filter(l => l.state === 'soon' || l.state === 'open' || (l.state === 'cancelled' && l.startsAt > new Date())), past = lives.filter(l => l.state === 'over').reverse()
  const next = ahead.find(l => l.state !== 'cancelled'), rest = ahead.filter(l => l !== next), mine = past.filter(l => l.came || !l.before), came = mine.filter(l => l.came).length
  return <>
    <Head title="Jonli darslar" hint={mine.length ? `Oxirgi ${mine.length} darsdan ${came} tasiga kirgansiz` : undefined} />
    {error && <p className="note warn" role="alert">{error}</p>}
    {next && <section className="live-next" style={tint(next.palette)}><div className="live-date"><b>{day(next.startsAt).split('-')[0]}</b><span>{day(next.startsAt).split('-')[1]}</span></div>
      <div className="grow stack tight"><p>{next.course}</p><h2>{next.title}</h2><p>{time(next.startsAt)}, {lasts(next.minutes)}. {next.host}</p>{next.note && <p className="live-note">{next.note}</p>}</div>
      <LiveJoin id={next.id} at={next.startsAt.toISOString()} minutes={next.minutes} now={now} big /></section>}
    {rest.length > 0 && <section className="card stack"><h2>Keyingilari</h2><ul className="todo">{rest.map(l => <li key={l.id}><span className="date"><b>{day(l.startsAt).split('-')[0]}</b>{day(l.startsAt).split('-')[1]?.slice(0, 3)}</span>
      <div className="grow"><strong>{l.title}</strong><p className="mute small">{time(l.startsAt)}, {lasts(l.minutes)}. {l.course}</p></div>{l.state === 'cancelled' ? <span className="tag">Bekor qilingan</span> : <span className="mute small only-l">{l.host}</span>}</li>)}</ul></section>}
    {past.length > 0 && <section className="card stack"><h2>Oʻtgan darslar</h2><ul className="todo">{past.map(l => <li key={l.id}><span className="date"><b>{day(l.startsAt).split('-')[0]}</b>{day(l.startsAt).split('-')[1]?.slice(0, 3)}</span>
      <div className="grow"><strong>{l.title}</strong><p className="mute small">{l.course}. {l.came ? 'Qatnashgansiz' : l.before ? 'Siz yozilishingizdan oldin' : 'Qatnashmagansiz'}</p></div>{l.recording ? <a className="btn line sm" href={l.recording} target="_blank" rel="noopener">Yozuvini koʻrish</a> : <span className="mute small">Yozuv yoʻq</span>}</li>)}</ul></section>}
    {!ahead.length && !past.length && <section className="card"><Blank icon="live" title="Jonli dars belgilanmagan">Ustoz jonli dars belgilasa, vaqti va kirish tugmasi shu yerda chiqadi, sizga xabar ham keladi.</Blank></section>}
  </>
}
