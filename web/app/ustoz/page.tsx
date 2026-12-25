import Link from 'next/link'
import { Bars } from '@/components/charts'
import { Avatar, Blank, Delta, toBars } from '@/components/desk-ui'
import { Copy } from '@/components/form'
import { Icon, Stars } from '@/components/icons'
import { Cover } from '@/components/ui'
import { LiveJoin } from '@/components/live'
import { requireDesk } from '@/lib/auth'
import { chatList } from '@/lib/core/chat'
import { schoolPlans } from '@/lib/core/commerce'
import { newLeads } from '@/lib/core/leads'
import { schoolLives } from '@/lib/core/lives'
import { revenueByDay, totals } from '@/lib/core/stats'
import { getDb } from '@/lib/db'
import { origin } from '@/lib/desk'
import { ago, som, tashkent, day, time } from '@/lib/format'
import { queue, recentActivity, schoolCourses, schoolStudents } from '@/lib/queries'

const money = (n: number) => n ? som(n) : '0 soʻm'

export default async function Today() {
  const { user, school, role, can } = await requireDesk()
  const db = await getDb(), scope = { schoolId: school.id }
  const [q, courses, students, sum, byDay, host, feed] = await Promise.all([
    queue(school.id), schoolCourses(school.id, true), schoolStudents(school.id), totals(db, scope, 30), can('sales') ? revenueByDay(db, scope, 30) : [], origin(), recentActivity(school.id, can('sales'))])
  const now = new Date(), [ahead, chats, plans, leads] = await Promise.all([schoolLives(db, school.id, false, 6), chatList(db, user, school.id), can('sales') ? schoolPlans(db, school.id) : [], can('sales') ? newLeads(db, school.id) : 0])
  const live = ahead.find(l => !l.live.cancelled && l.live.startsAt.getTime() - now.getTime() < 36 * 3600_000), unread = chats.filter(c => c.unread).length, late = plans.filter(p => p.dueAt && p.dueAt < now && !p.waiting).length
  const hour = tashkent(new Date()).getUTCHours()
  const hello = hour < 11 ? 'Xayrli tong' : hour < 18 ? 'Assalomu alaykum' : 'Xayrli kech'
  const url = `${host}/u/${school.handle}`
  const first = courses.at(-1)
  const steps = [
    { done: courses.length > 0, text: 'Kurs yarating', hint: 'Nomini yozsangiz bas, qolganini keyin toʻldirasiz', href: '/ustoz/kurslar' },
    { done: courses.some(c => c.lessons > 0), text: 'Birinchi darsni qoʻshing', hint: 'Video, matn, fayl yoki test', href: first ? `/ustoz/kurslar/${first.id}` : '/ustoz/kurslar' },
    { done: courses.some(c => c.price !== null), text: 'Narxni belgilang', hint: 'Bepul ham boʻlishi mumkin', href: first ? `/ustoz/kurslar/${first.id}/narx` : '/ustoz/kurslar' },
    { done: !!school.cardNumber, text: 'Toʻlov kartangizni kiriting', hint: 'Oʻquvchi pulni shu kartaga oʻtkazadi', href: '/ustoz/maktab/tolov' },
    { done: school.approved, text: 'Maktab tasdiqlanadi', hint: 'Buni Ustozxona jamoasi qiladi', href: null },
    { done: courses.some(c => c.status === 'published'), text: 'Kursni sotuvga chiqaring', hint: 'Shundan keyin havolani ulashasiz', href: first ? `/ustoz/kurslar/${first.id}` : '/ustoz/kurslar' },
  ]
  const left = role === 'owner' ? steps.filter(s => !s.done).length : 0
  const work = [
    can('sales') && { n: q.receipts, text: 'chek tasdiqlashni kutmoqda', icon: 'wallet' as const, href: '/ustoz/tekshirish' },
    { n: q.works, text: 'topshiriq bahoni kutmoqda', icon: 'quiz' as const, href: '/ustoz/tekshirish?tur=ishlar' },
    { n: q.questions, text: 'savolga javob berilmagan', icon: 'text' as const, href: '/ustoz/tekshirish?tur=savollar' },
    { n: unread, text: 'suhbatda oʻqilmagan xabar bor', icon: 'chat' as const, href: '/ustoz/suhbat' },
    { n: leads, text: 'ariza qoʻngʻirogʻingizni kutmoqda', icon: 'funnel' as const, href: '/ustoz/arizalar' },
    { n: late, text: 'oʻquvchining keyingi toʻlovi kechikdi', icon: 'clock' as const, href: '/ustoz/sotuvlar/bolib' },
  ].filter(w => w !== false).filter(w => w.n > 0)
  const review = q.works + q.questions + (can('sales') ? q.receipts : 0), wait = work.reduce((n, w) => n + w.n, 0), best = [...courses].sort((a, b) => b.students - a.students).slice(0, 5)
  const quick = [{ href: '/ustoz/tekshirish', icon: 'inbox' as const, label: 'Ishlarni tekshirish', n: review }, can('content') && { href: '/ustoz/kurslar', icon: 'book' as const, label: 'Kurslar', n: 0 }, { href: '/ustoz/jonli', icon: 'live' as const, label: 'Jonli darslar', n: 0 }, can('content') && { href: '/ustoz/ai', icon: 'spark' as const, label: 'AI bilan dars yozish', n: 0 }, can('news') && { href: '/ustoz/xabarlar', icon: 'send' as const, label: 'Xabar yuborish', n: 0 }].filter(x => !!x)
  const stalled = students.filter(s => s.state === 'stalled')
  return <>
    <header className="hello"><p>{day(new Date())}</p><h1>{hello}, {user.name.split(' ')[0]}</h1>
      <p className="lead">{wait ? `Bugun ${wait} ta ish javobingizni kutmoqda.` : courses.length ? 'Kutib turgan ish yoʻq.' : 'Birinchi kursingizni yaratishdan boshlang.'}</p>
      <nav className="quick" aria-label="Tez ishlar">{quick.map(q => <Link key={q.href} href={q.href}><Icon name={q.icon} />{q.label}{q.n > 0 && <span className="count">{q.n}</span>}</Link>)}</nav></header>

    {left > 0 && <section className="card stack">
      <div className="row between"><h2>Maktabni ishga tushirish</h2><span className="mute small">{steps.length} qadamdan {steps.length - left} tasi tayyor</span></div>
      <ol className="todo">{steps.map(s => <li key={s.text}><span className={`ring${s.done ? ' on' : ''}`}>{s.done && <Icon name="check" size={14} />}</span>
        <div className="grow"><p className={s.done ? 'mute' : ''}><strong>{s.text}</strong></p>{!s.done && <p className="mute small">{s.hint}</p>}</div>
        {!s.done && (s.href ? <Link href={s.href} className="btn line sm">Ochish</Link> : <span className="tag warn">Kutilmoqda</span>)}</li>)}</ol>
    </section>}

    {live && <section className="live-next slim"><div className="live-date"><b>{time(live.live.startsAt)}</b><span>{day(live.live.startsAt)}</span></div><div className="grow stack tight"><p>Jonli dars, {live.course}</p><h2><Link href={`/ustoz/jonli/${live.live.id}`}>{live.live.title}</Link></h2></div>
      <LiveJoin id={live.live.id} at={live.live.startsAt.toISOString()} minutes={live.live.minutes} now={now.toISOString()} big staff /></section>}

    {can('sales') && <section className="card stack"><div className="row between"><h2>Oxirgi 30 kun</h2><Link href="/ustoz/statistika" className="link small">Toʻliq statistika</Link></div>
      <dl className="figures"><div><dt>Tushum</dt><dd>{money(sum.amount)}</dd><Delta now={sum.amount} before={sum.amountPrev} days={30} /></div>
        <div><dt>Sotuvlar</dt><dd>{sum.sales}</dd><Delta now={sum.sales} before={sum.salesPrev} days={30} /></div>
        <div><dt>Yangi oʻquvchi</dt><dd>{sum.joined}</dd><Delta now={sum.joined} before={sum.joinedPrev} days={30} /></div>
        <div><dt>Jami oʻquvchi</dt><dd>{sum.students}</dd><span className="delta">{sum.active} tasi shu oyda kirgan</span></div></dl>
      <Bars data={toBars(byDay)} title="30 kunlik tushum" money /></section>}

    <div className="cols">
      <div className="stack loose">
        <section className="card stack"><h2>Sizni kutayotgan ishlar</h2>
          {work.length ? <ul className="jobs">{work.map(w => <li key={w.text}><Link href={w.href}><b>{w.n}</b><span>{w.text}</span><Icon name={w.icon} size={22} /></Link></li>)}</ul>
            : <p className="mute">Hammasi tekshirilgan. Yangi {can('sales') ? 'chek, topshiriq' : 'topshiriq'} yoki savol kelsa shu yerda chiqadi.</p>}
        </section>
        <section className="card stack"><h2>Maktabda nima boʻldi</h2>
          {feed.length ? <ol className="feed">{feed.map((x, i) => <li key={i} className={x.kind}><Avatar name={x.name} /><div className="grow"><p><Link href={x.href} className="main-link">{x.name}</Link> {x.kind === 'sold' ? 'kursni sotib oldi' : x.kind === 'joined' ? 'kursga yozildi' : x.kind === 'done' ? 'kursni tugatdi' : 'sharh qoldirdi'}</p><p className="mute small">{x.course}, {ago(x.at)}</p></div>
            {x.kind === 'sold' ? <strong className="num gain">+{som(x.amount)}</strong> : x.kind === 'said' ? <Stars value={x.rating} /> : <span className="dot"><Icon name={x.kind === 'done' ? 'award' : 'plus'} size={18} /></span>}</li>)}</ol>
            : <p className="mute">Birinchi oʻquvchi yozilganda, shu yerda koʻrinadi.</p>}</section>
      </div>
      <div className="stack loose">
        {best.length > 0 && <section className="card stack"><div className="row between"><h2>Kurslarim</h2><Link href="/ustoz/kurslar" className="link small">Hammasi</Link></div>
          <ul className="todo">{best.map(c => <li key={c.id}><span className="mini"><Cover course fileId={c.coverId} seed={c.title} palette={c.palette} /></span><div className="grow"><Link href={can('content') ? `/ustoz/kurslar/${c.id}` : `/k/${c.slug}`} className="main-link">{c.title}</Link><p className="mute small">{c.lessons} ta dars{c.status === 'draft' && ', qoralama'}</p></div><span className="num nowrap">{c.students} kishi</span></li>)}</ul></section>}
        {school.approved && <section className="card stack share"><h2>Maktab havolasini ulashing</h2><p className="addr">{url.replace(/^https?:\/\//, '')}</p><div className="row"><Copy text={url} className="btn sm">Nusxalash</Copy><a className="btn line sm" href={`https://t.me/share/url?url=${encodeURIComponent(`${url}?manba=telegram`)}`} target="_blank" rel="noopener">Telegramda ulashish</a></div></section>}
        <section className="card stack"><div className="stack tight"><h2>Eslatib qoʻyish kerak</h2><p className="mute small">Bir haftadan beri dars ochmaganlar</p></div>
          {stalled.length ? <><ul className="todo">{stalled.slice(0, 5).map(s => <li key={s.id}><Avatar name={s.name} /><div className="grow"><Link href={`/ustoz/oquvchilar/${s.id}`} className="main-link">{s.name}</Link><p className="mute small">{s.title}, {s.percent}%</p></div></li>)}</ul>
            <Link href={can('news') ? '/ustoz/xabarlar?kimga=stalled' : '/ustoz/oquvchilar?holat=stalled'} className="btn line sm">{can('news') ? `${stalled.length} kishiga xabar yozish` : 'Hammasini koʻrish'}</Link></>
            : <p className="mute">Toʻxtab qolgan oʻquvchi yoʻq.</p>}
        </section>
      </div>
    </div>
    {!can('sales') && !students.length && <div className="card"><Blank icon="people" title="Hali oʻquvchi yoʻq" /></div>}
  </>
}
