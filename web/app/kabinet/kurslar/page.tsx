import type { Metadata } from 'next'
import Link from 'next/link'
import { Blank, Head } from '@/components/desk-ui'
import { Cover, tint } from '@/components/ui'
import { Weave } from '@/components/weave'
import { myOverview } from '@/lib/cabinet'
import type { MyCourse } from '@/lib/core/cabinet'
import { day } from '@/lib/format'

export const metadata: Metadata = { title: 'Kurslarim' }

export default async function MyCourses() {
  const { courses } = await myOverview('/kabinet/kurslar')
  const part = (title: string, list: MyCourse[]) => list.length > 0 && <section className="stack"><h2>{title}</h2><div className="crows">{list.map(c => <Link key={c.e.id} href={`/kabinet/kurslar/${c.course.slug}`} className="crow" style={tint(c.school.palette)}>
    <div className="cloth"><Cover course fileId={c.course.coverId} seed={c.course.title} palette={c.school.palette} /></div>
    <div className="grow"><h3>{c.course.title}</h3><p className="mute">{c.school.name}{c.e.expiresAt && c.active && `, ${day(c.e.expiresAt)}gacha`}</p></div>
    <div className="track"><Weave percent={c.percent} seed={c.course.title} palette={c.school.palette} /><span className="small num">{c.total} darsdan {c.done} tasi</span></div></Link>)}</div></section>
  return <>
    <Head title="Kurslarim"><Link href="/kurslar" className="btn line">Yangi kurs topish</Link></Head>
    {courses.length ? <div className="stack loose">{part('Oʻqiyotganlarim', courses.filter(c => c.active && c.percent < 100))}{part('Tugatganlarim', courses.filter(c => c.active && c.percent === 100))}{part('Muddati tugaganlar', courses.filter(c => !c.active))}</div>
      : <section className="card"><Blank icon="book" title="Hali kursga yozilmagansiz" action={<Link href="/kurslar" className="btn">Kurs tanlash</Link>}>Bepul kurslar ham bor, ular darhol ochiladi.</Blank></section>}</>
}
