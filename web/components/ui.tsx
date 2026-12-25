import Link from 'next/link'
import { currentUser, myDesk } from '@/lib/auth'
import { bellItems } from '@/lib/queries'
import { Bell } from './desk'
import { Mark } from './mark'

export { Book, Cover, CourseCard, CourseRow, tint, type CourseCardData } from './card'

/** `over`: to'q rangli muqova ustida turadigan shaffof ko'rinish. */
export async function Header({ over = false }: { over?: boolean } = {}) {
  const user = await currentUser()
  const [school, bell] = user ? await Promise.all([myDesk(), bellItems(user.id)]) : [null, null]
  return (
    <header className={over ? 'top over' : 'top'}><div className="page">
      <Link href="/" className="mark"><Mark />Ustozxona</Link>
      <nav aria-label="Asosiy">
        <Link href="/kurslar">Kurslar</Link>
        {user && bell ? <>
          <Bell all={school ? '/ustoz/bildirishnomalar' : '/kabinet/xabarlar'} {...bell} />
          {user.role === 'admin' ? <Link href="/admin">Boshqaruv</Link> : <Link href="/kabinet" className={school ? 'wide-only' : undefined}>{school ? 'Oʻqishim' : 'Kabinetim'}</Link>}
          {school && <Link href="/ustoz" className="btn sm">Maktabim</Link>}
        </> : <>
          <Link href="/kirish">Kirish</Link>
          <Link href="/maktab-ochish" className="btn sm wide-only">Maktab ochish</Link>
        </>}
      </nav>
    </div></header>
  )
}

export async function Footer() {
  const user = await currentUser()
  return (
    <footer className="foot"><div className="page">
      <nav aria-label="Sayt oxiri">
        <Link href="/kurslar">Kurslar</Link>
        {user ? <Link href="/kabinet">Kabinetim</Link> : <Link href="/kirish">Kirish</Link>}
        <Link href="/maktab-ochish">Maktab ochish</Link>
      </nav>
      <p className="wordmark" aria-hidden>Ustozxona</p>
    </div></footer>
  )
}
