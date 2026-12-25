import { and, eq } from 'drizzle-orm'
import { currentUser, myDesk } from '@/lib/auth'
import { limit } from '@/lib/core/account'
import { getDb } from '@/lib/db'
import { UserError } from '@/lib/errors'
import { checkType } from '@/lib/file-rules'
import { checkUpload, cloud, saveFile, uploadToken } from '@/lib/files'
import { can } from '@/lib/roles'
import { roomOf } from '@/lib/core/chat'
import { openLesson } from '@/lib/core/learning'
import { courses, files } from '@/lib/schema'

const fail = (error: string, status = 400) => Response.json({ error }, { status })

export async function POST(req: Request) {
  const origin = req.headers.get('origin')
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== (req.headers.get('x-forwarded-host') ?? req.headers.get('host')))
    return fail('Soʻrov rad etildi.', 403)
  const user = await currentUser()
  if (!user) return fail('Avval hisobingizga kiring.', 401)
  const q = new URL(req.url).searchParams
  const access = q.get('access')
  const name = (q.get('name') ?? '').slice(0, 150)
  if ((access !== 'public' && access !== 'course' && access !== 'receipt' && access !== 'work' && access !== 'chat') || (!cloud() && !req.body)) return fail('Soʻrov notoʻgʻri.')

  const db = await getDb()
  let courseId: number | null = null, chatId: number | null = null
  if (access === 'work') {
    const open = await openLesson(db, user, Number(q.get('lesson')) || 0)
    // Ustoz ham ishga ovozli yoki faylli javob beradi
    if (!open?.allowed || !(open.enrollment || open.isStaff)) return fail('Avval kursga yoziling.', 403)
    courseId = open.course.id
  } else if (access === 'chat') {
    const room = await roomOf(db, user, Number(q.get('chat')) || 0)
    if (!room?.mayWrite) return fail('Bu suhbatga yoza olmaysiz.', 403)
    chatId = room.chat.id
  } else if (access !== 'receipt') {
    const desk = await myDesk()
    if (!desk || !can(desk.role, 'content')) return fail('Ruxsat yoʻq.', 403)
    const { school } = desk
    if (access === 'course') {
      const [course] = await db.select({ id: courses.id }).from(courses)
        .where(and(eq(courses.id, Number(q.get('course')) || 0), eq(courses.schoolId, school.id)))
      if (!course) return fail('Kurs topilmadi.', 404)
      courseId = course.id
    }
  }
  try {
    const { mime, max } = checkType(name, access)
    const sent = q.get('id')
    if (!sent) await limit(db, `upload:${user.id}`, access === 'receipt' ? 20 : access === 'work' ? 40 : access === 'chat' ? 60 : 300, 60)
    // Omborli hostingda ikki qadam: avval ruxsat, fayl yetib borgach yozuv
    if (cloud() && !sent) {
      const id = crypto.randomUUID()
      return Response.json({ id, token: await uploadToken(id, mime, max), mime: mime.split(';')[0] })
    }
    if (sent && (!cloud() || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(sent))) return fail('Soʻrov notoʻgʻri.')
    // Yozuvi bor faylni boshqa odam o'ziga yozib ololmasin
    if (sent && (await db.select({ id: files.id }).from(files).where(eq(files.id, sent))).length) return fail('Soʻrov notoʻgʻri.')
    const id = sent ?? crypto.randomUUID()
    const size = sent ? await checkUpload(id, mime, max) : await saveFile(id, req.body!, mime, max)
    await db.insert(files).values({ id, ownerId: user.id, access, courseId, chatId, name, mime, size })
    return Response.json({ id, url: `/f/${id}`, name, mime, size })
  } catch (e) {
    if (e instanceof UserError) return fail(e.message)
    throw e
  }
}
