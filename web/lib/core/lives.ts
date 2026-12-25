import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lt, lte, or, sql } from 'drizzle-orm'
import type { Db } from '../db.ts'
import { UserError } from '../errors.ts'
import { day, tashkent, time } from '../format.ts'
import { EARLY, LATE, liveHost, liveState } from '../live.ts'
import { courses, enrollments, groups, lives, liveVisits, members, notifications, schools, users, type Live, type User } from '../schema.ts'
import type { Tx } from './notify.ts'
import { DAY } from './people.ts'

const MIN = 60_000
export const LIVE_HREF = '/kabinet/jonli'
export const liveWhen = (d: Date) => `${day(d)}, ${time(d)}`

const https = (v: unknown, what: string) => {
  const raw = String(v ?? '').trim().slice(0, 500), url = /^https?:\/\//.test(raw) ? raw.replace(/^http:/, 'https:') : `https://${raw}`
  if (!raw || !URL.canParse(url) || !new URL(url).hostname.includes('.')) throw new UserError(what)
  return url
}

export type LiveInput = { courseId?: unknown; groupId?: unknown; title?: unknown; note?: unknown; url?: unknown; date?: unknown; time?: unknown; minutes?: unknown; weeks?: unknown; days?: unknown }
function cleanLive(v: LiveInput) {
  const title = String(v.title ?? '').trim().slice(0, 120), d = String(v.date ?? ''), t = String(v.time ?? '')
  if (title.length < 2) throw new UserError('Dars mavzusini yozing.')
  const startsAt = new Date(`${d}T${t}:00+05:00`)
  if (!/^\d{4}-\d\d-\d\d$/.test(d) || !/^\d\d:\d\d$/.test(t) || Number.isNaN(startsAt.getTime())) throw new UserError('Sana va vaqtni tanlang.')
  const minutes = Number(v.minutes)
  if (!Number.isInteger(minutes) || minutes < 10 || minutes > 480) throw new UserError('Davomiyligi 10 dan 480 daqiqagacha boʻladi.')
  return { title, startsAt, minutes, note: String(v.note ?? '').trim().slice(0, 1000), url: https(v.url, 'Dars havolasini toʻliq qoʻying: Zoom, Google Meet, Telegram yoki YouTube.') }
}

/** Takrorlanadigan darslar: birinchi sanadan boshlab `weeks` hafta, tanlangan hafta kunlarida. 0 = dushanba. */
export function liveDates(first: Date, weeks: number, days: number[]) {
  const own = (tashkent(first).getUTCDay() + 6) % 7, monday = first.getTime() - own * DAY
  const set = [...new Set([own, ...days])].filter(d => Number.isInteger(d) && d >= 0 && d < 7).sort((a, b) => a - b)
  return Array.from({ length: weeks }, (_, w) => set.map(d => new Date(monday + (w * 7 + d) * DAY))).flat().filter(d => d >= first)
}

const audience = (l: Pick<Live, 'courseId' | 'groupId'>) => and(eq(enrollments.courseId, l.courseId), l.groupId ? eq(enrollments.groupId, l.groupId) : undefined, or(isNull(enrollments.expiresAt), gt(enrollments.expiresAt, new Date())))
async function tell(db: Tx, l: Pick<Live, 'courseId' | 'groupId'>, title: string, body: string) {
  const rows = await db.select({ id: enrollments.studentId }).from(enrollments).where(audience(l))
  if (rows.length) await db.insert(notifications).values(rows.map(r => ({ userId: r.id, title, body: body.slice(0, 300), href: LIVE_HREF })))
  return rows.length
}
async function ownLive(db: Tx, schoolId: number, id: number) {
  const [row] = await db.select({ live: lives, course: courses }).from(lives).innerJoin(courses, eq(courses.id, lives.courseId)).where(and(eq(lives.id, id), eq(courses.schoolId, schoolId)))
  if (!row) throw new UserError('Jonli dars topilmadi.')
  return row
}

export async function createLives(db: Db, schoolId: number, input: LiveInput, now = new Date()) {
  const v = cleanLive(input), courseId = Number(input.courseId) || 0, groupId = Number(input.groupId) || null, weeks = Number(input.weeks) || 1
  if (v.startsAt <= now) throw new UserError('Boshlanish vaqti oʻtib ketgan. Kelajakdagi vaqtni tanlang.')
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 26) throw new UserError('Takrorlash 1 dan 26 haftagacha boʻladi.')
  const [course] = await db.select().from(courses).where(and(eq(courses.id, courseId), eq(courses.schoolId, schoolId)))
  if (!course) throw new UserError('Kursni tanlang.')
  if (groupId && !(await db.select({ id: groups.id }).from(groups).where(and(eq(groups.id, groupId), eq(groups.courseId, courseId)))).length) throw new UserError('Guruh shu kursniki emas.')
  const dates = weeks > 1 ? liveDates(v.startsAt, weeks, Array.isArray(input.days) ? input.days.map(Number) : []) : [v.startsAt]
  return db.transaction(async tx => {
    await tx.insert(lives).values(dates.map(startsAt => ({ ...v, startsAt, courseId, groupId })))
    const people = await tell(tx, { courseId, groupId }, dates.length > 1 ? `${dates.length} ta jonli dars belgilandi` : 'Jonli dars belgilandi', `${v.title}. ${dates.length > 1 ? 'Birinchisi ' : ''}${liveWhen(v.startsAt)}. ${course.title}`)
    return { made: dates.length, people }
  })
}

