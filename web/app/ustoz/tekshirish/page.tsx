import type { Metadata } from 'next'
import Link from 'next/link'
import { approveOrder, gradeAttempt, rejectOrder } from '../actions'
import { addComment } from '@/app/actions'
import { Filters, Pick } from '@/components/desk'
import { Avatar, Blank, Head } from '@/components/desk-ui'
import { Form } from '@/components/form'
import { Icon } from '@/components/icons'
import { Modal } from '@/components/overlay'
import { requireDesk } from '@/lib/auth'
import { pendingAttempts } from '@/lib/core/learning'
import { schoolWorks } from '@/lib/core/works'
import { getDb } from '@/lib/db'
import { idParam, param, query, type Search } from '@/lib/desk'
import { ago, day, showPhone, som, time } from '@/lib/format'
import { openQuestions, queue, schoolCourses, schoolOrders } from '@/lib/queries'
import { isAudio, maxPoints, wordsIn, type Attach } from '@/lib/task'

export const metadata: Metadata = { title: 'Tekshirish' }

export default async function Review({ searchParams }: PageProps<'/ustoz/tekshirish'>) {
  const { school, can } = await requireDesk('works')
  const sp = await searchParams, asked = param(sp, 'tur')
  const q = await queue(school.id)
  const tabs = [can('sales') && ['cheklar', 'Cheklar', q.receipts], ['ishlar', 'Uy vazifalari', q.works], ['savollar', 'Savollar', q.questions]].filter(Boolean) as [string, string, number][]
  const tab = tabs.find(t => t[0] === asked)?.[0] ?? tabs[0][0]
  return <>
    <Head title="Tekshirish" hint="Sizdan javob kutayotgan hamma narsa shu yerda" />
    <nav className="tabs" aria-label="Turi">{tabs.map(([key, label, n]) => <Link key={key} href={`?tur=${key}`} aria-current={key === tab ? 'page' : undefined}>{label}{n > 0 && <span className="count">{n}</span>}</Link>)}</nav>
    {tab === 'cheklar' ? <Receipts schoolId={school.id} /> : tab === 'ishlar' ? <Works schoolId={school.id} sp={sp} /> : <Questions schoolId={school.id} />}
  </>
}

async function Receipts({ schoolId }: { schoolId: number }) {
  const rows = (await schoolOrders(schoolId, { status: 'pending' })).reverse()
  if (!rows.length) return <div className="card"><Blank icon="wallet" title="Tekshiriladigan chek yoʻq" action={<Link href="/ustoz/sotuvlar" className="btn line sm">Oldingi sotuvlar</Link>}>Oʻquvchi toʻlov chekini yuborganda shu yerda chiqadi.</Blank></div>
  return <><p className="note warn">Tasdiqlashdan oldin pul kartangizga tushganini bank ilovangizda koʻring. Chek rasmi dalil emas.</p>
    <ul className="card flush">{rows.map(({ order: o, title, student, phone, mime, promo }) => <li key={o.id} className="receipt">
      <a className="thumb" href={`/f/${o.receiptId}`} target="_blank" rel="noopener" aria-label={`${student} yuborgan chekni ochish`}>{mime?.startsWith('image/') ? <img src={`/f/${o.receiptId}`} alt="" /> : 'PDF'}</a>
      <div className="stack tight"><p className="row" style={{ gap: '2px 14px' }}><span className="price">{som(o.amount)}</span><strong>{student}</strong>{o.parts > 1 && <span className="tag brand">{o.part}/{o.parts}-qism</span>}{promo && <span className="tag">{promo}: −{som(o.discount)}</span>}</p>
        <p className="small mute">{title}, “{o.tariffName}”. {day(o.createdAt)}, {time(o.createdAt)}. <a href={`tel:+${phone}`}>{showPhone(phone)}</a></p></div>
      <div className="row"><Form action={approveOrder.bind(null, o.id)} submit="Tasdiqlash" button="btn sm" confirm={`${som(o.amount)} kartangizga tushganini koʻrdingizmi? Tasdiqlasangiz, ${o.part > 1 ? 'kirish muddati uzayadi' : 'kurs darhol ochiladi'}.`} />
        <Modal label="Rad etish" className="btn line sm" title="Chekni rad etish" hint={`${student}, ${som(o.amount)}`}><Form action={rejectOrder.bind(null, o.id)} submit="Chekni rad etish">
          <label className="field"><span>Sababi</span><textarea className="in" name="reason" required maxLength={200} placeholder="Masalan: summa 50 000 soʻmga kam" /><small className="small">Oʻquvchi shu matnni koʻradi va chekni qayta yubora oladi</small></label></Form></Modal></div>
    </li>)}</ul></>
}

const HOLAT = { sent: 'Tekshirish kerak', returned: 'Tuzatmoqda', accepted: 'Qabul qilingan' } as const
const WAIT = 2 * 86400_000 // shundan ko'p kutgan ish ajralib turadi
const what = (r: { text: string; link: string; files: Attach[] }) => [r.text && `${wordsIn(r.text)} soʻz`, r.files.filter(isAudio).length && `${r.files.filter(isAudio).length} ta ovoz`, r.files.filter(f => !isAudio(f)).length && `${r.files.filter(f => !isAudio(f)).length} ta fayl`, r.link && 'havola'].filter(Boolean).join(', ')

