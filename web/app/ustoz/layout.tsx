import type { Metadata } from 'next'
import Link from 'next/link'
import { after } from 'next/server'
import { logoutAction } from '@/app/actions'
import { searchDesk } from './actions'
import { Bell, DeskSwitch, Rail, Search, SubStrip, type NavGroup } from '@/components/desk'
import { Icon } from '@/components/icons'
import { Mark } from '@/components/mark'
import { Menu } from '@/components/overlay'
import { Cover } from '@/components/ui'
import { flush, myDesks, requireDesk } from '@/lib/auth'
import { chatList } from '@/lib/core/chat'
import { newLeads } from '@/lib/core/leads'
import { getDb } from '@/lib/db'
import { bellItems, queue } from '@/lib/queries'
import { ROLES } from '@/lib/roles'

export const metadata: Metadata = { title: { default: 'Maktabim', template: '%s | Ustozxona' }, robots: 'noindex' }

export default async function DeskLayout({ children }: LayoutProps<'/ustoz'>) {
  const { user, school, role, can } = await requireDesk()
  const db = await getDb()
  const [q, desks, bell, chats, leads] = await Promise.all([queue(school.id), myDesks(), bellItems(user.id), chatList(db, user, school.id), can('sales') ? newLeads(db, school.id) : 0])
  after(flush)
  const waiting = q.works + q.questions + (can('sales') ? q.receipts : 0)
  const all: (Omit<NavGroup, 'items'> & { items: (NavGroup['items'][number] | false)[] })[] = [
    { title: 'Bugun', icon: 'home', items: [{ href: '/ustoz', label: 'Bugungi ishlar', icon: 'home' }, { href: '/ustoz/tekshirish', label: 'Tekshirish', icon: 'inbox', count: waiting }, { href: '/ustoz/bildirishnomalar', label: 'Bildirishnomalar', icon: 'bell' }] },
    { title: 'Taʼlim', icon: 'book', items: [can('content') && { href: '/ustoz/kurslar', label: 'Kurslar', icon: 'book' }, can('content') && { href: '/ustoz/ai', label: 'AI yordamchi', icon: 'spark' }, { href: '/ustoz/jonli', label: 'Jonli darslar', icon: 'live' }, { href: '/ustoz/baholar', label: 'Baholar jurnali', icon: 'award' }] },
    { title: 'Oʻquvchilar', icon: 'people', items: [{ href: '/ustoz/oquvchilar', label: 'Hamma oʻquvchilar', icon: 'people' }, { href: '/ustoz/suhbat', label: 'Suhbat', icon: 'chat', count: chats.filter(c => c.unread).length }, can('news') && { href: '/ustoz/xabarlar', label: 'Xabar yuborish', icon: 'send' }] },
    { title: 'Sotuv', icon: 'wallet', items: [can('sales') && { href: '/ustoz/sotuvlar', label: 'Sotuvlar', icon: 'wallet' }, can('sales') && { href: '/ustoz/arizalar', label: 'Arizalar', icon: 'funnel', count: leads }, can('sales') && { href: '/ustoz/promokodlar', label: 'Promokodlar', icon: 'ticket' }, can('sales') && { href: '/ustoz/statistika', label: 'Statistika', icon: 'chart' }] },
    { title: 'Maktab', icon: 'gear', items: [can('school') && { href: '/ustoz/sayt', label: 'Maktab sayti', icon: 'image' }, can('school') && { href: '/ustoz/jamoa', label: 'Jamoa', icon: 'team' }, can('school') && { href: '/ustoz/maktab', label: 'Sozlamalar', icon: 'gear' }, { href: '/ustoz/hisob', label: 'Hisobim', icon: 'lock' }] },
  ]
  const groups: NavGroup[] = all.map(g => ({ ...g, items: g.items.filter(i => i !== false) })).filter(g => g.items.length)
  const others = desks.map(d => ({ id: d.school.id, name: d.school.name, role: ROLES[d.role] }))
  const account = <>
    <Link href={`/u/${school.handle}`}><Icon name="eye" size={18} />Maktab sahifasi</Link>
    <DeskSwitch desks={others} current={school.id} />
    <Link href="/kabinet"><Icon name="book" size={18} />Oʻquvchi kabineti</Link>
    <Link href="/ustoz/hisob"><Icon name="team" size={18} />Hisob</Link>
    <form action={logoutAction}><button><Icon name="out" size={18} />Chiqish</button></form>
  </>
  return <div className="desk">
    <Rail groups={groups} label="Ustoz kabineti" home={<Link href="/" className="rail-home" aria-label="Ustozxona bosh sahifasi"><Mark size={26} /></Link>}
      head={<div className="schoolcard"><div className="cloth"><Cover fileId={school.logoId} seed={school.name} palette={school.palette} /></div>
        <div><strong>{school.name}</strong><span className="small mute">{role === 'owner' ? user.name : ROLES[role]}</span></div></div>}
      foot={<Link href={`/u/${school.handle}`}><Icon name="eye" size={18} />Maktab sahifasi</Link>} />
    <div className="main">
      <div className="bar-top"><Search pages={groups.flatMap(g => g.items)} find={searchDesk} hint="Kurs, dars yoki oʻquvchini toping" /><Bell {...bell} all="/ustoz/bildirishnomalar" /><Menu label="Hisob va maktab">{account}</Menu></div>
      <SubStrip groups={groups} />
      <main className="work">{children}</main>
    </div>
  </div>
}
