import { and, eq, sql } from 'drizzle-orm'
import { currentUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { readFile } from '@/lib/files'
import { can } from '@/lib/roles'
import { roomOf } from '@/lib/core/chat'
import { isActive } from '@/lib/core/people'
import { courses, enrollments, files, lessons, members, modules, schools, works, workVersions } from '@/lib/schema'

type FileRow = typeof files.$inferSelect

// Video bo'lak-bo'lak boradi: bitta javob uzoq cho'zilib, hosting vaqt chegarasida uzilib qolmaydi
const PART = 8 * 1024 * 1024
export const maxDuration = 300

async function mayRead(file: FileRow) {
  if (file.access === 'public') return true
  const user = await currentUser()
  if (user && (user.id === file.ownerId || user.role === 'admin')) return true
  if (file.access === 'chat') return !!user && !!file.chatId && !!(await roomOf(await getDb(), user, file.chatId))
  if (!file.courseId) return false
  const db = await getDb()
  const [course] = await db.select({ ownerId: schools.ownerId, schoolId: schools.id, status: courses.status }).from(courses)
    .innerJoin(schools, eq(schools.id, courses.schoolId)).where(eq(courses.id, file.courseId))
  if (user && course?.ownerId === user.id) return true
  if (user && course) {
    const [m] = await db.select().from(members).where(and(eq(members.schoolId, course.schoolId), eq(members.userId, user.id)))
    // Chekni kurator ko'rmaydi: unda to'lov ma'lumoti bor
    if (m && (file.access !== 'receipt' || can(m.role, 'sales'))) return true
  }
  if (file.access === 'receipt') return false
  if (file.access === 'work') {
    // Ustozning faylli javobini faqat shu ish egasi ochadi
    if (!user) return false
    const [mine] = await db.select({ id: works.id }).from(workVersions).innerJoin(works, eq(works.id, workVersions.workId)).innerJoin(enrollments, eq(enrollments.id, works.enrollmentId))
      .where(and(eq(enrollments.studentId, user.id), eq(enrollments.courseId, file.courseId), sql`${workVersions.replyFiles} @> ${JSON.stringify([{ id: file.id }])}::jsonb`)).limit(1)
    return !!mine
  }
  if (user) {
    const [e] = await db.select().from(enrollments)
      .where(and(eq(enrollments.courseId, file.courseId), eq(enrollments.studentId, user.id)))
    if (e && isActive(e)) return true
  }
  // Bepul ko'rish darsida ishlatilgan fayl hammaga ochiq
  if (course?.status !== 'published') return false
  const [free] = await db.select({ id: lessons.id }).from(lessons).innerJoin(modules, eq(modules.id, lessons.moduleId))
    .where(and(eq(modules.courseId, file.courseId), eq(lessons.freePreview, true), sql`(${lessons.blocks}::text || coalesce(${lessons.task}->>'brief', '')) like ${`%/f/${file.id}"%`}`)).limit(1)
  return !!free
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return new Response(null, { status: 404 })
  const [file] = await (await getDb()).select().from(files).where(eq(files.id, id))
  if (!file || !(await mayRead(file))) return new Response(null, { status: 404 })

  // Dars videosi faqat dars sahifasida ko'riladi: manzilini alohida ochsa, ustidagi raqam yo'qolardi
  if (file.access === 'course' && file.mime.startsWith('video/') && req.headers.get('sec-fetch-dest') === 'document')
    return new Response('Bu videoni dars sahifasida koʻring.', { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })

  const inline = /^(image|video|audio)\/|^application\/pdf/.test(file.mime)
  const headers: Record<string, string> = {
    'Content-Type': file.mime,
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    'Cache-Control': file.access === 'public' ? 'public, max-age=31536000, immutable' : 'private, max-age=600',
    'Accept-Ranges': 'bytes',
  }
  const m = req.headers.get('range')?.match(/^bytes=(\d*)-(\d*)$/)
  if (m && (m[1] || m[2])) {
    const start = m[1] ? Number(m[1]) : Math.max(0, file.size - Number(m[2]))
    const last = m[1] && m[2] ? Math.min(Number(m[2]), file.size - 1) : file.size - 1
    if (start > last) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${file.size}` } })
    const end = Math.min(last, start + PART - 1)
    const part = await readFile(id, { start, end })
    if (!part) return new Response(null, { status: 404 })
    return new Response(part, {
      status: 206, headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${file.size}`, 'Content-Length': String(end - start + 1) },
    })
  }
  const body = await readFile(id)
  if (!body) return new Response(null, { status: 404 })
  return new Response(body, { headers: { ...headers, 'Content-Length': String(file.size) } })
}
