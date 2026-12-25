import type { Metadata } from 'next'
import { SchoolEditor } from '@/components/school-editor'
import { requireDesk } from '@/lib/auth'
import { schoolCourses, schoolReviews } from '@/lib/queries'
import { siteOf } from '@/lib/site'

export const metadata: Metadata = { title: 'Maktab sayti' }

export default async function Editor() {
  const { school: s } = await requireDesk('school')
  const [courses, reviews] = await Promise.all([schoolCourses(s.id), schoolReviews(s.id)])
  return <SchoolEditor initial={siteOf(s)} courses={courses} reviews={reviews}
    school={{ name: s.name, handle: s.handle, palette: s.palette, logoId: s.logoId, headline: s.headline, about: s.about, telegram: s.telegram, approved: s.approved }} />
}