export async function editLive(db: Db, schoolId: number, id: number, input: LiveInput, now = new Date()) {
  const { live, course } = await ownLive(db, schoolId, id), v = cleanLive(input), moved = v.startsAt.getTime() !== live.startsAt.getTime()
  if (moved && v.startsAt <= now) throw new UserError('Yangi vaqt oʻtib ketgan. Kelajakdagi vaqtni tanlang.')
  await db.update(lives).set({ ...v, ...(moved && { remindedAt: null }) }).where(eq(lives.id, id))
  if (moved && !live.cancelled) await tell(db, live, 'Jonli dars vaqti oʻzgardi', `${v.title}. Yangi vaqti: ${liveWhen(v.startsAt)}. ${course.title}`)
}
export async function cancelLive(db: Db, schoolId: number, id: number, cancelled: boolean, now = new Date()) {
  const { live, course } = await ownLive(db, schoolId, id)
  if (live.cancelled === cancelled) return
  await db.update(lives).set({ cancelled }).where(eq(lives.id, id))
  if (live.startsAt > now) await tell(db, live, cancelled ? 'Jonli dars bekor qilindi' : 'Jonli dars boʻladi', `${live.title}, ${liveWhen(live.startsAt)}. ${course.title}`)
}
export async function dropLive(db: Db, schoolId: number, id: number) {
  await ownLive(db, schoolId, id)
  await db.delete(lives).where(eq(lives.id, id))
}
export async function saveRecording(db: Db, schoolId: number, id: number, raw: string) {
  const { live, course } = await ownLive(db, schoolId, id), recording = raw.trim() ? https(raw, 'Yozuv havolasini toʻliq qoʻying.') : ''
  await db.update(lives).set({ recording }).where(eq(lives.id, id))
  if (recording && !live.recording) await tell(db, live, 'Jonli dars yozuvi tayyor', `${live.title}. ${course.title}`)
}
export async function markVisit(db: Db, schoolId: number, id: number, enrollmentId: number, came: boolean) {
  const { live } = await ownLive(db, schoolId, id)
  const [e] = await db.select({ id: enrollments.id }).from(enrollments).where(and(eq(enrollments.id, enrollmentId), eq(enrollments.courseId, live.courseId)))
  if (!e) throw new UserError('Oʻquvchi topilmadi.')
  if (came) await db.insert(liveVisits).values({ liveId: id, enrollmentId }).onConflictDoNothing()
  else await db.delete(liveVisits).where(and(eq(liveVisits.liveId, id), eq(liveVisits.enrollmentId, enrollmentId)))
}

/** Darsga kirish: vaqti kelgan bo'lsa havolani beradi va kelganini yozib qo'yadi. */
export async function joinLive(db: Db, user: User, id: number, now = new Date()) {
  const [row] = await db.select({ live: lives, schoolId: courses.schoolId, ownerId: schools.ownerId }).from(lives).innerJoin(courses, eq(courses.id, lives.courseId)).innerJoin(schools, eq(schools.id, courses.schoolId)).where(eq(lives.id, id))
  if (!row) throw new UserError('Jonli dars topilmadi.')
  const staff = row.ownerId === user.id || (await db.select({ id: members.userId }).from(members).where(and(eq(members.schoolId, row.schoolId), eq(members.userId, user.id)))).length > 0
  if (staff) return row.live.url
  const [e] = await db.select({ id: enrollments.id }).from(enrollments).where(and(audience(row.live), eq(enrollments.studentId, user.id)))
  if (!e) throw new UserError('Bu dars sizning kursingizda emas.')
  const state = liveState(row.live, now)
  if (state === 'cancelled') throw new UserError('Dars bekor qilingan.')
  if (state === 'over') throw new UserError('Dars tugagan.')
  if (state === 'soon') throw new UserError(`Havola dars boshlanishidan ${EARLY} daqiqa oldin ochiladi.`)
  await db.insert(liveVisits).values({ liveId: id, enrollmentId: e.id }).onConflictDoNothing()
  return row.live.url
}

