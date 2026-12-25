import { and, asc, avg, count, eq, gte, sql } from 'drizzle-orm'
import type { Db } from '../db.ts'
import { tashkent } from '../format.ts'
import { attempts, courses, enrollments, lessons, modules, orders, progress, reviews, views } from '../schema.ts'
import { DAY, stalledWhere } from './people.ts'

export const isoDay = (d: Date) => tashkent(d).toISOString().slice(0, 10)
/** Toshkent bo'yicha `days` kunlik oraliqning boshi, bugun ham kiradi. */
export const since = (days: number) => new Date(Date.parse(`${isoDay(new Date())}T00:00:00+05:00`) - (days - 1) * DAY)
const paid = eq(orders.status, 'approved')
const sum = sql<number>`coalesce(sum(${orders.amount}), 0)::float8`
type Scope = { schoolId: number; courseId?: number }
const inScope = ({ schoolId, courseId }: Scope) => and(eq(courses.schoolId, schoolId), courseId ? eq(courses.id, courseId) : undefined)

export async function revenueByDay(db: Db, scope: Scope, days: number) {
  const from = since(days)
  const day = sql<string>`to_char(${orders.reviewedAt} at time zone 'Asia/Tashkent', 'YYYY-MM-DD')`
  const rows = await db.select({ day, amount: sum, sales: sql<number>`(count(*) filter (where ${orders.part} = 1))::int` }).from(orders).innerJoin(courses, eq(courses.id, orders.courseId))
    .where(and(inScope(scope), paid, gte(orders.reviewedAt, from))).groupBy(day)
  const map = new Map(rows.map(r => [r.day, r]))
  return Array.from({ length: days }, (_, i) => {
    const day = isoDay(new Date(from.getTime() + i * DAY))
    return { day, amount: map.get(day)?.amount ?? 0, sales: map.get(day)?.sales ?? 0 }
  })
}

/** Shu davr va undan oldingi xuddi shunday davr. */
export async function totals(db: Db, scope: Scope, days: number) {
  const from = since(days), before = new Date(from.getTime() - days * DAY)
  const now = sql`>= ${from.toISOString()}::timestamptz`, prev = sql`< ${from.toISOString()}::timestamptz`
  const [[o], [e], [s]] = await Promise.all([
    db.select({
      amount: sql<number>`coalesce(sum(${orders.amount}) filter (where ${orders.reviewedAt} ${now}), 0)::float8`,
      amountPrev: sql<number>`coalesce(sum(${orders.amount}) filter (where ${orders.reviewedAt} ${prev}), 0)::float8`,
      // Bo'lib to'lashning keyingi qismlari yangi sotuv emas
      sales: sql<number>`(count(*) filter (where ${orders.reviewedAt} ${now} and ${orders.part} = 1))::int`, salesPrev: sql<number>`(count(*) filter (where ${orders.reviewedAt} ${prev} and ${orders.part} = 1))::int`,
      payments: sql<number>`(count(*) filter (where ${orders.reviewedAt} ${now}))::int`,
    }).from(orders).innerJoin(courses, eq(courses.id, orders.courseId)).where(and(inScope(scope), paid, gte(orders.reviewedAt, before))),
    db.select({
      joined: sql<number>`(count(*) filter (where ${enrollments.createdAt} ${now}))::int`, joinedPrev: sql<number>`(count(*) filter (where ${enrollments.createdAt} ${prev} and ${enrollments.createdAt} >= ${before.toISOString()}::timestamptz))::int`,
      active: sql<number>`(count(distinct ${enrollments.studentId}) filter (where ${enrollments.lastSeenAt} ${now}))::int`,
      students: sql<number>`count(distinct ${enrollments.studentId})::int`, done: sql<number>`count(${enrollments.completedAt})::int`, all: count(),
    }).from(enrollments).innerJoin(courses, eq(courses.id, enrollments.courseId)).where(inScope(scope)),
    db.select({ n: count() }).from(enrollments).innerJoin(courses, eq(courses.id, enrollments.courseId)).where(and(inScope(scope), stalledWhere())),
  ])
  return { ...o, ...e, stalled: s.n }
}

