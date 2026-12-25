import Link from 'next/link'
import { copyCourse, deleteCourse, publishCourse } from '../../../actions'
import { Tabs } from '@/components/desk'
import { Head, SOURCES } from '@/components/desk-ui'
import { Copy, Form } from '@/components/form'
import { Icon } from '@/components/icons'
import { Menu, Modal } from '@/components/overlay'
import { deskCourse, origin } from '@/lib/desk'

export default async function CourseHub({ children, params }: LayoutProps<'/ustoz/kurslar/[id]'>) {
  const { id } = await params
  const { course: c } = await deskCourse(id)
  const live = c.status === 'published', base = `/ustoz/kurslar/${c.id}`, url = `${await origin()}/k/${c.slug}`
  return <>
    <Head back={{ href: '/ustoz/kurslar', label: 'Kurslar' }} title={<>{c.title} <span className={`tag ${live ? 'ok' : ''}`} style={{ verticalAlign: '.3em', fontFamily: 'var(--text)', letterSpacing: 0 }}>{live ? 'Sotuvda' : 'Qoralama'}</span></>}>
      <Link href={`/k/${c.slug}`} target="_blank" className="btn line sm"><Icon name="eye" size={18} />Koʻrish</Link>
      {live ? <Modal label="Ulashish" icon="link" className="btn sm" title="Kursni ulashish" hint="Har joyga oʻz havolasini qoʻying: qaysi biri koʻproq sotganini Statistikada koʻrasiz.">
        <ul className="todo">{['telegram', 'instagram', 'youtube', ''].map(s => <li key={s}><div className="grow"><strong>{s ? SOURCES[s] : 'Boshqa joy uchun'}</strong><p className="mute small" style={{ overflowWrap: 'anywhere' }}>{url}{s && `?manba=${s}`}</p></div><Copy text={`${url}${s && `?manba=${s}`}`}>Nusxalash</Copy></li>)}</ul></Modal>
        : <Form action={publishCourse.bind(null, c.id, true)} submit="Sotuvga chiqarish" button="btn sm" className="" />}
      <Menu label="Kurs amallari">
        <Form action={copyCourse.bind(null, c.id)} className="" button="" submit={<><Icon name="copy" size={18} />Nusxa olish</>} />
        {live ? <Form action={publishCourse.bind(null, c.id, false)} className="" button="" submit={<><Icon name="lock" size={18} />Sotuvdan olish</>} confirm="Kurs sotuvdan olinsinmi? Yangi oʻquvchilar uni sotib ololmaydi, yozilganlar oʻqishda davom etadi." />
          : <Form action={deleteCourse.bind(null, c.id)} className="" button="bad" submit={<><Icon name="trash" size={18} />Oʻchirish</>} confirm={`“${c.title}” oʻchirilsinmi? Kurs barcha darslari bilan butunlay oʻchadi.`} />}
      </Menu>
    </Head>
    <Tabs label="Kurs boʻlimlari" items={[
      { href: base, label: 'Dastur' }, { href: `${base}/sahifa`, label: 'Kurs sahifasi' }, { href: `${base}/narx`, label: 'Narx va kirish' },
      { href: `${base}/guruhlar`, label: 'Guruhlar' }, { href: `${base}/sharhlar`, label: 'Sharhlar' }, { href: `${base}/statistika`, label: 'Statistika' }]} />
    {children}
  </>
}
