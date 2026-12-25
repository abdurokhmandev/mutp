import Link from 'next/link'
import type { ReactNode } from 'react'
import { embedUrl } from '@/lib/blocks'
import { som } from '@/lib/format'
import { DEFAULT_THEME, type Item, type Page, type Section, type Site, type Theme } from '@/lib/site'
import { RichText } from './body'
import { Cover, CourseCard, tint, type CourseCardData } from './card'
import { Icon, Stars, type IconName } from './icons'
import { Silk } from './silk'

/**
 * Maktab sayti. Ommaviy sahifa ham, muharrirdagi jonli ko'rinish ham aynan shu kod bilan chiziladi,
 * shuning uchun ustoz ko'rgani bilan o'quvchi ko'radigani bir xil.
 */
export type SchoolCourse = CourseCardData & { id: number; summary: string }
export type SchoolReview = { id: number; name: string; rating: number; text: string; course: string }
export type SchoolInfo = { name: string; handle: string; palette: string; logoId: string | null }
type Data = { school: SchoolInfo; courses: SchoolCourse[]; reviews: SchoolReview[] }

export const themeClass = (t: Theme = DEFAULT_THEME) => `school f-${t.font} s-${t.shape} t-${t.tone}`

export function SchoolView({ school, site, page, courses, reviews, signedIn, wrap, editing }: Data & {
  site: Site; page: Page; signedIn?: boolean; editing?: boolean; wrap?: (s: Section, node: ReactNode, index: number) => ReactNode
}) {
  const shown = page.sections.filter(s => editing || !s.hidden)
  const base = `/u/${school.handle}`
  const over = shown[0]?.kind === 'hero' && shown[0].media !== 'plain'
  return <div className={themeClass(site.theme)} style={tint(school.palette)}>
    <header className={over ? 'st-top over' : 'st-top'}><div className="si">
      <Link href={base} className="st-name"><span className="cloth"><Cover fileId={school.logoId} seed={school.name} palette={school.palette} /></span>{school.name}</Link>
      <nav aria-label="Maktab sahifalari">{site.pages.length > 1 && site.pages.map(p => <Link key={p.slug} href={p.slug ? `${base}/${p.slug}` : base} aria-current={p.slug === page.slug ? 'page' : undefined}>{p.title}</Link>)}
        <Link href={signedIn ? '/kabinet' : `/kirish?keyin=${encodeURIComponent('/kabinet')}`} className="btn sm">{signedIn ? 'Kabinetim' : 'Kirish'}</Link></nav>
    </div></header>
    <main>{shown.map((s, i) => {
      const body = render(s, { school, courses, reviews }, !!editing, page.sections.some(x => x.kind === 'courses' && !x.hidden), base)
      return body && <Wrap key={s.id}>{wrap ? wrap(s, body, page.sections.indexOf(s)) : body}</Wrap>
    })}</main>
    <footer className="st-foot"><div className="si"><span>{school.name}</span><Link href="/">Ustozxona asosida</Link></div></footer>
  </div>
}
const Wrap = ({ children }: { children: ReactNode }) => children

const str = (s: Section, k: string) => (typeof s[k] === 'string' ? s[k] : '')
const items = (s: Section) => (Array.isArray(s.items) ? s.items as Item[] : [])
const Hint = ({ children }: { children: ReactNode }) => <div className="st-hint">{children}</div>
const Title = ({ s }: { s: Section }) => str(s, 'title') ? <h2>{str(s, 'title')}</h2> : null

function Go({ s, to, className }: { s: Section; to: string; className: string }) {
  const href = str(s, 'link') || to, label = str(s, 'button')
  return label ? /^https:/.test(href) ? <a className={className} href={href} target="_blank" rel="noopener">{label}</a> : <Link className={className} href={href}>{label}</Link> : null
}

