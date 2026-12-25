import Link from 'next/link'
import { adrasUrl, palette } from '@/lib/adras'
import { coverUrl } from '@/lib/cover'
import { som } from '@/lib/format'
import { sumParts } from '@/lib/parts'
import { Icon } from './icons'

/** Serverda ham, muharrirning jonli ko'rinishida ham ishlaydigan bo'laklar. */
export function Cover({ fileId, seed, palette, alt = '', course = false, wide = false }: { fileId?: string | null; seed: string; palette: string; alt?: string; course?: boolean; wide?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={fileId ? `/f/${fileId}` : course ? coverUrl(palette, seed, wide ? 'keng' : undefined) : adrasUrl(palette, seed)} alt={alt} loading={fileId ? 'lazy' : undefined} />
}

/** Sahifaning shu qismini maktab rangiga o'tkazadi. */
export const tint = (key: string) => { const p = palette(key); return { '--main': p.main, '--deep': p.deep } as React.CSSProperties }

/** Kurs kitobi. Tashqi elementda `opens` bo'lsa, ustiga borilganda ochilib, darslari ko'rinadi. */
export const Book = ({ cover, title, palette, inside, wide }: { cover?: string | null; title: string; palette: string; inside?: string[]; wide?: boolean }) => (
  <div className="book">
    <div className="leaf" aria-hidden>{!!inside?.length && <ol>{inside.slice(0, 4).map((t, i) => <li key={i}>{t}</li>)}</ol>}</div>
    <div className="cloth"><Cover course wide={wide} fileId={cover} seed={title} palette={palette} /></div>
  </div>
)

export type CourseCardData = {
  slug: string; title: string; coverId: string | null; lessons: number; price: number | null; hasMore: boolean
  school: string; palette: string; score?: number | null; inside?: string[]; summary?: string; level?: string; students?: number; split?: { price: number; parts: number } | null
}
/** Bitta kurs bitta qator: nomi, maktabi va narxi bir chiziqda o'qiladi. */
export function CourseRow({ c }: { c: CourseCardData }) {
  return <Link href={`/k/${c.slug}`} className="crow" style={tint(c.palette)}>
    <div className="cloth"><Cover course fileId={c.coverId} seed={c.title} palette={c.palette} /></div>
    <div className="grow"><h3>{c.title}</h3><p className="mute">{c.school}</p></div>
    <span className="num mute nowrap crow-n">{c.lessons} ta dars{!!c.score && <span className="score"><Icon name="star" size={14} /><span className="sr">Baho: </span>{c.score.toFixed(1)}</span>}</span>
    <strong className="price">{c.price === null ? '' : som(c.price)}{c.hasMore && <span className="mute small"> dan</span>}</strong>
  </Link>
}
export function CourseCard({ c, showSchool = true, wide = false, first = false }: { c: CourseCardData; showSchool?: boolean; wide?: boolean; first?: boolean }) {
  return (
    <Link href={`/k/${c.slug}`} className={`course opens${first ? ' first' : ''}`} data-tilt style={tint(c.palette)}>
      <Book cover={c.coverId} title={c.title} palette={c.palette} inside={c.inside} wide={wide} />
      <div className="stack tight">
        {showSchool && <p className="by"><Cover seed={c.school} palette={c.palette} />{c.school}</p>}
        <h3>{c.title}</h3>
        {c.summary && <p className="mute about">{c.summary}</p>}
        {first && !!c.inside?.length && <ol className="first-in">{c.inside.map((t, i) => <li key={i}>{t}</li>)}{c.lessons > c.inside.length && <li className="mute">va yana {c.lessons - c.inside.length} ta dars</li>}</ol>}
        <p className="facts small">{!!c.score && <span className="score"><Icon name="star" size={14} /><span className="sr">Baho: </span>{c.score.toFixed(1)}</span>}<span>{c.lessons} ta dars</span>{(c.students ?? 0) > 4 && <span>{c.students} oʻquvchi</span>}{c.level && <span>{c.level}</span>}</p>
        {c.price !== null && <p className="row cost"><span className="price">{som(c.price)}{c.hasMore && <span className="mute small"> dan</span>}</span>{c.split && <span className="small split">{c.split.parts} qismga, {som(sumParts(c.split.price, c.split.parts, 0, 1))}dan</span>}</p>}
      </div>
    </Link>
  )
}
