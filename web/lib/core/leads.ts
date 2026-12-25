import { and, desc, eq, sql } from 'drizzle-orm'
import type { Db } from '../db.ts'
import { UserError } from '../errors.ts'
import { parsePhone, showPhone } from '../format.ts'
import { courses, leads, orders, schools, type Lead, type User } from '../schema.ts'
import { rulesOf } from '../site.ts'
import { cleanDays, cleanSource } from './commerce.ts'
import { notifyStaff, type Tx } from './notify.ts'
import { addStudents } from './people.ts'

export type Stage = Lead['stage']
export const STAGES: Record<Stage, string> = { new: 'Yangi', talk: 'Gaplashilmoqda', later: 'Keyinroq', won: 'Kursga yozildi', lost: 'Olmadi' }
/** To'lov sahifasini ochgan odam hali to'layotgan bo'lishi mumkin: shuncha daqiqadan keyin ko'rinadi. */
const CART_WAIT = 30

export async function askCourse(db: Db, courseId: number, v: { name: unknown; phone: unknown; question?: unknown; source?: unknown; user?: User | null }) {
  const name = String(v.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 80), phone = parsePhone(String(v.phone ?? '')), question = String(v.question ?? '').trim().slice(0, 1000)
  if (name.length < 2) throw new UserError('Ismingizni yozing.')
  if (!phone) throw new UserError('Telefon raqamini toʻliq yozing: 90 123 45 67.')
  const [row] = await db.select({ course: courses, school: schools }).from(courses).innerJoin(schools, eq(schools.id, courses.schoolId)).where(eq(courses.id, courseId))
  if (!row || row.course.status !== 'published' || !row.school.approved || !rulesOf(row.school).leads) throw new UserError('Bu kursga hozir ariza qabul qilinmayapti.')
  const now = new Date()
  // Raqam xaritasidagi eski savol yo'qolmaydi: yozuvlar tarixiga ko'chadi
  await db.insert(leads).values({ schoolId: row.school.id, courseId, userId: v.user?.id, kind: 'form', name, phone, question, source: cleanSource(v.source) }).onConflictDoUpdate({
    target: [leads.courseId, leads.phone], set: {
      name, kind: 'form', question: question || sql`${leads.question}`, updatedAt: now, userId: v.user?.id ?? sql`${leads.userId}`,
      stage: sql`case when ${leads.stage} = 'talk' then 'talk' else 'new' end`,
      log: sql`case when ${leads.question} <> '' and ${question} <> '' then ${leads.log} || jsonb_build_array(jsonb_build_object('at', to_jsonb(${leads.updatedAt}), 'by', ${leads.name}, 'text', ${leads.question})) else ${leads.log} end`,
    },
  })
  await notifyStaff(db, row.school.id, 'sales', 'Yangi ariza', `${name}, ${showPhone(phone)}. ${row.course.title}${question ? `: ${question}` : ''}`, '/ustoz/arizalar')
}

/** Kirgan foydalanuvchi to'lov sahifasini ochdi. Oldingi ariza bor bo'lsa, unga tegmaydi. */
export async function openedCheckout(db: Db, courseId: number, user: User, source: string) {
  const [course] = await db.select({ schoolId: courses.schoolId }).from(courses).where(eq(courses.id, courseId))
  if (course) await db.insert(leads).values({ schoolId: course.schoolId, courseId, userId: user.id, kind: 'cart', name: user.name, phone: user.phone, source: cleanSource(source) })
    .onConflictDoUpdate({ target: [leads.courseId, leads.phone], set: { updatedAt: new Date(), userId: user.id }, setWhere: eq(leads.stage, 'new') })
}

const paying = sql<boolean>`exists (select 1 from ${orders} o where o.course_id = ${leads.courseId} and o.student_id = ${leads.userId} and o.status = 'pending')`
const ripe = sql`(${leads.kind} = 'form' or (${leads.updatedAt} < now() - make_interval(mins => ${CART_WAIT}) and not ${paying}))`
export async function schoolLeads(db: Tx, schoolId: number, courseId?: number) {
  const rows = await db.select({ lead: leads, course: courses.title, paying }).from(leads).innerJoin(courses, eq(courses.id, leads.courseId))
    .where(and(eq(leads.schoolId, schoolId), courseId ? eq(leads.courseId, courseId) : undefined, sql`(${ripe} or ${leads.stage} <> 'new')`)).orderBy(desc(leads.updatedAt)).limit(500)
  return rows.map(r => ({ ...r.lead, course: r.course, paying: r.paying }))
}
export type LeadRow = Awaited<ReturnType<typeof schoolLeads>>[number]
export const newLeads = async (db: Tx, schoolId: number) =>
  (await db.select({ n: sql<number>`count(*)::int` }).from(leads).where(and(eq(leads.schoolId, schoolId), sql`((${leads.stage} = 'new' and ${ripe}) or (${leads.stage} in ('talk', 'later') and ${leads.callAt} <= now()))`)))[0].n

async function ownLead(db: Tx, schoolId: number, id: number) {
  const [row] = await db.select({ lead: leads, course: courses }).from(leads).innerJoin(courses, eq(courses.id, leads.courseId)).where(and(eq(leads.id, id), eq(leads.schoolId, schoolId)))
  if (!row) throw new UserError('Ariza topilmadi.')
  return row
}
export async function moveLead(db: Db, schoolId: number, id: number, stage: string) {
  if (!Object.hasOwn(STAGES, stage)) throw new UserError('Holatni tanlang.')
  await ownLead(db, schoolId, id)
  await db.update(leads).set({ stage: stage as Stage, ...((stage === 'won' || stage === 'lost') && { callAt: null }) }).where(eq(leads.id, id))
}
export async function noteLead(db: Db, schoolId: number, id: number, by: string, v: { text?: string; callAt?: string }) {
  const { lead } = await ownLead(db, schoolId, id), text = (v.text ?? '').trim().slice(0, 1000)
  const callAt = v.callAt ? new Date(`${v.callAt}T09:00:00+05:00`) : null
  if (callAt && Number.isNaN(callAt.getTime())) throw new UserError('Sanani tanlang.')
  const moved = (callAt?.getTime() ?? 0) !== (lead.callAt?.getTime() ?? 0)
  if (!text && !moved) throw new UserError('Izoh yozing yoki qoʻngʻiroq kunini tanlang.')
  await db.update(leads).set({
    callAt, stage: lead.stage === 'new' ? 'talk' : lead.stage, ...(text && { log: [...lead.log, { at: new Date().toISOString(), by, text }].slice(-60) }),
  }).where(eq(leads.id, id))
}
export async function dropLead(db: Db, schoolId: number, id: number) {
  await ownLead(db, schoolId, id)
  await db.delete(leads).where(eq(leads.id, id))
}
/** Pulni naqd yoki boshqa yo'l bilan olgan bo'lsa: arizadan to'g'ri kursga yozadi. */
export async function enrollLead(db: Db, schoolId: number, id: number, days: unknown) {
  const { lead } = await ownLead(db, schoolId, id)
  const r = await addStudents(db, schoolId, lead.courseId, `${lead.phone} ${lead.name}`, cleanDays(days))
  await db.update(leads).set({ stage: 'won', callAt: null }).where(eq(leads.id, id))
  return r
}
