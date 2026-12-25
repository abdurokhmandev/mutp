import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Header } from '@/components/ui'
import { claimMine, myDesks, requireUser } from '@/lib/auth'
import { openLesson, outline } from '@/lib/core/learning'
import { openPlan } from '@/lib/core/commerce'
import { isActive } from '@/lib/core/people'
import { getDb } from '@/lib/db'
import { dayYear, som } from '@/lib/format'
import { courseBySlug, enrollmentOf } from '@/lib/queries'

/** To'xtagan joydan davom ettiradi. */
export default async function Continue({ params }: PageProps<'/oqish/[slug]'>) {
  const { slug } = await params
  const user = await requireUser(`/oqish/${slug}`)
  await claimMine()
  const row = await courseBySlug(slug)
  if (!row) notFound()
  const { course, school } = row
  const mine = await enrollmentOf(user.id, course.id)
  if (!mine && !(await myDesks()).some(d => d.school.id === school.id)) redirect(`/k/${slug}`)
  const say = (title: string, text: string, link?: { href: string; label: string }) => <><Header /><main className="page" style={{ paddingTop: 56 }}><div className="stack" style={{ maxWidth: 620 }}>
    <p className="mute">{course.title}</p><h1>{title}</h1><p className="lead">{text}</p>
    <div className="row">{link && <Link className="btn" href={link.href}>{link.label}</Link>}<Link className="btn line" href="/kabinet">Kabinetga qaytish</Link></div></div></main></>
  const plan = mine && !isActive(mine) ? await openPlan(await getDb(), course.id, user.id) : null
  if (plan) return say(`${plan.paid + 1}-toʻlov vaqti keldi`, `Navbatdagi qism ${som(plan.next)}. Toʻlov tasdiqlanishi bilan toʻxtagan joydan davom etasiz.`, { href: `/k/${slug}/olish`, label: 'Toʻlash' })
  if (mine && !isActive(mine)) return say('Kirish muddati tugagan', `Kurs ${dayYear(mine.expiresAt!)} sanasida yopilgan. Natijalaringiz saqlangan, qayta olsangiz, toʻxtagan joydan davom etasiz.`,
    course.status === 'published' ? { href: `/k/${slug}/olish`, label: 'Qayta olish' } : undefined)
  const db = await getDb()
  const all = (await outline(db, course.id)).flatMap(m => m.lessons)
  if (!all.length) return say('Darslar hali qoʻshilmagan', 'Ustoz dars joylaganda shu yerda ochiladi.')
  const open = await openLesson(db, user, all[0].id)
  const next = all.find(l => !open?.done.has(l.id))
  if (next && open?.locked.has(next.id)) {
    const at = open.dates.get(next.id), last = all.findLast(l => open.done.has(l.id))
    return say(`Keyingi dars${at ? ` ${dayYear(at)} kuni` : ''} ochiladi`, `“${next.title}” hali yopiq. ${last ? 'Ungacha oʻtgan darslarni takrorlab turing.' : 'Kurs shu kundan boshlanadi.'}`,
      last && { href: `/oqish/${slug}/${last.id}`, label: 'Oxirgi darsni ochish' })
  }
  redirect(`/oqish/${slug}/${(next ?? all[0]).id}`)
}
