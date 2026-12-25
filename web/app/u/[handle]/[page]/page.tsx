import type { Metadata } from 'next'
import { eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { SchoolView } from '@/components/school-view'
import { currentUser, myDesks } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { schoolCourses, schoolReviews } from '@/lib/queries'
import { schools } from '@/lib/schema'
import { siteOf } from '@/lib/site'

const find = cache(async (handle: string) => {
  const [school] = await (await getDb()).select().from(schools).where(eq(schools.handle, handle))
  if (!school) return null
  return school.approved || (await myDesks()).some(d => d.school.id === school.id) ? school : null
})
type Props = { params: Promise<{ handle: string; page?: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle, page = '' } = await params
  const s = await find(handle), p = s && siteOf(s).pages.find(x => x.slug === page)
  return s && p ? { title: { absolute: page ? `${p.title} | ${s.name}` : s.name }, description: s.headline || undefined } : {}
}

export default async function SchoolPage({ params }: Props) {
  const { handle, page: slug = '' } = await params
  const s = await find(handle)
  if (!s) notFound()
  const site = siteOf(s), page = site.pages.find(p => p.slug === slug)
  if (!page) notFound()
  const [courses, reviews, user] = await Promise.all([schoolCourses(s.id), schoolReviews(s.id), currentUser()])
  return <>
    {!s.approved && <p className="note warn" style={{ borderRadius: 0 }}>Maktab hali tasdiqlanmagan. Bu sahifani hozircha faqat jamoangiz koʻradi.</p>}
    <SchoolView school={{ name: s.name, handle: s.handle, palette: s.palette, logoId: s.logoId }} site={site} page={page} courses={courses} reviews={reviews} signedIn={!!user} />
  </>
}
