import type { Metadata } from 'next'
import { inArray } from 'drizzle-orm'
import Link from 'next/link'
import { addLive } from './actions'
import { LiveFields } from './form'
import { Blank, Head } from '@/components/desk-ui'
import { Form } from '@/components/form'
import { CourseGroup, LiveJoin, Repeat } from '@/components/live'
import { Modal } from '@/components/overlay'
import { tint } from '@/components/ui'
import { requireDesk } from '@/lib/auth'
import { schoolLives } from '@/lib/core/lives'
import { isoDay } from '@/lib/core/stats'
import { getDb } from '@/lib/db'
import { param } from '@/lib/desk'
import { day, time } from '@/lib/format'
import { lasts, liveHost } from '@/lib/live'
import { schoolCourses } from '@/lib/queries'
import { groups } from '@/lib/schema'

export const metadata: Metadata = { title: 'Jonli darslar' }
const WEEK = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba']

export default async function Lives({ searchParams }: PageProps<'/ustoz/jonli'>) {
  const { school } = await requireDesk('works'), db = await getDb(), past = param(await searchParams, 'tur') === 'otgan', now = new Date()
  const [rows, courses] = await Promise.all([schoolLives(db, school.id, past), schoolCourses(school.id, true)])
  const all = courses.length ? await db.select().from(groups).where(inArray(groups.courseId, courses.map(c => c.id))) : []
  const next = past ? undefined : rows.find(r => !r.live.cancelled), rest = rows.filter(r => r !== next), byDay = Map.groupBy(rest, r => isoDay(r.live.startsAt))
  const add = <Modal label="Dars belgilash" icon="plus" wide title="Jonli dars" hint="Oʻquvchilarga darhol xabar boradi, boshlanishiga bir soat qolganda yana eslatiladi.">
    <Form action={addLive} submit="Belgilash"><CourseGroup courses={courses.map(c => ({ id: c.id, title: c.title, groups: all.filter(g => g.courseId === c.id).map(g => ({ id: g.id, name: g.name })) }))} /><LiveFields /><Repeat /></Form></Modal>
  return <>
    <Head title="Jonli darslar">{courses.length > 0 && add}</Head>
    <nav className="tabs" aria-label="Darslar">{[['', 'Oldinda'], ['otgan', 'Oʻtganlari']].map(([k, l]) => <Link key={k} href={k ? `?tur=${k}` : '/ustoz/jonli'} aria-current={(k === 'otgan') === past ? 'page' : undefined}>{l}</Link>)}</nav>
    {next && <section className="live-next" style={tint(next.palette)}><div className="live-date"><b>{day(next.live.startsAt).split('-')[0]}</b><span>{day(next.live.startsAt).split('-')[1]}</span></div>
      <div className="grow stack tight"><p>{next.course}{next.group && `, ${next.group}`}</p><h2><Link href={`/ustoz/jonli/${next.live.id}`}>{next.live.title}</Link></h2><p>{time(next.live.startsAt)}, {lasts(next.live.minutes)}. {liveHost(next.live.url)}. {next.expected} oʻquvchi kutilmoqda</p></div>
      <LiveJoin id={next.live.id} at={next.live.startsAt.toISOString()} minutes={next.live.minutes} now={now.toISOString()} big staff /></section>}
    {[...byDay].map(([d, list]) => <section key={d} className="live-day"><h2>{day(list[0].live.startsAt)}<span className="mute">{WEEK[new Date(`${d}T12:00:00Z`).getUTCDay()]}</span></h2>
      <ul className="card flush">{list.map(({ live: l, course, group, came, expected }) => <li key={l.id}><Link href={`/ustoz/jonli/${l.id}`} className={l.cancelled ? 'off' : undefined}><time>{time(l.startsAt)}<small>{lasts(l.minutes)}</small></time>
        <span className="grow"><strong>{l.title}</strong><span className="mute small">{course}{group && `, ${group}`}. {liveHost(l.url)}</span></span>
        {l.cancelled ? <span className="tag">Bekor qilingan</span> : past ? <span className="live-end"><span className="num"><strong>{came}</strong> / {expected} keldi</span>{l.recording ? <span className="tag ok">Yozuvi bor</span> : <span className="tag warn">Yozuv qoʻshilmagan</span>}</span> : <span className="mute small">{expected} oʻquvchi</span>}</Link></li>)}</ul></section>)}
    {!rows.length && <div className="card"><Blank icon="live" title={past ? 'Oʻtgan jonli dars yoʻq' : 'Belgilangan jonli dars yoʻq'} action={!past && (courses.length ? add : <Link href="/ustoz/kurslar" className="btn">Avval kurs yarating</Link>)}>
      {past ? 'Dars tugagach shu yerga oʻtadi: davomatini koʻrasiz va yozuvini qoʻshasiz.' : 'Zoom, Google Meet yoki Telegram havolasini qoʻying. Oʻquvchi kabinetidan kiradi, kim kelgani oʻzi yoziladi.'}</Blank></div>}
  </>
}
