'use client'
import Link from 'next/link'
import NextForm from 'next/form'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { readNotifications } from '@/app/actions'
import { switchDesk } from '@/app/ustoz/actions'
import { Icon, type IconName } from './icons'

export type NavItem = { href: string; label: string; icon: IconName; count?: number }
export type NavGroup = { title: string; icon: IconName; items: NavItem[] }
const isAt = (path: string, href: string) => href === '/ustoz' || href === '/kabinet' ? path === href : path === href || path.startsWith(`${href}/`)
const sum = (g: NavGroup) => g.items.reduce((n, i) => n + (i.count ?? 0), 0)
const Item = ({ i, path }: { i: NavItem; path: string }) => <Link href={i.href} aria-current={isAt(path, i.href) ? 'page' : undefined}><Icon name={i.icon} size={19} /><span>{i.label}</span>{!!i.count && <span className="count" aria-label={`${i.count} ta ish kutmoqda`}>{i.count}</span>}</Link>

/** Chapda bo'limlar, yonida faqat ochilgan bo'limning sahifalari. Telefonda bo'limlar pastga, sahifalari tepaga o'tadi. */
export function Rail({ groups, label, home, head, foot }: { groups: NavGroup[]; label: string; home: ReactNode; head: ReactNode; foot?: ReactNode }) {
  const path = usePathname()
  const now = groups.find(g => g.items.some(i => isAt(path, i.href))) ?? groups[0]
  const parts = groups.map(g => <Link key={g.title} href={g.items[0].href} aria-current={g === now ? 'true' : undefined}><span className="ri"><Icon name={g.icon} size={22} />{sum(g) > 0 && <span className="count">{sum(g) > 99 ? '99+' : sum(g)}</span>}</span>{g.title}</Link>)
  return <>
    <aside className="side"><nav className="rail" aria-label="Boʻlimlar">{home}{parts}</nav>
      <div className="sub">{head}<nav className="dnav" aria-label={`${label}: ${now.title}`}><p>{now.title}</p>{now.items.map(i => <Item key={i.href} i={i} path={path} />)}</nav>{foot && <div className="side-end">{foot}</div>}</div></aside>
    <nav className="mnav" aria-label="Boʻlimlar">{parts}</nav>
  </>
}
export function SubStrip({ groups }: { groups: NavGroup[] }) {
  const path = usePathname(), box = useRef<HTMLElement>(null)
  const now = groups.find(g => g.items.some(i => isAt(path, i.href)))
  useEffect(() => { const a = box.current?.querySelector<HTMLElement>('[aria-current]'); if (a) box.current!.scrollLeft = a.offsetLeft - 16 }, [path])
  return now && now.items.length > 1 ? <nav ref={box} className="substrip" aria-label={now.title}>{now.items.map(i => <Item key={i.href} i={i} path={path} />)}</nav> : null
}

export function DeskSwitch({ desks, current }: { desks: { id: number; name: string; role: string }[]; current: number }) {
  return desks.filter(d => d.id !== current).map(d => <button key={d.id} type="button" onClick={() => switchDesk(d.id)}><Icon name="right" size={16} />{d.name}<span className="mute small">{d.role}</span></button>)
}