/** Ko'rdi, chek yubordi, to'ladi. Manbalar bo'yicha ham. */
export async function funnel(db: Db, scope: Scope, days: number) {
  const from = since(days)
  const [seen, bought] = await Promise.all([
    db.select({ source: views.source, n: sql<number>`sum(${views.n})::int` }).from(views).innerJoin(courses, eq(courses.id, views.courseId))
      .where(and(inScope(scope), gte(views.day, isoDay(from)))).groupBy(views.source),
    db.select({ source: orders.source, sent: sql<number>`(count(*) filter (where ${orders.part} = 1))::int`, paid: sql<number>`(count(*) filter (where ${paid} and ${orders.part} = 1))::int`, amount: sql<number>`coalesce(sum(${orders.amount}) filter (where ${paid}), 0)::float8` })
      .from(orders).innerJoin(courses, eq(courses.id, orders.courseId)).where(and(inScope(scope), gte(orders.createdAt, from))).groupBy(orders.source),
  ])
  const sources = [...new Set([...seen.map(s => s.source), ...bought.map(b => b.source)])].map(source => {
    const b = bought.find(x => x.source === source)
    return { source, views: seen.find(s => s.source === source)?.n ?? 0, sent: b?.sent ?? 0, paid: b?.paid ?? 0, amount: b?.amount ?? 0 }
  }).sort((a, b) => b.amount - a.amount || b.views - a.views)
  const add = (k: 'views' | 'sent' | 'paid') => sources.reduce((n, s) => n + s[k], 0)
  return { views: add('views'), sent: add('sent'), paid: add('paid'), sources }
}

/** Har darsni nechta o'quvchi tugatgan: qayerda to'xtab qolishayotgani ko'rinadi. */
export async function lessonFunnel(db: Db, courseId: number) {
  const [[{ n: students }], rows] = await Promise.all([
    db.select({ n: count() }).from(enrollments).where(eq(enrollments.courseId, courseId)),
    db.select({
      id: lessons.id, title: lessons.title, module: modules.title,
      done: sql<number>`(select count(*) from ${progress} where ${progress.lessonId} = ${lessons.id})::int`,
      score: sql<number | null>`(select round(avg(${attempts.score})) from ${attempts} where ${attempts.lessonId} = ${lessons.id} and not ${attempts.pending})::int`,
    }).from(lessons).innerJoin(modules, eq(modules.id, lessons.moduleId)).where(eq(modules.courseId, courseId))
      .orderBy(asc(modules.position), asc(modules.id), asc(lessons.position), asc(lessons.id)),
  ])
  return { students, rows }
}

export async function topCourses(db: Db, schoolId: number, days: number) {
  return db.select({ id: courses.id, title: courses.title, amount: sum, sales: sql<number>`(count(*) filter (where ${orders.part} = 1))::int` }).from(orders).innerJoin(courses, eq(courses.id, orders.courseId))
    .where(and(eq(courses.schoolId, schoolId), paid, gte(orders.reviewedAt, since(days)))).groupBy(courses.id).orderBy(sql`sum(${orders.amount}) desc`).limit(6)
}

export async function rating(db: Db, courseId: number) {
  const [r] = await db.select({ avg: avg(reviews.rating).mapWith(Number), n: count() }).from(reviews).where(eq(reviews.courseId, courseId))
  return { avg: r.avg ?? 0, n: r.n }
}

export const countView = (db: Db, courseId: number, source: string) =>
  db.insert(views).values({ courseId, day: isoDay(new Date()), source })
    .onConflictDoUpdate({ target: [views.courseId, views.day, views.source], set: { n: sql`${views.n} + 1` } })
