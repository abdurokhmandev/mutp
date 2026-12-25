import { and, desc, eq, gt, inArray, isNull, or, sql } from 'drizzle-orm'
import type { Db } from '../db.ts'
import { UserError } from '../errors.ts'
import { parsePhone } from '../format.ts'
import { broadcasts, courses, enrollments, groups, invites, leads, lessons, members, modules, notifications, progress, reviews, schools, users, type Enrollment, type User } from '../schema.ts'
import { rulesOf } from '../site.ts'
import { notify, notifyStaff, type Tx } from './notify.ts'

export const DAY = 86400_000
export const isActive = (e: Pick<Enrollment, 'expiresAt'>) => !e.expiresAt || e.expiresAt > new Date()
/** Shuncha kun dars ochmagan o'quvchi to'xtab qolgan hisoblanadi. */
export const STALLED_DAYS = 7

/** Yozadi yoki muddati tugagan kirishni qayta ochadi. `extend`: kunlar ochiq turgan muddat ustiga qo'shiladi. O'quvchi qabul ochiq guruhga tushadi. */
export async function enroll(db: Tx, courseId: number, studentId: number, opts: { source: Enrollment['source']; accessDays?: number | null; extend?: boolean }) {
  const [had] = await db.select({ id: enrollments.id }).from(enrollments).where(and(eq(enrollments.courseId, courseId), eq(enrollments.studentId, studentId)))
  const [group] = await db.select({ id: groups.id }).from(groups).where(and(eq(groups.courseId, courseId), eq(groups.open, true))).orderBy(desc(groups.id)).limit(1)
  const expiresAt = opts.accessDays ? new Date(Date.now() + opts.accessDays * DAY) : null
  await db.insert(enrollments).values({ courseId, studentId, groupId: group?.id, source: opts.source, expiresAt })
    .onConflictDoUpdate({ target: [enrollments.courseId, enrollments.studentId], set: {
      // Ochiq kirish hech qachon qisqarmaydi
      expiresAt: opts.extend && opts.accessDays ? sql`case when ${enrollments.expiresAt} is null then null else greatest(${enrollments.expiresAt}, now()) + make_interval(days => ${opts.accessDays}) end`
        : sql`case when ${enrollments.expiresAt} is null or excluded.expires_at is null then null else greatest(${enrollments.expiresAt}, excluded.expires_at) end`,
    } })
  // Arizasi bo'lsa, qaysi yo'l bilan yozilganidan qat'i nazar yopiladi
  await db.update(leads).set({ stage: 'won', callAt: null }).where(and(eq(leads.courseId, courseId), or(eq(leads.userId, studentId), sql`${leads.phone} = (select phone from ${users} where id = ${studentId})`)))
  if (had) return
  const [row] = await db.select({ school: schools, slug: courses.slug }).from(courses).innerJoin(schools, eq(schools.id, courses.schoolId)).where(eq(courses.id, courseId))
  const { welcome } = rulesOf(row.school)
  if (welcome) await notify(db, studentId, row.school.name, welcome, `/kabinet/kurslar/${row.slug}`)
}

/** Har qatorda telefon va ism. Hisobi borlarga kurs darhol ochiladi, qolganlariga ro'yxatdan o'tganda. */
export async function addStudents(db: Db, schoolId: number, courseId: number, list: string, accessDays: number | null) {
  const rows = new Map<string, string>()
  for (const [i, line] of list.split('\n').map(l => l.trim()).filter(Boolean).entries()) {
    const raw = line.match(/\+?\d[\d\s()-]{7,}\d/)?.[0] ?? ''
    const phone = parsePhone(raw)
    if (!phone) throw new UserError(`${i + 1}-qatorda telefon raqami notoʻgʻri: ${line.slice(0, 40)}`)
    rows.set(phone, line.replace(raw, '').replace(/^[\s,;–-]+|[\s,;–-]+$/g, '').slice(0, 80))
  }
  if (!rows.size) throw new UserError('Kamida bitta telefon raqamini yozing.')
  if (rows.size > 500) throw new UserError('Bir martada 500 tagacha oʻquvchi qoʻshiladi.')
  return db.transaction(async tx => {
    const [course] = await tx.select().from(courses).where(and(eq(courses.id, courseId), eq(courses.schoolId, schoolId)))
    if (!course) throw new UserError('Kursni tanlang.')
    const known = await tx.select({ id: users.id, phone: users.phone }).from(users).where(inArray(users.phone, [...rows.keys()]))
    const already = new Set((known.length ? await tx.select().from(enrollments).where(and(eq(enrollments.courseId, courseId), inArray(enrollments.studentId, known.map(u => u.id)))) : [])
      .filter(isActive).map(e => e.studentId))
    let opened = 0
    for (const u of known) {
      rows.delete(u.phone)
      if (already.has(u.id)) continue
      await enroll(tx, courseId, u.id, { source: 'manual', accessDays })
      await notify(tx, u.id, 'Kurs ochildi', course.title, `/oqish/${course.slug}`)
      opened++
    }
    if (rows.size) await tx.insert(invites).values([...rows].map(([phone, name]) => ({ courseId, phone, name, accessDays }))).onConflictDoNothing()
    return { opened, invited: rows.size, already: already.size }
  })
}