async function Works({ schoolId, sp }: { schoolId: number; sp: Search }) {
  const raw = param(sp, 'holat'), status = raw === 'returned' || raw === 'accepted' ? raw : 'sent', courseId = idParam(sp, 'kurs'), q = param(sp, 'q')
  const [rows, courses, old] = await Promise.all([schoolWorks(await getDb(), schoolId, { status, courseId, q }), schoolCourses(schoolId, true), status === 'sent' && !q && !courseId ? pendingAttempts(await getDb(), schoolId) : []])
  return <>
    <Filters action="/ustoz/tekshirish"><input type="hidden" name="tur" value="ishlar" />{status !== 'sent' && <input type="hidden" name="holat" value={status} />}
      <nav className="seg" aria-label="Holati">{Object.entries(HOLAT).map(([k, l]) => <Link key={k} href={query({ ...sp, tur: 'ishlar' }, { holat: k === 'sent' ? '' : k })} replace scroll={false} aria-current={k === status ? 'true' : undefined}>{l}</Link>)}</nav>
      <input className="in" type="search" name="q" defaultValue={q} placeholder="Oʻquvchi yoki dars" aria-label="Oʻquvchi yoki dars" />
      <Pick name="kurs" value={param(sp, 'kurs')} all="Hamma kurslar" options={courses.map(c => [c.id, c.title])} /></Filters>
    {rows.length > 0 ? <ul className="card flush wlist">{rows.map(r => { const sum = Object.values(r.points).reduce((x, y) => x + y, 0)
      return <li key={r.id}><Link href={`/ustoz/tekshirish/${r.id}`}><Avatar name={r.student} />
        <span className="grow stack tight"><strong>{r.student}</strong><span className="small">{r.lesson}</span><span className="mute small">{r.course}{r.group && `, ${r.group}`}. {what(r)}</span></span>
        <span className="wl-end">{r.n > 1 && <span className="tag">{r.n}-nusxa</span>}{r.late && <span className="tag bad">Kechikkan</span>}
          {status === 'accepted' ? <strong className="num">{sum}/{maxPoints(r.criteria)}</strong> : r.sentAt && <span className={`small ${status === 'sent' && Date.now() - r.sentAt.getTime() > WAIT ? 'verdict bad' : 'mute'}`}>{ago(r.sentAt)}</span>}</span></Link></li> })}</ul>
      : !old.length && <div className="card"><Blank icon="quiz" title={q || courseId ? 'Mos ish topilmadi' : status === 'sent' ? 'Hammasi tekshirilgan' : 'Bu yerda hali ish yoʻq'}>{status === 'sent' && !q && !courseId ? 'Oʻquvchi uy vazifasini yuborganda shu yerda navbatga turadi.' : undefined}</Blank></div>}
    {old.length > 0 && <><h2 style={{ fontSize: '1.2rem' }}>Testdagi yozma javoblar</h2><Written rows={old} /></>}
  </>
}

function Written({ rows }: { rows: Awaited<ReturnType<typeof pendingAttempts>> }) {
  return rows.map(({ attempt: a, student, lesson, course }) => <Form key={a.id} action={gradeAttempt.bind(null, a.id, a.longAnswers.map(x => x.id))} submit="Bahoni yuborish" className="card stack">
    <div className="person"><Avatar name={student} /><div><strong>{student}</strong><p className="mute small">{course}, {lesson}. {day(a.createdAt)}, {time(a.createdAt)}</p></div></div>
    {a.longAnswers.map(x => <fieldset key={x.id} className="stack" style={{ gap: 10 }}><legend style={{ marginBottom: 8, fontWeight: 500, whiteSpace: 'pre-line' }}>{x.question}</legend>
      {x.file ? <a className="filelink" href={`/f/${x.file.id}`} target="_blank" rel="noopener"><span className="row"><Icon name="file" />{x.file.name}</span><span className="mute">Ochish</span></a> : <p className="quote">{x.answer}</p>}
      <div className="row" style={{ gap: 24 }}><label className="check"><input type="radio" name={`m-${x.id}`} value="ha" required /><span>Qabul qilindi</span></label><label className="check"><input type="radio" name={`m-${x.id}`} value="yoq" required /><span>Qayta ishlash kerak</span></label></div></fieldset>)}
    <label className="field"><span>Izoh</span><textarea className="in" name="comment" maxLength={1000} style={{ minHeight: 70 }} placeholder="Nima yaxshi chiqqan, nimani tuzatish kerak" /></label>
  </Form>)
}

async function Questions({ schoolId }: { schoolId: number }) {
  const rows = await openQuestions(schoolId)
  if (!rows.length) return <div className="card"><Blank icon="text" title="Javobsiz savol yoʻq">Oʻquvchilar dars ostida yozgan savollar shu yerda yigʻiladi.</Blank></div>
  return rows.map(c => <article key={c.id} className="card stack">
    <div className="person"><Avatar name={c.author} /><div><strong>{c.author}</strong><p className="mute small"><Link href={`/oqish/${c.slug}/${c.lessonId}#savollar`}>{c.course}, {c.lesson}</Link>. {day(c.createdAt)}, {time(c.createdAt)}</p></div></div>
    <p className="quote">{c.text}</p>
    <Form action={addComment.bind(null, c.lessonId, c.id)} submit="Javob berish" button="btn sm"><textarea className="in" name="text" required aria-label={`${c.author}ga javob`} placeholder="Javobingiz" style={{ minHeight: 70 }} /></Form>
  </article>)
}
