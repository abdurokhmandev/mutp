import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { addRecording, changeLive, removeLive, switchLive } from '../actions'
import { LiveFields } from '../form'
import { Avatar, Blank, Head } from '@/components/desk-ui'
import { Form } from '@/components/form'
import { LiveJoin, Present } from '@/components/live'
import { Modal } from '@/components/overlay'
import { requireDesk } from '@/lib/auth'
import { attendance } from '@/lib/core/lives'
import { getDb } from '@/lib/db'
import { UserError } from '@/lib/errors'
import { day, showPhone, time } from '@/lib/format'
import { lasts, liveHost, liveState } from '@/lib/live'

export const metadata: Metadata = { title: 'Jonli dars' }

export default async function LivePage({ params }: PageProps<'/ustoz/jonli/[id]'>) {
  const { school } = await requireDesk('works')
  const data = await attendance(await getDb(), school.id, Number((await params).id) || 0).catch(e => { if (e instanceof UserError) return null; throw e })
  if (!data) notFound()
  const { live: l, course, group, rows } = data, state = liveState(l), came = rows.filter(r => r.at).length
  return <>
    <Head back={{ href: state === 'over' ? '/ustoz/jonli?tur=otgan' : '/ustoz/jonli', label: 'Jonli darslar' }} title={l.title} hint={`${day(l.startsAt)}, ${time(l.startsAt)}, ${lasts(l.minutes)}. ${course.title}${group ? `, ${group}` : ''}`}>
      <Modal label="Oʻzgartirish" icon="pen" className="btn line sm" wide title="Darsni oʻzgartirish" hint="Vaqti oʻzgarsa, oʻquvchilarga xabar boradi."><Form action={changeLive.bind(null, l.id)} submit="Saqlash"><LiveFields live={l} /></Form></Modal>
      {state !== 'over' && <Form action={switchLive.bind(null, l.id, !l.cancelled)} submit={l.cancelled ? 'Qayta tiklash' : 'Darsni bekor qilish'} button="btn line sm" className="" confirm={l.cancelled ? undefined : 'Dars bekor qilinsinmi? Oʻquvchilarga xabar boradi.'} />}
    </Head>
    {l.cancelled && <p className="note warn">Dars bekor qilingan. Oʻquvchilar unga kira olmaydi.</p>}
    <div className="cols">
      <section className="card stack"><div className="row between"><h2>Davomat</h2><span className="num">{came} / {rows.length} keldi</span></div>
        <p className="mute small">“Darsga kirish” tugmasini bosgan oʻquvchi oʻzi belgilanadi. Boshqa yoʻl bilan kirganini qoʻlda belgilang.</p>
        {rows.length ? <ul className="todo">{rows.map(r => <li key={r.id}><Present live={l.id} enrollment={r.id} on={!!r.at}><span className="person"><Avatar name={r.name} /><span><strong>{r.name}</strong><br /><span className="mute small num">{r.at ? `${time(r.at)} da kirdi` : showPhone(r.phone)}</span></span></span></Present></li>)}</ul>
          : <Blank icon="people" title="Bu darsga oʻquvchi yoʻq">Kursga yoki shu guruhga yozilganlar shu yerda chiqadi.</Blank>}</section>
      <div className="stack loose">
        {!l.cancelled && state !== 'over' && <section className="card stack"><h2>{liveHost(l.url)}</h2><LiveJoin id={l.id} at={l.startsAt.toISOString()} minutes={l.minutes} now={new Date().toISOString()} staff /><p className="mute small">{l.url}</p></section>}
        <section className="card stack"><div className="stack tight"><h2>Dars yozuvi</h2><p className="mute small">Kelolmaganlar koʻradi. Qoʻshsangiz, hammaga xabar boradi.</p></div>
          <Form action={addRecording.bind(null, l.id)} submit="Saqlash" button="btn line sm"><label className="field"><span>Video havolasi</span><input className="in" name="recording" defaultValue={l.recording} maxLength={500} inputMode="url" placeholder="https://youtu.be/..." /></label></Form></section>
        {l.note && <section className="card stack"><h2>Tayyorgarlik</h2><p className="prose">{l.note}</p></section>}
        <Form action={removeLive.bind(null, l.id)} submit="Darsni oʻchirish" button="link small bad" className="" confirm="Dars oʻchirilsinmi? Davomati ham oʻchadi, oʻquvchilarga xabar bormaydi." />
      </div>
    </div>
  </>
}