export type Hit = { href: string; title: string; hint: string; icon: IconName }
/** Ctrl+K: bo'lim, kurs, dars va o'quvchini bir joydan topadi. */
export function Search({ pages, find, hint }: { pages: NavItem[]; find: (q: string) => Promise<Hit[]>; hint: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const router = useRouter()
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Hit[]>([])
  const [at, setAt] = useState(0)
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); ref.current?.showModal() } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  useEffect(() => {
    setAt(0)
    if (q.trim().length < 2) { setFound([]); return }
    let live = true
    const t = setTimeout(async () => { try { const r = await find(q); if (live) setFound(r) } catch { if (live) setFound([]) } }, 220)
    return () => { live = false; clearTimeout(t) }
  }, [q, find])
  const low = q.trim().toLowerCase()
  const hits: Hit[] = [...pages.filter(p => p.label.toLowerCase().replaceAll('ʻ', '').includes(low.replace(/[ʻ'’`]/g, ''))).map(p => ({ href: p.href, title: p.label, hint: 'Boʻlim', icon: p.icon })), ...found]
  const go = (h?: Hit) => { if (h) { ref.current?.close(); router.push(h.href) } }
  return <>
    <button type="button" className="searchbtn" onClick={() => ref.current?.showModal()}><Icon name="search" size={18} /><span>{hint}</span><kbd>Ctrl K</kbd></button>
    <dialog ref={ref} className="palette" aria-label="Qidiruv" onClose={() => setQ('')} onClick={e => { if (e.target === e.currentTarget) ref.current?.close() }}>
      <label><Icon name="search" /><span className="sr">Qidirish</span><input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder={hint} role="combobox" aria-expanded="true" aria-controls="topilgan" aria-activedescendant={hits.length ? `hit-${at}` : undefined}
        onKeyDown={e => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt(i => hits.length ? (i + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length : 0) }
          if (e.key === 'Enter') { e.preventDefault(); go(hits[at]) }
        }} /></label>
      <ul id="topilgan" role="listbox">{hits.map((h, i) => <li key={h.href + h.title} id={`hit-${i}`} role="option" aria-selected={i === at} onPointerEnter={() => setAt(i)} onClick={() => go(h)}><Icon name={h.icon} size={18} /><span>{h.title}</span><span className="mute small">{h.hint}</span></li>)}
        {!hits.length && <li className="mute">Hech narsa topilmadi</li>}</ul>
    </dialog>
  </>
}

export function Bell({ items, unread, all }: { all: string; items: { id: number; title: string; body: string; href: string; when: string; fresh: boolean }[]; unread: number }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const out = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', out); document.addEventListener('keydown', out)
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', out) }
  }, [open])
  return <div className="menu" ref={box}>
    <button type="button" className="icon bell" aria-expanded={open} aria-label={unread ? `Bildirishnomalar, ${unread} ta yangi` : 'Bildirishnomalar'} onClick={() => setOpen(o => !o)}><Icon name="bell" />{unread > 0 && <span className="count">{unread > 9 ? '9+' : unread}</span>}</button>
    {open && <div className="menu-list bell-list">
      <header><strong>Bildirishnomalar</strong>{unread > 0 && <form action={readNotifications}><button className="link small">Hammasi oʻqildi</button></form>}</header>
      {items.length ? items.map(n => <Link key={n.id} href={n.href} className={n.fresh ? 'fresh' : undefined} onClick={() => setOpen(false)}><strong>{n.title}</strong><span>{n.body}</span><span className="mute small">{n.when}</span></Link>)
        : <p className="mute">Hozircha xabar yoʻq.</p>}
      {items.length > 0 && <Link href={all} className="mute small" onClick={() => setOpen(false)}>Hammasini koʻrish</Link>}
    </div>}
  </div>
}

export function Tabs({ items, label, current }: { items: { href: string; label: string; count?: number; key?: string }[]; label: string; current?: string }) {
  const path = usePathname()
  return <nav className="tabs" aria-label={label}>{items.map(t => <Link key={t.href} href={t.href} aria-current={(current === undefined ? path === t.href : t.key === current) ? 'page' : undefined}>{t.label}{!!t.count && <span className="count">{t.count}</span>}</Link>)}</nav>
}

/** Tanlov o'zgarishi bilan ro'yxat yangilanadi, alohida tugma yo'q. */
export function Filters({ action, children }: { action: string; children: ReactNode }) {
  const t = useRef<ReturnType<typeof setTimeout>>(undefined)
  return <NextForm action={action} className="filterbar" replace scroll={false} onChange={e => {
    const form = e.currentTarget
    clearTimeout(t.current)
    t.current = setTimeout(() => form.requestSubmit(), (e.target as unknown as HTMLElement).tagName === 'SELECT' ? 0 : 400)
  }}>{children}<button className="sr">Qidirish</button></NextForm>
}
export const Pick = ({ name, value, all, options }: { name: string; value?: string; all: string; options: [string | number, string][] }) =>
  <select className="in" name={name} key={value} defaultValue={value ?? ''} aria-label={all}><option value="">{all}</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
