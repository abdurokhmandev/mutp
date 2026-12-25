import type { Metadata } from 'next'
import Link from 'next/link'
import { Blank, Head } from '@/components/desk-ui'
import { Cover, tint } from '@/components/ui'
import { Weave } from '@/components/weave'
import { myOverview } from '@/lib/cabinet'
import { dayYear } from '@/lib/format'

export const metadata: Metadata = { title: 'Sertifikatlar' }

export default async function Certificates() {
  const { courses, user } = await myOverview('/kabinet/sertifikatlar')
  const have = courses.filter(c => c.e.certificateCode), next = courses.filter(c => !c.e.certificateCode && c.active && c.total)
  return <>
    <Head title="Sertifikatlar" hint="Havolasini ish beruvchiga yuborsangiz, haqiqiyligini oʻzi tekshiradi." />
    {have.length > 0 && <div className="cgrid">{have.map(c => <Link key={c.e.id} href={`/sertifikat/${c.e.certificateCode}`} className="course cert-mini" data-tilt style={tint(c.school.palette)}>
      <div className="cloth"><Cover seed={c.course.title} palette={c.school.palette} /><span><strong>{user.name}</strong>{c.course.title}</span></div><p className="mute small">{c.school.name}{c.e.completedAt && `, ${dayYear(c.e.completedAt)}`}</p></Link>)}</div>}
    {next.length > 0 && <section className="card stack"><h2>Yoʻlda</h2><ul className="todo">{next.map(c => <li key={c.e.id}><div className="grow stack tight"><Link href={`/kabinet/kurslar/${c.course.slug}`} className="main-link">{c.course.title}</Link><Weave percent={c.percent} seed={c.course.title} palette={c.school.palette} /></div><span className="small mute nowrap">{c.total - c.done} dars qoldi</span></li>)}</ul></section>}
    {!courses.length && <section className="card"><Blank icon="award" title="Sertifikat hali yoʻq" action={<Link href="/kurslar" className="btn">Kurs tanlash</Link>}>Kursning hamma darsini tugatsangiz, sertifikat oʻzi yoziladi.</Blank></section>}</>
}