/** Raqamiga taklif bo'lgan o'quvchiga kurslarni ochadi. Chaqiruvchi raqam egasi ekanini tekshirgan bo'lishi kerak. */
export async function claimInvites(db: Db, user: User) {
  return db.transaction(async tx => {
    const mine = await tx.delete(invites).where(eq(invites.phone, user.phone)).returning()
    for (const i of mine) await enroll(tx, i.courseId, user.id, { source: 'manual', accessDays: i.accessDays })
    return mine.length
  })
}

/** Shu maktab o'quvchisi. Boshqa maktabniki bo'lsa xato. */
export async function ownEnrollment(db: Tx, schoolId: number, id: number) {
  const [row] = await db.select({ e: enrollments, course: courses, student: users }).from(enrollments).innerJoin(courses, eq(courses.id, enrollments.courseId))
    .innerJoin(users, eq(users.id, enrollments.studentId)).where(and(eq(enrollments.id, id), eq(courses.schoolId, schoolId)))
  if (!row) throw new UserError('Oʻquvchi topilmadi.')
  return row
}

export async function setAccess(db: Db, schoolId: number, id: number, until: Date | null) {
  const { course, student } = await ownEnrollment(db, schoolId, id)
  await db.update(enrollments).set({ expiresAt: until }).where(eq(enrollments.id, id))
  if (!until || until > new Date()) await notify(db, student.id, 'Kursga kirish yangilandi', course.title, `/oqish/${course.slug}`)
}

export async function setGroup(db: Db, schoolId: number, id: number, groupId: number | null) {
  const { e } = await ownEnrollment(db, schoolId, id)
  if (groupId && !(await db.select().from(groups).where(and(eq(groups.id, groupId), eq(groups.courseId, e.courseId)))).length) throw new UserError('Guruh topilmadi.')
  await db.update(enrollments).set({ groupId }).where(eq(enrollments.id, id))
}

/* Xabarlar */

export type Audience = (typeof broadcasts.$inferSelect)['audience']
export const AUDIENCES: Record<Audience, string> = {
  all: 'Hammaga', new: 'Hali boshlamaganlarga', active: 'Oʻqiyotganlarga', stalled: `${STALLED_DAYS} kundan beri kirmaganlarga`, done: 'Kursni tugatganlarga',
}
const started = sql`exists (select 1 from ${progress} where ${progress.enrollmentId} = ${enrollments.id})`
export const lastActive = sql`coalesce(${enrollments.lastSeenAt}, ${enrollments.createdAt})`
export const stalledWhere = () => and(isNull(enrollments.completedAt), sql`${lastActive} < now() - make_interval(days => ${STALLED_DAYS})`,
  or(isNull(enrollments.expiresAt), gt(enrollments.expiresAt, new Date())))

export async function audienceIds(db: Tx, schoolId: number, audience: Audience, courseId: number | null) {
  const rows = await db.selectDistinct({ id: enrollments.studentId }).from(enrollments).innerJoin(courses, eq(courses.id, enrollments.courseId)).where(and(
    eq(courses.schoolId, schoolId), courseId ? eq(courses.id, courseId) : undefined,
    audience === 'new' ? and(isNull(enrollments.completedAt), sql`not ${started}`)
      : audience === 'active' ? and(isNull(enrollments.completedAt), started)
        : audience === 'stalled' ? stalledWhere()
          : audience === 'done' ? sql`${enrollments.completedAt} is not null` : undefined))
  return rows.map(r => r.id)
}