function render(s: Section, d: Data, editing: boolean, hasCourses: boolean, base: string): ReactNode {
  const { school } = d
  const to = hasCourses ? '#kurslar' : `${base}#kurslar`
  switch (s.kind) {
    case 'hero': {
      const media = str(s, 'media'), photo = media === 'image' && str(s, 'image'), mid = s.align === 'center'
      return <section className={`st-hero m-${photo ? 'image' : media === 'image' ? 'plain' : media}${mid ? ' mid' : ''}`}>
        {photo ? <img className="back" src={`/f/${photo}`} alt="" /> : media === 'silk' && <Silk mode={mid ? 'field' : 'bolt'} seed={school.name} palette={school.palette} />}
        <div className="si"><h1>{str(s, 'title') || school.name}</h1>{str(s, 'text') && <p>{str(s, 'text')}</p>}<Go s={s} to={to} className="btn big gold" /></div>
      </section>
    }
    case 'courses': {
      const ids = Array.isArray(s.ids) ? s.ids as number[] : []
      const list = ids.length ? ids.flatMap(id => d.courses.filter(c => c.id === id)) : d.courses
      const look = str(s, 'layout')
      return <section className="st-sec" id="kurslar"><div className="si"><Title s={s} />
        {!list.length ? <p className="st-none">Hali sotuvdagi kurs yoʻq.</p>
          : look === 'cards' ? <div className="st-cards">{list.map(c => <CourseCard key={c.id} c={c} showSchool={false} />)}</div>
            : <div className={look === 'big' ? 'st-big' : 'st-list'}>{list.map(c => <Link key={c.id} href={`/k/${c.slug}`} className={look === 'big' ? 'shine' : undefined} data-tilt={look === 'big' ? '' : undefined}>
              <div className="cloth"><Cover course fileId={c.coverId} seed={c.title} palette={c.palette} /></div>
              <div><h3>{c.title}</h3>{c.summary && <p>{c.summary}</p>}<span className="small">{c.lessons} ta dars</span></div>
              {c.price !== null && <strong className="price">{som(c.price)}</strong>}</Link>)}</div>}
      </div></section>
    }
    case 'text': return <section className="st-sec"><div className={`si st-text${str(s, 'image') ? s.side === 'left' ? ' pic left' : ' pic' : ''}`}>
      <div><Title s={s} />{!str(s, 'image') ? null : <div className="st-prose"><RichText text={str(s, 'text')} /></div>}</div>
      {str(s, 'image') ? <img src={`/f/${str(s, 'image')}`} alt="" loading="lazy" /> : <div className="st-prose"><RichText text={str(s, 'text')} /></div>}</div></section>
    case 'points': return items(s).length ? <section className="st-sec"><div className="si"><Title s={s} /><ul className="st-points">{items(s).map((x, i) => <li key={i} data-tilt className="shine">
      <span className="cloth"><Cover seed={x.title || 'naqsh'} palette={school.palette} /></span><h3>{x.title}</h3>{x.text && <p>{x.text}</p>}</li>)}</ul></div></section> : editing && <Hint>Afzalliklar boʻlimi: birinchi bandni qoʻshing</Hint>
    case 'numbers': return items(s).length ? <section className="st-sec st-tight"><div className="si"><Title s={s} /><dl className="st-numbers">{items(s).map((x, i) => <div key={i}><dt>{x.text}</dt><dd>{x.title}</dd></div>)}</dl></div></section> : editing && <Hint>Raqamlar boʻlimi boʻsh</Hint>
    case 'people': return items(s).length ? <section className="st-sec"><div className="si"><Title s={s} /><ul className="st-people">{items(s).map((x, i) => <li key={i} data-tilt>
      <div className="cloth shine"><Cover fileId={x.image} seed={x.title || 'ustoz'} palette={school.palette} alt={x.image ? x.title : ''} /></div><h3>{x.title}</h3>{x.text && <p>{x.text}</p>}</li>)}</ul></div></section> : editing && <Hint>Ustozlar boʻlimi: birinchi ustozni qoʻshing</Hint>
    case 'gallery': {
      const list = Array.isArray(s.images) ? s.images as string[] : []
      return list.length ? <section className="st-sec"><div className="si"><Title s={s} /><div className="st-gallery">{list.map(id => <img key={id} src={`/f/${id}`} alt="" loading="lazy" />)}</div></div></section> : editing && <Hint>Rasmlar boʻlimi: birinchi rasmni yuklang</Hint>
    }
    case 'video': {
      const src = embedUrl(str(s, 'url'))
      return src ? <section className="st-sec"><div className="si"><Title s={s} /><iframe className="st-video" src={src} title={str(s, 'title') || 'Video'} allow="fullscreen; picture-in-picture; encrypted-media" allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin" /></div></section>
        : editing && <Hint>Video boʻlimi: YouTube yoki Vimeo havolasini qoʻying</Hint>
    }
    case 'reviews': return d.reviews.length ? <section className="st-sec"><div className="si"><Title s={s} /><ul className="st-reviews">{d.reviews.map(r => <li key={r.id}>
      <Stars value={r.rating} /><blockquote>{r.text}</blockquote><p><strong>{r.name}</strong><span className="small">{r.course}</span></p></li>)}</ul></div></section> : editing && <Hint>Sharhlar boʻlimi: oʻquvchilar sharh yozganda shu yerda chiqadi, ungacha saytda koʻrinmaydi</Hint>
    case 'faq': return items(s).length ? <section className="st-sec"><div className="si st-faq"><Title s={s} /><div className="faq">{items(s).map((x, i) => <details key={i}><summary>{x.title}</summary><p style={{ whiteSpace: 'pre-line' }}>{x.text}</p></details>)}</div></div></section> : editing && <Hint>Savol-javob boʻlimi boʻsh</Hint>
    case 'banner': return <section className="st-sec st-tight"><div className="si"><div className="st-banner"><div><Title s={s} />{str(s, 'text') && <p>{str(s, 'text')}</p>}<Go s={s} to={to} className="btn big gold" /></div><div className="cloth" aria-hidden><Cover seed={school.name} palette={school.palette} /></div></div></div></section>
    case 'contacts': {
      const at = (k: string) => str(s, k).replace(/^https?:\/\/[^/]+\//, '').replace(/^@/, '').replace(/[^\w.]/g, '')
      const rows = ([str(s, 'phone') && ['phone', str(s, 'phone'), `tel:${str(s, 'phone').replace(/[^\d+]/g, '')}`], at('telegram') && ['send', `Telegram: @${at('telegram')}`, `https://t.me/${at('telegram')}`],
        at('instagram') && ['image', `Instagram: @${at('instagram')}`, `https://instagram.com/${at('instagram')}`], str(s, 'youtube') && ['play', 'YouTube kanal', str(s, 'youtube')],
        str(s, 'address') && ['home', str(s, 'address')], str(s, 'hours') && ['clock', str(s, 'hours')]] as ('' | [IconName, string, string?])[]).filter(x => !!x)
      return rows.length ? <section className="st-sec" id="aloqa"><div className="si"><Title s={s} /><ul className="st-contacts">{rows.map(([icon, text, href]) => <li key={text}>{href ? <a href={href} target={href.startsWith('https') ? '_blank' : undefined} rel="noopener"><Icon name={icon} />{text}</a> : <span><Icon name={icon} />{text}</span>}</li>)}</ul></div></section>
        : editing && <Hint>Aloqa boʻlimi: telefon yoki Telegram manzilingizni yozing</Hint>
    }
  }
}
