import type { Metadata } from 'next'
import Link from 'next/link'
import { saveGoal } from './actions'
import { Form } from '@/components/form'
import { Icon } from '@/components/icons'
import { CourseRow, Cover, tint } from '@/components/ui'
import { LiveJoin } from '@/components/live'
import { TaskRow } from '@/components/task-row'
import { Weave, YearCloth } from '@/components/weave'
import { adrasUrl } from '@/lib/adras'
import { myOverview, myPalette } from '@/lib/cabinet'
import { day, time } from '@/lib/format'
import { catalog } from '@/lib/queries'

export const metadata: Metadata = { title: { absolute: 'Kabinetim | Ustozxona' } }
const DAYS = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya']

export default async function Cabinet() {
  const { user, courses, results, tasks, events, lives, activity, today, week, streak, current: c } = await myOverview()
  const first = user.name.split(' ')[0], color = myPalette(user.id)
  const did = week.filter(d => d.on).length, left = user.weeklyGoal - did
  const open = tasks.filter(t => t.state === 'todo' || t.state === 'retry'), others = courses.filter(x => x !== c)
  const fresh = courses.length ? [] : await catalog({ limit: 3 })
  const scores = tasks.flatMap(t => t.score === null ? [] : [t.score])
  const live = lives.find(l => l.state === 'open' || (l.state === 'soon' && l.startsAt.getTime() - Date.now() < 36 * 3600_000))
  return <>
    <h1>Salom, {first}</h1>
    {live && <section className="live-next slim" style={tint(live.palette)}><div className="live-date"><b>{time(live.startsAt)}</b><span>{day(live.startsAt)}</span></div><div className="grow stack tight"><p>Jonli dars, {live.course}</p><h2><Link href="/kabinet/jonli">{live.title}</Link></h2></div>
      <LiveJoin id={live.id} at={live.startsAt.toISOString()} minutes={live.minutes} now={new Date().toISOString()} big /></section>}
    {c ? <section className="resume-big" style={tint(c.school.palette)}><div className="cloth"><Cover course wide fileId={c.course.coverId} seed={c.course.title} palette={c.school.palette} /></div>
      <div className="say"><p>{c.course.title}</p><h2>{c.next?.title ?? 'Darslar hali qoʻshilmagan'}</h2>
        {c.next?.at && <p className="next">Bu dars {day(c.next.at)} kuni ochiladi.</p>}
        <div className="row">{c.next && !c.next.at && <Link href={`/oqish/${c.course.slug}/${c.next.id}`} className="btn gold big">{c.done ? 'Davom ettirish' : 'Boshlash'}</Link>}<Link href={`/kabinet/kurslar/${c.course.slug}`} className="btn glass">Kurs dasturi</Link></div>
        <div className="track"><Weave percent={c.percent} seed={c.course.title} palette={c.school.palette} /><span className="num">{c.total} darsdan {c.done} tasi tugadi</span></div></div></section>
      : <section className="resume-big"><div className="say"><h2>{courses.length ? 'Hamma kursingiz tugagan' : 'Hali kursga yozilmagansiz'}</h2><p className="next">{courses.length ? 'Yangi kurs tanlang yoki tugatganlaringizni takrorlang.' : 'Bepul kurslar ham bor, ular darhol ochiladi.'}</p><div className="row"><Link href="/kurslar" className="btn gold big">Kurs tanlash</Link></div></div></section>}

    {courses.length > 0 && <dl className="figures card"><div><dt>Uzluksiz oʻqish</dt><dd>{streak} kun</dd><span className="delta">{streak ? 'Ertaga ham kelsangiz, oshadi' : 'Bugun bitta dars yetadi'}</span></div>
      <div><dt>Tugatgan darslar</dt><dd>{courses.reduce((n, x) => n + x.done, 0)}</dd><span className="delta">{courses.length} ta kursda</span></div>
      <div><dt>Oʻrtacha natija</dt><dd>{scores.length ? `${Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)}%` : 'Hali yoʻq'}</dd><Link href="/kabinet/natijalar" className="delta">Baholarimni koʻrish</Link></div>
      <div><dt>Sertifikatlar</dt><dd>{courses.filter(x => x.e.certificateCode).length}</dd><Link href="/kabinet/sertifikatlar" className="delta">Ochish</Link></div></dl>}

    {courses.length > 0 && <div className="cols">
      <div className="stack loose">
        <section className="card stack"><div className="row between"><h2>Hozir qiladigan ishlar</h2>{open.length > 4 && <Link href="/kabinet/topshiriqlar" className="link small">Hammasi: {open.length}</Link>}</div>
          {open.length ? <ul className="todo">{open.slice(0, 4).map(t => <TaskRow key={`${t.kind}${t.lessonId}`} t={t} />)}</ul> : <p className="mute">Ochiq test yoki topshiriq yoʻq. Keyingi darsga oʻting.</p>}</section>
        <section className="card stack"><div className="row between"><h2>Yarim yillik faollik</h2><span className="mute small">{[...activity.values()].reduce((a, b) => a + b, 0)} ta dars va test</span></div>
          <div className="scroll"><YearCloth activity={activity} today={today} seed={user.name} palette={color} /></div>
          <p className="mute small">Har katak bir kun. Koʻproq ish qilgan kun toʻqroq chiqadi.</p></section>
      </div>
      <div className="stack loose">
        <section className="card stack goal">
          <h2>{left <= 0 ? 'Haftalik maqsad bajarildi' : `Bu hafta yana ${left} kun`}</h2>
          <ol className="week">{week.map((d, i) => <li key={d.day} className={`${d.on ? 'on' : ''}${d.day === today ? ' now' : ''}`}><i style={d.on ? { backgroundImage: `url("${adrasUrl(color, user.name)}")`, backgroundPosition: `${i * 16}% 50%` } : undefined} /><span>{DAYS[i]}</span><span className="sr">{d.on ? 'oʻqilgan' : 'oʻqilmagan'}</span></li>)}</ol>
          <p>{streak > 1 ? <><strong>{streak} kun</strong> uzluksiz oʻqiyapsiz.</> : streak ? 'Bugungi kun hisobga olindi. Ertaga ham keling.' : 'Bugun bitta dars oʻtsangiz, zanjir boshlanadi.'}</p>
          <details><summary className="link small">Maqsad: haftasiga {user.weeklyGoal} kun</summary>
            <Form action={saveGoal} submit="Saqlash" button="btn sm" className="stack"><fieldset className="nums"><legend className="sr">Haftasiga necha kun</legend>{[1, 2, 3, 4, 5, 6, 7].map(n => <label key={n}><input type="radio" name="days" value={n} defaultChecked={n === user.weeklyGoal} /><span>{n}</span></label>)}</fieldset></Form></details>
        </section>
        {events.length > 0 && <section className="card stack"><div className="row between"><h2>Yaqin kunlar</h2><Link href="/kabinet/jadval" className="link small">Jadval</Link></div>
          <ul className="todo">{events.slice(0, 4).map((e, i) => <li key={i}><span className="date"><b>{day(e.at).split('-')[0]}</b>{day(e.at).split('-')[1]?.slice(0, 3)}</span><div className="grow"><Link href={e.href} className="main-link">{e.title}</Link><p className="mute small">{e.course}, {time(e.at)}</p></div></li>)}</ul></section>}
        {others.length > 0 && <section className="card stack"><div className="row between"><h2>Boshqa kurslarim</h2><Link href="/kabinet/kurslar" className="link small">Hammasi</Link></div>
          <ul className="todo">{others.slice(0, 4).map(x => <li key={x.e.id}><span className="mini"><Cover course fileId={x.course.coverId} seed={x.course.title} palette={x.school.palette} /></span><div className="grow stack tight"><Link href={`/kabinet/kurslar/${x.course.slug}`} className="main-link">{x.course.title}</Link><Weave percent={x.percent} seed={x.course.title} palette={x.school.palette} /></div>{x.percent === 100 ? <Icon name="award" /> : <span className="small num">{x.percent}%</span>}</li>)}</ul></section>}
      </div>
    </div>}
    {fresh.length > 0 && <section className="stack loose"><h2>Boshlash uchun</h2><div className="crows card">{fresh.map(x => <CourseRow key={x.id} c={x} />)}</div></section>}
  </>
}
