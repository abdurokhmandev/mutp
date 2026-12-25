import Link from 'next/link'
import { writeToSchool } from '@/app/suhbat'
import { ChatPage } from '@/components/chat-page'
import { Form } from '@/components/form'
import { Modal } from '@/components/overlay'
import { Cover } from '@/components/ui'
import { myOverview } from '@/lib/cabinet'
import { rulesOf } from '@/lib/site'

export async function MyChat({ id }: { id?: number }) {
  const { user, courses } = await myOverview(id && id > 0 ? `/kabinet/suhbat/${id}` : '/kabinet/suhbat')
  const schools = [...new Map(courses.filter(c => rulesOf(c.school).chat).map(c => [c.school.id, c.school])).values()]
  const list = <ul className="picks">{schools.map(s => <li key={s.id}><Form action={writeToSchool.bind(null, s.id)} submit={<span className="person"><span className="face"><Cover fileId={s.logoId} seed={s.name} palette={s.palette} /></span><strong>{s.name}</strong></span>} button="pick" className="" /></li>)}</ul>
  return <ChatPage side="kabinet" user={user} schoolId={null} id={id}
    start={schools.length > 0 && <Modal label="Yozish" icon="pen" className="btn sm" title="Qaysi maktabga yozasiz?">{list}</Modal>}
    empty={schools.length ? <><p>Dars, uy vazifasi yoki toʻlov boʻyicha ustozga yozing.</p>{list}</> : <><p>Kursga yozilganingizdan keyin ustozingiz bilan shu yerda gaplashasiz.</p><Link href="/kurslar" className="btn sm">Kurs tanlash</Link></>}
    about={async r => { const c = courses.find(c => c.course.id === r.chat.courseId)
      return r.chat.studentId ? { title: r.school.name, hint: <Link href={`/u/${r.school.handle}`}>Maktab sahifasi</Link> }
        : { title: r.group ?? r.course!, hint: c ? <Link href={`/kabinet/kurslar/${c.course.slug}`}>{r.group ? r.course : 'Kurs dasturi'}</Link> : r.school.name } }} />
}