export async function broadcast(db: Db, schoolId: number, v: { audience: Audience; courseId: number | null; title: string; body: string }) {
  const title = v.title.trim().slice(0, 100), body = v.body.trim().slice(0, 1000)
  if (title.length < 3) throw new UserError('Xabar sarlavhasini yozing.')
  if (!body) throw new UserError('Xabar matnini yozing.')
  if (!Object.hasOwn(AUDIENCES, v.audience)) throw new UserError('Kimga yuborishni tanlang.')
  return db.transaction(async tx => {
    const [course] = v.courseId ? await tx.select().from(courses).where(and(eq(courses.id, v.courseId), eq(courses.schoolId, schoolId))) : []
    if (v.courseId && !course) throw new UserError('Kurs topilmadi.')
    const [school] = await tx.select({ name: schools.name }).from(schools).where(eq(schools.id, schoolId))
    const ids = await audienceIds(tx, schoolId, v.audience, v.courseId)
    if (!ids.length) throw new UserError('Bu guruhda hozir oʻquvchi yoʻq.')
    await tx.insert(broadcasts).values({ schoolId, courseId: v.courseId, audience: v.audience, title, body, recipients: ids.length })
    await tx.insert(notifications).values(ids.map(userId => ({ userId, title: `${school.name}: ${title}`, body, href: course ? `/kabinet/kurslar/${course.slug}` : '/kabinet' })))
    return ids.length
  })
}

/* Jamoa */

export async function addMember(db: Db, schoolId: number, rawPhone: string, role: string) {
  const phone = parsePhone(rawPhone)
  if (!phone) throw new UserError('Telefon raqamini toʻliq yozing: 90 123 45 67.')
  if (role !== 'manager' && role !== 'curator') throw new UserError('Vazifasini tanlang.')
  const [user] = await db.select().from(users).where(eq(users.phone, phone))
  if (!user) throw new UserError('Bu raqam bilan hisob yoʻq. Avval u kishi saytda roʻyxatdan oʻtsin.')
  const [school] = await db.select().from(schools).where(eq(schools.id, schoolId))
  if (school.ownerId === user.id) throw new UserError('Bu sizning raqamingiz.')
  await db.insert(members).values({ schoolId, userId: user.id, role }).onConflictDoUpdate({ target: [members.schoolId, members.userId], set: { role } })
  await notify(db, user.id, 'Sizni jamoaga qoʻshishdi', school.name, '/ustoz')
}

/* Sharhlar */

export async function saveReview(db: Db, user: User, courseId: number, rating: number, text: string) {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new UserError('Bahoni tanlang.')
  const [row] = await db.select({ e: enrollments, course: courses, school: schools, done: sql<number>`(select count(*) from ${progress} where ${progress.enrollmentId} = ${enrollments.id})::int`,
    total: sql<number>`(select count(*) from ${lessons} join ${modules} on ${modules.id} = ${lessons.moduleId} where ${modules.courseId} = ${courses.id})::int`,
  }).from(enrollments).innerJoin(courses, eq(courses.id, enrollments.courseId)).innerJoin(schools, eq(schools.id, courses.schoolId)).where(and(eq(enrollments.courseId, courseId), eq(enrollments.studentId, user.id)))
  if (row && !rulesOf(row.school).reviews) throw new UserError('Bu maktabda sharhlar yopiq.')
  if (!row || !mayReview(row.done, row.total)) throw new UserError('Sharh yozish uchun kursning kamida uchdan birini oʻting.')
  const value = { rating, text: text.trim().slice(0, 1000) }
  const [had] = await db.select().from(reviews).where(eq(reviews.enrollmentId, row.e.id))
  await db.insert(reviews).values({ enrollmentId: row.e.id, courseId, ...value }).onConflictDoUpdate({ target: reviews.enrollmentId, set: value })
  if (!had) await notifyStaff(db, row.course.schoolId, 'content', `Yangi sharh: ${rating}/5`, `${user.name}: ${value.text || row.course.title}`, `/ustoz/kurslar/${courseId}/sharhlar`)
}
export const mayReview = (done: number, total: number) => total > 0 && done * 3 >= total
