import type { Metadata } from 'next'
import Link from 'next/link'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { after } from 'next/server'
import { Avatar } from '@/components/desk-ui'
import { writeToSchool } from '@/app/suhbat'
import { Copy, Form } from '@/components/form'
import { Icon, Stars, type IconName } from '@/components/icons'
import { AskForm } from '@/components/leads'
import { ReviewForm } from '@/components/review-form'
import { Silk } from '@/components/silk'
import { Book, Cover, Footer, Header, tint } from '@/components/ui'
import { currentUser, myDesks } from '@/lib/auth'
import { cleanSource, openPlan } from '@/lib/core/commerce'
import { outline } from '@/lib/core/learning'
import { isActive, mayReview } from '@/lib/core/people'
import { countView, rating } from '@/lib/core/stats'
import { getDb } from '@/lib/db'
import { origin, param, type Search } from '@/lib/desk'
import { sumParts } from '@/lib/parts'
import { rulesOf } from '@/lib/site'
import { dayYear, showPhone, som } from '@/lib/format'
import { courseBySlug, courseGroups, courseReviews, courseTariffs, doneBy, enrollmentOf } from '@/lib/queries'

const SITES: [RegExp, string][] = [[/(^|\.)(t\.me|telegram\.org)$/, 'telegram'], [/(^|\.)instagram\.com$/, 'instagram'], [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'], [/(^|\.)google\.[a-z.]+$/, 'google'], [/(^|\.)(facebook\.com|fb\.me)$/, 'facebook']]
/** Havoladagi belgi ustun, bo'lmasa qaysi saytdan kelgani. */
function sourceOf(sp: Search, h: Headers) {
  const tagged = cleanSource(param(sp, 'manba') || param(sp, 'utm_source'))
  if (tagged) return tagged
  const ref = URL.parse(h.get('referer') ?? '')
  if (!ref) return ''
  if (ref.host === h.get('host')) return ref.pathname === '/' || ref.pathname === '/kurslar' ? 'katalog' : ''
  return SITES.find(([re]) => re.test(ref.hostname))?.[1] ?? ''
}
const BOT = /bot|crawl|spider|preview|facebookexternalhit|curl|wget/i

export async function generateMetadata({ params }: PageProps<'/k/[slug]'>): Promise<Metadata> {
  const row = await courseBySlug((await params).slug)
  return row ? { title: row.course.title, description: row.course.summary || undefined, robots: row.course.unlisted ? 'noindex' : undefined } : {}
}

export default async function CoursePage({ params, searchParams }: PageProps<'/k/[slug]'>) {
  const { slug } = await params
  const row = await courseBySlug(slug)
  const user = await currentUser()
  if (!row) notFound()
  const { course: c, school: s, owner } = row, rules = rulesOf(s)
  const isStaff = (await myDesks()).some(d => d.school.id === s.id)
  const mine = user ? await enrollmentOf(user.id, c.id) : null
  if ((c.status !== 'published' || !s.approved) && !isStaff && !mine) notFound()
  const db = await getDb(), h = await headers(), source = sourceOf(await searchParams, h)
  const [plan, tariffs, score, reviews, groups, done, site] = await Promise.all([outline(db, c.id), courseTariffs(c.id), rating(db, c.id), courseReviews(c.id, 30), courseGroups(c.id), mine ? doneBy(mine.id) : 0, origin()])
  if (!isStaff && !mine && !h.has('next-router-prefetch') && !BOT.test(h.get('user-agent') ?? 'bot')) after(() => countView(db, c.id, source))
  const owes = mine && !isActive(mine) ? await openPlan(db, c.id, mine.studentId) : null
  const group = groups.filter(g => g.open && g.startsAt > new Date()).at(-1)
  const videos = plan.reduce((n, m) => n + m.lessons.filter(l => l.video).length, 0), tests = plan.reduce((n, m) => n + m.lessons.filter(l => l.quiz).length, 0), homework = plan.reduce((n, m) => n + m.lessons.filter(l => l.task).length, 0), minutes = plan.reduce((n, m) => n + m.lessons.reduce((k, l) => k + l.minutes, 0), 0)
  const days = [...new Set(tariffs.map(t => t.accessDays))]
  const includes = ([videos && ['play', `${videos} ta video dars`], tests && ['quiz', `${tests} ta test`], homework && ['pen', `${homework} ta uy vazifasi, ustoz tekshiradi`], minutes >= 60 && ['clock', `Taxminan ${Math.round(minutes / 60)} soatlik darslar`], ['award', 'Yakunida sertifikat'],
    tariffs.length && days.length === 1 && ['clock', days[0] ? `${days[0]} kun ochiq turadi` : 'Muddatsiz kirish'], ['phone', 'Telefonda ham, kompyuterda ham'],
    group && ['calendar', `“${group.name}” ${dayYear(group.startsAt)} kuni boshlanadi`]] as (false | 0 | [IconName, string])[]).filter(x => !!x)
  const my = mine && reviews.find(x => x.r.enrollmentId === mine.id)?.r
  const url = `${site}/k/${slug}`
  const total = plan.reduce((n, m) => n + m.lessons.length, 0)
  return <>
    <main className="course-page" style={tint(s.palette)}>
      <Header over />
      <div className="band"><Silk mode="field" seed={c.title} palette={s.palette} /></div>
      <div className="stack intro">
          <Link href={`/u/${s.handle}`} className="from"><span className="cloth"><Cover fileId={s.logoId} seed={s.name} palette={s.palette} /></span>{s.name}</Link>
          <h1>{c.title}</h1>
          {c.summary && <p className="lead">{c.summary}</p>}
          <div className="row small"><span className="tag">{total} ta dars</span>{c.level && <span className="tag">{c.level}</span>}{c.category && <span className="tag">{c.category}</span>}
            {rules.reviews && score.n > 0 && <a href="#sharhlar" className="row" style={{ gap: 6 }}><Stars value={score.avg} /><strong>{score.avg.toFixed(1)}</strong><span>{score.n} ta sharh</span></a>}</div>
        </div>
      <aside className="buy">
        <div className="opens" data-tilt><Book cover={c.coverId} title={c.title} palette={s.palette} inside={plan.flatMap(m => m.lessons.map(l => l.title))} /></div>
        <div className="body">
          {mine && isActive(mine) ? <><p><strong>Bu kurs sizda bor.</strong></p><Link className="btn wide" href={`/oqish/${slug}`}>Darsga oʻtish</Link></>
            : isStaff ? <><p className="mute">Bu maktabingiz kursi. Oʻquvchilar bu yerda tariflarni koʻradi.</p><Link className="btn wide" href={`/ustoz/kurslar/${c.id}`}>Kursni tahrirlash</Link></>
              : owes ? <><p className="price big">{som(owes.next)}</p><p>{owes.paid + 1}-toʻlov vaqti keldi. Toʻlasangiz, toʻxtagan joydan davom etasiz.</p><Link href={`/k/${c.slug}/olish`} className="btn big wide">Keyingi qismni toʻlash</Link></>
              : tariffs.length ? (
                <form action={`/k/${slug}/olish`} className="stack">
                  {mine && <p className="note warn">Kirish muddatingiz {dayYear(mine.expiresAt!)} kuni tugagan.</p>}
                  {source && <input type="hidden" name="manba" value={source} />}
                  {tariffs.length === 1 ? <>
                    <div className="row" style={{ alignItems: 'baseline' }}><span className="price big">{som(tariffs[0].price)}</span>{tariffs[0].oldPrice && <span className="old num">{som(tariffs[0].oldPrice)}</span>}</div>
                    {tariffs[0].parts > 1 && <p className="split">yoki {tariffs[0].parts} qismga boʻlib, {som(sumParts(tariffs[0].price, tariffs[0].parts, 0, 1))}dan</p>}
                    {tariffs[0].description && <p className="mute">{tariffs[0].description}</p>}
                    <input type="hidden" name="tarif" value={tariffs[0].id} />
                  </> : <fieldset><legend className="sr">Tarifni tanlang</legend>{tariffs.map((t, i) => (
                    <label key={t.id} className="tariff"><input type="radio" name="tarif" value={t.id} defaultChecked={i === 0} />
                      <span className="stack tight"><span className="row between"><strong>{t.name}</strong><span className="price">{som(t.price)}</span></span>
                        {t.oldPrice && <span className="old small num">{som(t.oldPrice)}</span>}
                        {t.parts > 1 && <span className="small split">yoki {t.parts} qismga boʻlib, {som(sumParts(t.price, t.parts, 0, 1))}dan</span>}{t.description && <span className="mute small">{t.description}</span>}
                        {days.length > 1 && <span className="mute small">{t.accessDays ? `${t.accessDays} kun ochiq turadi` : 'Muddatsiz ochiq'}</span>}</span>
                    </label>))}</fieldset>}
                  <button className="btn big wide">{tariffs.every(t => t.price === 0) ? 'Bepul boshlash' : 'Kursni olish'}</button>
                </form>) : <p className="mute">Narx hali belgilanmagan.</p>}
          {!isStaff && !mine && rules.leads && c.status === 'published' && <AskForm courseId={c.id} title={c.title} source={source} name={user?.name} phone={user ? showPhone(user.phone) : undefined} />}
          {mine && !isStaff && rules.chat && <Form action={writeToSchool.bind(null, s.id)} submit="Ustozga yozish" button="btn line wide" className="" />}
          <ul className="includes">{includes.map(([icon, text]) => <li key={text}><Icon name={icon} size={18} />{text}</li>)}</ul>
          <div className="row small"><a className="link" href={`https://t.me/share/url?url=${encodeURIComponent(`${url}?manba=telegram`)}&text=${encodeURIComponent(c.title)}`} target="_blank" rel="noopener">Telegramda ulashish</a><Copy text={url} className="link">Havolani nusxalash</Copy></div>
        </div>
      </aside>
      <div className="details">
        {c.outcomes.length > 0 && <section className="stack gains"><h2>Kurs oxirida nimalarni bilasiz</h2><ul>{c.outcomes.map(o => <li key={o}><span><Icon name="check" size={18} /></span>{o}</li>)}</ul></section>}
        {plan.length > 0 && <section className="stack"><h2>Dasturi</h2>
          <ol className="plan">{plan.map((m, i) => (
            <li key={m.id}><div className="stack tight"><h3>{m.title}</h3><p className="mute small">{i + 1}-modul, {m.lessons.length} ta dars</p></div>
              <ol>{m.lessons.map(l => <li key={l.id}><span className={`type ${l.quiz || l.task ? 'quiz' : l.video ? '' : 'file'}`} aria-hidden><Icon name={l.task ? 'pen' : l.quiz ? 'quiz' : l.video ? 'play' : 'text'} size={16} /></span><span className="grow">{l.title}</span>{l.minutes > 0 && <span className="mute small nowrap">{l.minutes} daqiqa</span>}{l.freePreview && <Link className="link small" href={`/oqish/${slug}/${l.id}`}>Bepul koʻrish</Link>}</li>)}</ol>
            </li>))}
          </ol></section>}
        {c.description && <section className="stack"><h2>Batafsil</h2><p className="prose">{c.description}</p></section>}
        <section className="tutor"><Avatar name={owner} big /><div className="stack tight"><h2>{owner}</h2><p>{s.name} maktabi ustozi</p>{s.about && <p className="prose">{s.about}</p>}<div className="row"><Link href={`/u/${s.handle}`} className="btn glass sm">Maktabga kirish</Link>{s.telegram && <a href={`https://t.me/${s.telegram}`} target="_blank" rel="noopener" className="btn glass sm">Telegram kanali</a>}</div></div></section>
        {rules.reviews && (reviews.length > 0 || (mine && mayReview(done, total))) && <section className="stack" id="sharhlar"><h2>Sharhlar</h2>
          {mine && mayReview(done, total) && <ReviewForm courseId={c.id} initial={my ? { rating: my.rating, text: my.text } : undefined} />}
          <div>{reviews.map(({ r, name }) => <article key={r.enrollmentId} className="review">
            <div className="person"><Avatar name={name} /><div><strong>{name}</strong><p className="row small" style={{ gap: 8 }}><Stars value={r.rating} /><span className="mute">{dayYear(r.createdAt)}</span></p></div></div>
            {r.text && <p style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{r.text}</p>}
            {r.reply && <div className="quote"><strong>{s.name}</strong>{'\n'}{r.reply}</div>}</article>)}</div></section>}
      </div>
    </main>
    <Footer />
  </>
}