const came = sql<number>`(select count(*) from ${liveVisits} v where v.live_id = ${lives.id})::int`
/** Darsda kutilganlar: o'sha payt kursda bo'lganlar. Keyin yozilgan o'quvchiga "kelmadi" deyilmaydi, muddati keyin tugagani esa ro'yxatdan tushmaydi. */
const expected = sql<number>`(select count(*) from ${enrollments} e where e.course_id = ${lives.courseId} and (${lives.groupId} is null or e.group_id = ${lives.groupId}) and (e.expires_at is null or e.expires_at > least(now(), ${lives.startsAt})) and e.created_at <= ${lives.startsAt} + make_interval(mins => ${lives.minutes}))::int`
export const schoolLives = (db: Tx, schoolId: number, past: boolean, limit = 100) => {
  const edge = sql`now() - make_interval(mins => ${lives.minutes} + ${LATE})`
  return db.select({ live: lives, course: courses.title, group: groups.name, palette: schools.palette, came, expected }).from(lives).innerJoin(courses, eq(courses.id, lives.courseId)).innerJoin(schools, eq(schools.id, courses.schoolId)).leftJoin(groups, eq(groups.id, lives.groupId))
    .where(and(eq(courses.schoolId, schoolId), past ? sql`${lives.startsAt} <= ${edge}` : sql`${lives.startsAt} > ${edge}`)).orderBy(past ? desc(lives.startsAt) : asc(lives.startsAt)).limit(limit)
}

/** Bitta dars va kelishi kerak bo'lganlar. Keyin guruhi o'zgargan, lekin kelgan o'quvchi ham ko'rinadi. */
export async function attendance(db: Tx, schoolId: number, id: number) {
  const { live, course } = await ownLive(db, schoolId, id)
  const [group] = live.groupId ? await db.select({ name: groups.name }).from(groups).where(eq(groups.id, live.groupId)) : []
  const rows = await db.select({ id: enrollments.id, name: users.name, phone: users.phone, at: liveVisits.createdAt }).from(enrollments).innerJoin(users, eq(users.id, enrollments.studentId))
    .leftJoin(liveVisits, and(eq(liveVisits.enrollmentId, enrollments.id), eq(liveVisits.liveId, id)))
    .where(and(eq(enrollments.courseId, live.courseId), or(isNotNull(liveVisits.liveId), and(live.groupId ? eq(enrollments.groupId, live.groupId) : undefined,
      lte(enrollments.createdAt, new Date(live.startsAt.getTime() + live.minutes * MIN)), or(isNull(enrollments.expiresAt), gt(enrollments.expiresAt, new Date(Math.min(Date.now(), live.startsAt.getTime())))))))).orderBy(asc(users.name))
  return { live, course, group: group?.name ?? null, rows }
}

/** O'quvchining jonli darslari. Havolaning o'zi berilmaydi: u faqat kirish tugmasidan ochiladi. */
export async function myLives(db: Tx, userId: number, now = new Date()) {
  const rows = await db.select({ live: lives, course: courses.title, slug: courses.slug, school: schools.name, palette: schools.palette, group: groups.name, came: liveVisits.createdAt, since: enrollments.createdAt }).from(lives).innerJoin(courses, eq(courses.id, lives.courseId)).innerJoin(schools, eq(schools.id, courses.schoolId))
    .innerJoin(enrollments, and(eq(enrollments.courseId, lives.courseId), eq(enrollments.studentId, userId), or(isNull(lives.groupId), eq(lives.groupId, enrollments.groupId)), or(isNull(enrollments.expiresAt), gt(enrollments.expiresAt, now))))
    .leftJoin(groups, eq(groups.id, lives.groupId)).leftJoin(liveVisits, and(eq(liveVisits.liveId, lives.id), eq(liveVisits.enrollmentId, enrollments.id)))
    .where(gt(lives.startsAt, new Date(now.getTime() - 120 * DAY))).orderBy(asc(lives.startsAt)).limit(400)
  return rows.map(({ live: { url, ...l }, since, ...r }) => ({ ...r, ...l, host: liveHost(url), state: liveState(l, now), came: !!r.came, before: l.startsAt.getTime() + l.minutes * MIN < since.getTime() }))
}
export type MyLive = Awaited<ReturnType<typeof myLives>>[number]

/** Bir soat ichida boshlanadigan darslar haqida eslatadi. Har dars uchun bir marta. */
export async function remindLives(db: Db, now = new Date()) {
  const soon = await db.update(lives).set({ remindedAt: now }).where(and(isNull(lives.remindedAt), eq(lives.cancelled, false), gt(lives.startsAt, now), lt(lives.startsAt, new Date(now.getTime() + 60 * MIN)))).returning()
  const names = new Map((soon.length ? await db.select({ id: courses.id, title: courses.title }).from(courses).where(inArray(courses.id, soon.map(l => l.courseId))) : []).map(c => [c.id, c.title]))
  for (const l of soon) await tell(db, l, `Jonli dars ${time(l.startsAt)} da boshlanadi`, `${l.title}. ${names.get(l.courseId)}`)
  return soon.length
}
