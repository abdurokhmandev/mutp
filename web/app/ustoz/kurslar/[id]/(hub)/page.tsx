import type { Metadata } from 'next'
import Link from 'next/link'
import { addModule } from '../../../actions'
import { Form } from '@/components/form'
import { Icon } from '@/components/icons'
import { Modal } from '@/components/overlay'
import { Builder } from '@/components/teacher'
import { outline } from '@/lib/core/learning'
import { getDb } from '@/lib/db'
import { deskCourse } from '@/lib/desk'

export const metadata: Metadata = { title: 'Kurs dasturi' }

export default async function Program({ params }: PageProps<'/ustoz/kurslar/[id]'>) {
  const { course } = await deskCourse((await params).id)
  const plan = await outline(await getDb(), course.id)
  const total = plan.reduce((n, m) => n + m.lessons.length, 0)
  const all = plan.flatMap(m => m.lessons), minutes = all.reduce((n, l) => n + l.minutes, 0), ai = `/ustoz/ai?kurs=${course.id}`
  const lack = (label: string, n: number, href?: string) => <li><span>{label}</span>{n ? href ? <Link className="link num" href={href}>{n} ta</Link> : <strong className="num">{n} ta</strong> : <span className="tag ok">Hammasida bor</span>}</li>
  const add = <Modal label="Modul qoʻshish" icon="plus" className="btn line sm" title="Yangi modul" hint="Modul mavzuga oid darslarni birlashtiradi."><Form action={addModule.bind(null, course.id)} submit="Qoʻshish"><label className="field"><span>Modul nomi</span><input className="in" name="title" required maxLength={200} autoFocus /></label></Form></Modal>
  return <>
    {plan.length > 0 && <div className="row between"><p className="mute">{plan.length} ta modul, {total} ta dars{total > 1 && '. Tartibni sudrab yoki menyudan oʻzgartiring.'}</p>{add}</div>}
    {plan.length ? <div className="prog"><Builder courseId={course.id} initial={plan} />
      <aside>{total > 0 && <><h2>Kurs toʻliqmi</h2><ul className="lack"><li><span>Umumiy vaqti</span><strong className="num">{minutes ? `${Math.floor(minutes / 60) ? `${Math.floor(minutes / 60)} soat ` : ''}${minutes % 60 ? `${minutes % 60} daqiqa` : ''}` : 'Yozilmagan'}</strong></li>
        {lack('Videosiz darslar', all.filter(l => !l.video).length)}{lack('Konspektsiz', all.filter(l => !l.words).length, `${ai}&qism=darslar`)}{lack('Uy vazifasiz', all.filter(l => !l.task).length, `${ai}&qism=darslar`)}{lack('Testsiz', all.filter(l => !l.quiz).length, `${ai}&qism=darslar`)}
        {all.some(l => l.aiDraft) && <li><span>AI yozgan, koʻrilmagan</span><strong className="num">{all.filter(l => l.aiDraft).length} ta</strong></li>}</ul></>}
        <Link className="ai-call" href={`${ai}&qism=dastur`}><Icon name="spark" size={20} /><span><strong>AI yordamchi</strong><span>Mavzu, dars va uy vazifasini yozib beradi</span></span></Link></aside></div>
      : <div className="empty-prog"><Link href={`${ai}&qism=dastur`}><Icon name="spark" size={26} /><strong>AI bilan tuzish</strong><span>Mavzuni yozasiz, modul va darslar roʻyxatini beradi. Tuzatib, qoʻshasiz.</span></Link><div><Icon name="pen" size={26} /><strong>Oʻzim yozaman</strong><span>Modul oching, keyin ichiga darslarni qoʻshasiz.</span>{add}</div></div>}
  </>
}
