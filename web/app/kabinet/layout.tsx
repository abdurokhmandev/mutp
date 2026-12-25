import type { Metadata } from 'next'
import Link from 'next/link'
import { after } from 'next/server'
import { logoutAction } from '@/app/actions'
import { searchMine } from './actions'
import { Bell, Rail, Search, SubStrip, type NavGroup } from '@/components/desk'
import { Icon } from '@/components/icons'
import { Mark } from '@/components/mark'
import { Menu } from '@/components/overlay'
import { Cover } from '@/components/ui'
import { currentUser, flush, myDesks } from '@/lib/auth'
import { chatList } from '@/lib/core/chat'
import { getDb } from '@/lib/db'
import { myOverview, myPalette } from '@/lib/cabinet'
import { bellItems } from '@/lib/queries'

export const metadata: Metadata = { title: { default: 'Kabinetim', template: '%s | Ustozxona' }, robots: 'noindex' }

export default async function CabinetLayout({ children }: LayoutProps<'/kabinet'>) {
  if (!(await currentUser())) return children // sahifaning o'zi kirishga yuboradi va qaytadigan manzilni biladi
  const { user, tasks, streak } = await myOverview()
  const [bell, desks, chats] = await Promise.all([bellItems(user.id), myDesks(), chatList(await getDb(), user, null)])
  after(flush)
  const color = myPalette(user.id), school = desks.length > 0
  const groups: NavGroup[] = [
    { title: 'Oʻqish', icon: 'book', items: [{ href: '/kabinet', label: 'Bosh sahifa', icon: 'home' }, { href: '/kabinet/kurslar', label: 'Kurslarim', icon: 'book' },
      { href: '/kabinet/topshiriqlar', label: 'Uy vazifalari', icon: 'pen', count: tasks.filter(t => t.state === 'todo' || t.state === 'retry').length }, { href: '/kabinet/jonli', label: 'Jonli darslar', icon: 'live' }, { href: '/kabinet/jadval', label: 'Jadval', icon: 'calendar' }] },
    { title: 'Suhbat', icon: 'chat', items: [{ href: '/kabinet/suhbat', label: 'Ustoz va guruhlar', icon: 'chat', count: chats.filter(c => c.unread).length }] },
    { title: 'Daftar', icon: 'text', items: [{ href: '/kabinet/konspekt', label: 'Konspektlarim', icon: 'text' }, { href: '/kabinet/savollar', label: 'Savollarim', icon: 'quiz' }] },
    { title: 'Natija', icon: 'award', items: [{ href: '/kabinet/natijalar', label: 'Baholarim', icon: 'chart' }, { href: '/kabinet/sertifikatlar', label: 'Sertifikatlar', icon: 'award' }] },
    { title: 'Hisob', icon: 'gear', items: [{ href: '/kabinet/profil', label: 'Profil', icon: 'gear' }, { href: '/kabinet/tolovlar', label: 'Toʻlovlar', icon: 'wallet' }, { href: '/kabinet/xabarlar', label: 'Bildirishnomalar', icon: 'bell' }] },
  ]
  return <div className="desk cab">
    <Rail groups={groups} label="Oʻquvchi kabineti" home={<Link href="/" className="rail-home" aria-label="Ustozxona bosh sahifasi"><Mark size={26} /></Link>}
      head={<div className="schoolcard"><div className="cloth"><Cover seed={user.name} palette={color} /></div>
        <div><strong>{user.name}</strong><span className="small mute">{streak > 1 ? `${streak} kundan beri uzluksiz` : 'Oʻquvchi'}</span></div></div>}
      foot={<><Link href="/kurslar"><Icon name="search" size={18} />Yangi kurs topish</Link>{school && <Link href="/ustoz"><Icon name="right" size={18} />Maktabimga oʻtish</Link>}</>} />
    <div className="main">
      <div className="bar-top"><Search pages={groups.flatMap(g => g.items)} find={searchMine} hint="Dars yoki konspektni toping" /><Bell {...bell} all="/kabinet/xabarlar" /><Menu label="Hisob"><Link href="/kurslar"><Icon name="search" size={18} />Yangi kurs topish</Link>
        <Link href="/kabinet/profil"><Icon name="gear" size={18} />Profil</Link>{school && <Link href="/ustoz"><Icon name="right" size={18} />Maktabim</Link>}
        <form action={logoutAction}><button><Icon name="out" size={18} />Chiqish</button></form></Menu></div>
      <SubStrip groups={groups} />
      <main className="work">{children}</main>
    </div>
  </div>
}
