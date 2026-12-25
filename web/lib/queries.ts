import 'server-only'
import { and, asc, count, desc, eq, ilike, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm'
import { cache } from 'react'
import type { CourseCardData } from '@/components/card'
import { STALLED_DAYS } from './core/people.ts'
import { getDb } from './db.ts'
import { day, time } from './format.ts'
import { attempts, comments, courses, enrollments, files, groups, invites, lessons, members, modules, notifications, orders, progress, promos, reviews, schools, tariffs, users, works } from './schema.ts'

const price = sql<number | null>`(select min(${tariffs.price}) from ${tariffs} where ${tariffs.courseId} = ${courses.id})`
const tariffCount = sql<number>`(select count(*) from ${tariffs} where ${tariffs.courseId} = ${courses.id})::int`
const lessonCount = sql<number>`(select count(*) from ${lessons} join ${modules} on ${modules.id} = ${lessons.moduleId} where ${modules.courseId} = ${courses.id})::int`
/** Maktab qoidasi yozilmagan bo'lsa yoqiq hisoblanadi. */
const ruleOn = (key: 'catalog' | 'reviews') => sql`coalesce((${schools.rules}->>${sql.raw(`'${key}'`)})::boolean, true)`
const score = sql<number | null>`case when ${ruleOn('reviews')} then (select round(avg(${reviews.rating}), 1) from ${reviews} where ${reviews.courseId} = ${courses.id})::float8 end`
/** Kitob ochilganda ko'rinadigan birinchi darslar. */
const inside = sql<string[]>`array(select l.title from ${lessons} l join ${modules} m on m.id = l.module_id where m.course_id = ${courses.id} order by m.position, l.position limit 4)`
/** Eng arzon bo'lib to'lash: birinchi qismi va qismlar soni. */
const split = sql<{ price: number; parts: number } | null>`(select json_build_object('price', t.price, 'parts', t.parts) from ${tariffs} t where t.course_id = ${courses.id} and t.parts > 1 order by t.price / t.parts limit 1)`
const cardFields = {
  score, inside, summary: courses.summary, level: courses.level, students: sql<number>`(select count(*) from ${enrollments} where ${enrollments.courseId} = ${courses.id})::int`, split,
  id: courses.id, slug: courses.slug, title: courses.title, coverId: courses.coverId, category: courses.category, status: courses.status,
  school: schools.name, palette: schools.palette, price, tariffs: tariffCount, lessons: lessonCount,
}
const studentsIn = sql<number>`(select count(*) from ${enrollments} where ${enrollments.courseId} = ${courses.id})::int`
type Row = { price: number | null; tariffs: number }
const card = <T extends Row>(r: T) => ({ ...r, hasMore: r.tariffs > 1 })

const listed = and(eq(courses.status, 'published'), eq(courses.unlisted, false), eq(schools.approved, true), ruleOn('catalog'))

export const SORTS = { yangi: 'Yangilari', mashhur: 'Koʻp oʻqilgani', arzon: 'Arzonidan', qimmat: 'Qimmatidan' }
export async function catalog({ q, category, level, free, sort, limit = 60 }: { q?: string; category?: string; level?: string; free?: boolean; sort?: string; limit?: number }) {
  const like = q ? `%${q.replace(/[\\%_]/g, '\\$&')}%` : null
  const rows = await (await getDb()).select(cardFields).from(courses).innerJoin(schools, eq(schools.id, courses.schoolId))
    .where(and(listed, category ? eq(courses.category, category) : undefined, level ? eq(courses.level, level) : undefined, free ? sql`${price} = 0` : undefined,
      like ? or(ilike(courses.title, like), ilike(courses.summary, like), ilike(schools.name, like)) : undefined))
    .orderBy(...(sort === 'arzon' ? [sql`${price} asc nulls last`] : sort === 'qimmat' ? [sql`${price} desc nulls last`] : sort === 'mashhur' ? [sql`${studentsIn} desc`] : []), desc(courses.id)).limit(limit)
  return rows.map(card) satisfies CourseCardData[]
}
export async function categories() {
  const rows = await (await getDb()).select({ name: courses.category, n: count() }).from(courses)
    .innerJoin(schools, eq(schools.id, courses.schoolId)).where(and(listed, sql`${courses.category} <> ''`)).groupBy(courses.category).orderBy(desc(count()))
  return rows.map(r => r.name)
}
export async function schoolCourses(schoolId: number, all = false) {
  const rows = await (await getDb()).select({
    ...cardFields,
  }).from(courses).innerJoin(schools, eq(schools.id, courses.schoolId))
    .where(and(eq(courses.schoolId, schoolId), all ? undefined : and(eq(courses.status, 'published'), eq(courses.unlisted, false))))
    .orderBy(desc(courses.id))
  return rows.map(card)
}
/** Ustoz ro'yxati uchun: kurs bo'yicha tekshirilmagan ishlar, o'rtacha o'tilgan qism va shu oygi tushum. */
export async function courseHealth(schoolId: number) {
  const rows = await (await getDb()).select({
    id: courses.id,
    waiting: sql<number>`(select count(*) from ${works} join ${enrollments} on ${enrollments.id} = ${works.enrollmentId} where ${enrollments.courseId} = ${courses.id} and ${works.status} = 'sent')::int`,
    done: sql<number>`(select count(*) from ${progress} join ${enrollments} on ${enrollments.id} = ${progress.enrollmentId} where ${enrollments.courseId} = ${courses.id})::int`,
    income: sql<number>`(select coalesce(sum(${orders.amount}), 0) from ${orders} where ${orders.courseId} = ${courses.id} and ${orders.status} = 'approved' and ${orders.reviewedAt} > now() - interval '30 days')::float8`,
  }).from(courses).innerJoin(schools, eq(schools.id, courses.schoolId)).where(eq(courses.schoolId, schoolId))
  return new Map(rows.map(r => [r.id, r]))
}
export const courseBySlug = cache(async (slug: string) => {
  const [row] = await (await getDb()).select({ course: courses, school: schools, owner: users.name }).from(courses)
    .innerJoin(schools, eq(schools.id, courses.schoolId)).innerJoin(users, eq(users.id, schools.ownerId)).where(eq(courses.slug, slug))
  return row ?? null
})
export const courseTariffs = async (courseId: number) =>
  (await getDb()).select().from(tariffs).where(eq(tariffs.courseId, courseId)).orderBy(tariffs.price, tariffs.id)

export const enrollmentOf = async (userId: number, courseId: number) =>
  (await (await getDb()).select().from(enrollments).where(and(eq(enrollments.studentId, userId), eq(enrollments.courseId, courseId))))[0] ?? null

const doneCount = sql<number>`(select count(*) from ${progress} where ${progress.enrollmentId} = ${enrollments.id})::int`

export const doneBy = async (enrollmentId: number) => (await (await getDb()).select({ n: count() }).from(progress).where(eq(progress.enrollmentId, enrollmentId)))[0].n

export const myCourses = async (userId: number) =>
  (await getDb()).select({ ...cardFields, done: doneCount, certificate: enrollments.certificateCode, expiresAt: enrollments.expiresAt, lastSeenAt: enrollments.lastSeenAt }).from(enrollments)
    .innerJoin(courses, eq(courses.id, enrollments.courseId)).innerJoin(schools, eq(schools.id, courses.schoolId))
    .where(eq(enrollments.studentId, userId)).orderBy(sql`${enrollments.lastSeenAt} desc nulls last`, desc(enrollments.id))

export const myOrders = async (userId: number) =>
  (await getDb()).select({ order: orders, title: courses.title, slug: courses.slug }).from(orders)
    .innerJoin(courses, eq(courses.id, orders.courseId)).where(eq(orders.studentId, userId)).orderBy(desc(orders.id)).limit(20)

export type OrderFilter = { status?: 'pending' | 'approved' | 'rejected'; courseId?: number; q?: string }
export const schoolOrders = async (schoolId: number, f: OrderFilter = {}, limit = 200) => {
  const like = f.q ? `%${f.q.replace(/[\\%_]/g, '\\$&')}%` : null
  return (await getDb()).select({ order: orders, title: courses.title, student: users.name, phone: users.phone, mime: files.mime, promo: promos.code }).from(orders)
    .innerJoin(courses, eq(courses.id, orders.courseId)).innerJoin(users, eq(users.id, orders.studentId))
    .leftJoin(files, eq(files.id, orders.receiptId)).leftJoin(promos, eq(promos.id, orders.promoId))
    .where(and(eq(courses.schoolId, schoolId), f.status ? eq(orders.status, f.status) : undefined, f.courseId ? eq(courses.id, f.courseId) : undefined,
      like ? or(ilike(users.name, like), ilike(users.phone, like)) : undefined)).orderBy(desc(orders.id)).limit(limit)
}

export type StudentRow = Awaited<ReturnType<typeof schoolStudents>>[number]
export const schoolStudents = async (schoolId: number, courseId?: number) => {
  const rows = await (await getDb()).select({
    id: enrollments.id, userId: users.id, name: users.name, phone: users.phone, courseId: courses.id, title: courses.title, createdAt: enrollments.createdAt,
    lastSeenAt: enrollments.lastSeenAt, expiresAt: enrollments.expiresAt, completedAt: enrollments.completedAt, group: groups.name, groupId: enrollments.groupId, done: doneCount, lessons: lessonCount,
  }).from(enrollments).innerJoin(users, eq(users.id, enrollments.studentId)).innerJoin(courses, eq(courses.id, enrollments.courseId)).leftJoin(groups, eq(groups.id, enrollments.groupId))
    .where(and(eq(courses.schoolId, schoolId), courseId ? eq(courses.id, courseId) : undefined)).orderBy(desc(enrollments.id)).limit(5000)
  const now = Date.now()
  return rows.map(r => ({
    ...r, percent: r.lessons ? Math.min(100, Math.round((r.done / r.lessons) * 100)) : 0,
    state: r.expiresAt && r.expiresAt.getTime() <= now ? 'closed' as const : r.completedAt ? 'done' as const
      : now - (r.lastSeenAt ?? r.createdAt).getTime() > STALLED_DAYS * 86400_000 ? 'stalled' as const : r.done ? 'active' as const : 'new' as const,
  }))
}
export const STATES = { new: ['', 'Boshlamagan'], active: ['ok', 'Oʻqiyapti'], stalled: ['warn', 'Toʻxtab qolgan'], done: ['brand', 'Tugatgan'], closed: ['bad', 'Kirishi yopiq'] } as const

export const ORDER_STATES = { pending: ['warn', 'Kutilmoqda'], approved: ['ok', 'Tasdiqlangan'], rejected: ['bad', 'Rad etilgan'] } as const

const plain = (s: string) => s.toLowerCase().replace(/[ʻʼ'’`]/g, '')
export function filterStudents(rows: StudentRow[], sp: Record<string, string | string[] | undefined>) {
  const v = (k: string) => (typeof sp[k] === 'string' ? sp[k].trim() : '')
  const q = plain(v('q')), digits = q.replace(/\D/g, '')
  return rows.filter(r => (!v('kurs') || r.courseId === Number(v('kurs'))) && (!v('kurs') || !v('guruh') || r.groupId === Number(v('guruh')))
    && (!v('holat') || r.state === v('holat')) && (!q || plain(r.name).includes(q) || (digits.length > 2 && r.phone.includes(digits))))
}

export const courseGroups = async (courseId: number) =>
  (await getDb()).select({ id: groups.id, name: groups.name, startsAt: groups.startsAt, open: groups.open, students: sql<number>`(select count(*) from ${enrollments} where ${enrollments.groupId} = ${groups.id})::int` })
    .from(groups).where(eq(groups.courseId, courseId)).orderBy(desc(groups.startsAt))
export const pendingInvites = async (schoolId: number) =>
  (await getDb()).select({ courseId: invites.courseId, phone: invites.phone, name: invites.name, title: courses.title }).from(invites)
    .innerJoin(courses, eq(courses.id, invites.courseId)).where(eq(courses.schoolId, schoolId)).orderBy(desc(invites.createdAt)).limit(500)

export const courseReviews = async (courseId: number, limit = 100) =>
  (await getDb()).select({ r: reviews, name: users.name }).from(reviews).innerJoin(enrollments, eq(enrollments.id, reviews.enrollmentId))
    .innerJoin(users, eq(users.id, enrollments.studentId)).where(eq(reviews.courseId, courseId)).orderBy(desc(reviews.createdAt)).limit(limit)

/** Maktab sahifasidagi sharhlar: matni borlari, eng yaxshi va yangilari oldin. */
export const schoolReviews = async (schoolId: number, limit = 12) =>
  (await getDb()).select({ id: reviews.enrollmentId, name: users.name, rating: reviews.rating, text: reviews.text, course: courses.title }).from(reviews)
    .innerJoin(courses, eq(courses.id, reviews.courseId)).innerJoin(schools, eq(schools.id, courses.schoolId)).innerJoin(enrollments, eq(enrollments.id, reviews.enrollmentId)).innerJoin(users, eq(users.id, enrollments.studentId))
    .where(and(eq(courses.schoolId, schoolId), eq(courses.status, 'published'), ruleOn('reviews'), sql`${reviews.text} <> ''`)).orderBy(desc(reviews.rating), desc(reviews.createdAt)).limit(limit)

/** Jamoadan hech kim javob bermagan savollar. */
export const openQuestions = cache(async (schoolId: number) => {
  const staff = sql`(select ${schools.ownerId} from ${schools} where ${schools.id} = ${schoolId} union select ${members.userId} from ${members} where ${members.schoolId} = ${schoolId})`
  return (await getDb()).select({ id: comments.id, text: comments.text, createdAt: comments.createdAt, author: users.name, lessonId: lessons.id, lesson: lessons.title, course: courses.title, slug: courses.slug })
    .from(comments).innerJoin(users, eq(users.id, comments.authorId)).innerJoin(lessons, eq(lessons.id, comments.lessonId)).innerJoin(modules, eq(modules.id, lessons.moduleId))
    .innerJoin(courses, eq(courses.id, modules.courseId))
    .where(and(eq(courses.schoolId, schoolId), isNull(comments.parentId), sql`${comments.authorId} not in ${staff}`,
      sql`not exists (select 1 from ${comments} r where r.parent_id = ${comments.id} and r.author_id in ${staff})`)).orderBy(asc(comments.id)).limit(100)
})

export const studentCount = async (schoolId: number) =>
  (await (await getDb()).select({ n: sql<number>`count(distinct ${enrollments.studentId})::int` }).from(enrollments)
    .innerJoin(courses, eq(courses.id, enrollments.courseId)).where(eq(courses.schoolId, schoolId)))[0].n

/** Ustoz jamoasini kutayotgan ishlar. */
export const queue = cache(async (schoolId: number) => {
  const db = await getDb()
  const [[a], [b], q, [w]] = await Promise.all([
    db.select({ n: count() }).from(orders).innerJoin(courses, eq(courses.id, orders.courseId))
      .where(and(eq(courses.schoolId, schoolId), eq(orders.status, 'pending'))),
    db.select({ n: count() }).from(attempts).innerJoin(lessons, eq(lessons.id, attempts.lessonId)).innerJoin(modules, eq(modules.id, lessons.moduleId))
      .innerJoin(courses, eq(courses.id, modules.courseId)).where(and(eq(courses.schoolId, schoolId), eq(attempts.pending, true))),
    openQuestions(schoolId),
    db.select({ n: count() }).from(works).innerJoin(lessons, eq(lessons.id, works.lessonId)).innerJoin(modules, eq(modules.id, lessons.moduleId))
      .innerJoin(courses, eq(courses.id, modules.courseId)).where(and(eq(courses.schoolId, schoolId), eq(works.status, 'sent'))),
  ])
  return { receipts: a.n, works: b.n + w.n, questions: q.length }
})

/** Maktabda yaqinda nima bo'ldi: sotuv, yozilish, tugatish va sharhlar bitta ro'yxatda. */
export async function recentActivity(schoolId: number, money: boolean, limit = 7) {
  const db = await getDb(), mine = eq(courses.schoolId, schoolId)
  const [sold, joined, done, said] = await Promise.all([
    money ? db.select({ name: users.name, course: courses.title, at: orders.reviewedAt, amount: orders.amount }).from(orders).innerJoin(courses, eq(courses.id, orders.courseId)).innerJoin(users, eq(users.id, orders.studentId))
      .where(and(mine, eq(orders.status, 'approved'), isNotNull(orders.reviewedAt))).orderBy(desc(orders.reviewedAt)).limit(limit) : [],
    db.select({ id: enrollments.id, name: users.name, course: courses.title, at: enrollments.createdAt }).from(enrollments).innerJoin(courses, eq(courses.id, enrollments.courseId)).innerJoin(users, eq(users.id, enrollments.studentId))
      .where(and(mine, money ? ne(enrollments.source, 'order') : undefined)).orderBy(desc(enrollments.createdAt)).limit(limit),
    db.select({ id: enrollments.id, name: users.name, course: courses.title, at: enrollments.completedAt }).from(enrollments).innerJoin(courses, eq(courses.id, enrollments.courseId)).innerJoin(users, eq(users.id, enrollments.studentId))
      .where(and(mine, isNotNull(enrollments.completedAt))).orderBy(desc(enrollments.completedAt)).limit(limit),
    db.select({ id: enrollments.id, name: users.name, course: courses.title, at: reviews.createdAt, rating: reviews.rating }).from(reviews).innerJoin(enrollments, eq(enrollments.id, reviews.enrollmentId)).innerJoin(courses, eq(courses.id, reviews.courseId)).innerJoin(users, eq(users.id, enrollments.studentId))
      .where(mine).orderBy(desc(reviews.createdAt)).limit(limit),
  ])
  return [
    ...sold.map(x => ({ kind: 'sold' as const, name: x.name, course: x.course, at: x.at!, amount: x.amount, href: '/ustoz/sotuvlar' })),
    ...joined.map(x => ({ kind: 'joined' as const, name: x.name, course: x.course, at: x.at, href: `/ustoz/oquvchilar/${x.id}` })),
    ...done.map(x => ({ kind: 'done' as const, name: x.name, course: x.course, at: x.at!, href: `/ustoz/oquvchilar/${x.id}` })),
    ...said.map(x => ({ kind: 'said' as const, name: x.name, course: x.course, at: x.at, rating: x.rating, href: `/ustoz/oquvchilar/${x.id}` })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, limit)
}

export const recentNotifications = async (userId: number, limit = 12) =>
  (await getDb()).select().from(notifications).where(eq(notifications.userId, userId)).orderBy(desc(notifications.id)).limit(limit)
export async function bellItems(userId: number, limit = 12) {
  const [rows, [{ n }]] = await Promise.all([recentNotifications(userId, limit),
    (await getDb()).select({ n: count() }).from(notifications).where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))])
  return { unread: n, items: rows.map(r => ({ id: r.id, title: r.title, body: r.body, href: r.href, when: `${day(r.createdAt)}, ${time(r.createdAt)}`, fresh: !r.readAt })) }
}
export const staffIds = async (schoolId: number) => {
  const db = await getDb()
  const [[s], m] = await Promise.all([db.select({ id: schools.ownerId }).from(schools).where(eq(schools.id, schoolId)), db.select({ id: members.userId }).from(members).where(eq(members.schoolId, schoolId))])
  return new Set([s?.id, ...m.map(x => x.id)])
}
