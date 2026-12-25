import { and, asc, count, desc, eq, gt, isNull, lt, ne, or, sql } from 'drizzle-orm'
import type { Db } from '../db.ts'
import { UserError } from '../errors.ts'
import { day, som } from '../format.ts'
import { sumParts } from '../parts.ts'
import { courses, enrollments, files, members, orders, promos, schools, tariffs, users, type Promo, type User } from '../schema.ts'
import { notify, notifyStaff, type Tx } from './notify.ts'
import { DAY, enroll, isActive } from './people.ts'

export async function placeOrder(
  db: Db, student: User, input: { courseId: number; tariffId: number; receiptId: string | null; promo?: string; source?: string; split?: boolean; rest?: boolean },
): Promise<'enrolled' | 'pending'> {
  return db.transaction(async tx => {
    // Kurs qatori qulflanadi: oxirgi o'ringa ikki kishi bir vaqtda yozilib qolmaydi
    const [course] = await tx.select().from(courses).where(eq(courses.id, input.courseId)).for('update')
    if (!course) throw new UserError('Bu kurs hozir sotuvda emas.')
    // Bo'lib to'layotgan odam kurs sotuvdan olinsa ham qolgan qismini to'lay oladi
    const plan = await openPlan(tx, course.id, student.id)
    if (plan) {
      const part = input.rest ? plan.parts : plan.paid + 1, receipt = await freshReceipt(tx, student.id, input.receiptId)
      const amount = sumParts(plan.total, plan.parts, plan.paid, part)
      const [row] = await tx.insert(orders).values({
        courseId: course.id, studentId: student.id, tariffName: plan.tariffName, amount, accessDays: plan.accessDays, source: plan.source,
        part, parts: plan.parts, partDays: plan.partDays, total: plan.total, receiptId: receipt.id,
      }).onConflictDoNothing().returning()
      if (!row) throw new UserError('Chekingiz allaqachon tekshirilmoqda.')
      await tx.update(files).set({ courseId: course.id }).where(eq(files.id, receipt.id))
      await notifyStaff(tx, course.schoolId, 'sales', 'Yangi chek', `${student.name} · ${course.title} · ${som(amount)} · ${part}/${plan.parts}-qism`, '/ustoz/tekshirish')
      return 'pending'
    }
    if (course.status !== 'published') throw new UserError('Bu kurs hozir sotuvda emas.')
    const [school] = await tx.select().from(schools).where(eq(schools.id, course.schoolId))
    if (!school.approved) throw new UserError('Bu kurs hozir sotuvda emas.')
    const [staff] = await tx.select().from(members).where(and(eq(members.schoolId, school.id), eq(members.userId, student.id)))
    if (school.ownerId === student.id || staff) throw new UserError('Bu sizning maktabingiz kursi, uni sotib olish shart emas.')
    const [mine] = await tx.select().from(enrollments).where(and(eq(enrollments.courseId, course.id), eq(enrollments.studentId, student.id)))
    if (mine && isActive(mine)) throw new UserError('Bu kurs sizda allaqachon bor.')
    await assertSeat(tx, course.id, course.seatLimit)

    const [tariff] = await tx.select().from(tariffs)
      .where(and(eq(tariffs.id, input.tariffId), eq(tariffs.courseId, course.id)))
    if (!tariff) throw new UserError('Tarifni tanlang.')
    if (tariff.price === 0) {
      if (mine) throw new UserError('Kursga kirish muddatingiz tugagan. Davom etish uchun ustozga yozing.')
      await enroll(tx, course.id, student.id, { source: 'free', accessDays: tariff.accessDays })
      return 'enrolled'
    }
    if (!school.cardNumber) throw new UserError('Ustoz hali toʻlov kartasini kiritmagan.')
    const promo = input.promo?.trim() ? await findPromo(tx, school.id, course.id, input.promo, true) : null
    const total = discounted(tariff.price, promo), parts = input.split && tariff.parts > 1 ? tariff.parts : 1
    const amount = sumParts(total, parts, 0, 1), receipt = await freshReceipt(tx, student.id, input.receiptId)

    const inserted = await tx.insert(orders).values({
      courseId: course.id, studentId: student.id, tariffName: tariff.name, amount, discount: tariff.price - total, part: 1, parts, partDays: tariff.partDays, total,
      promoId: promo?.id, accessDays: tariff.accessDays, source: cleanSource(input.source), receiptId: receipt.id,
    }).onConflictDoNothing().returning()
    if (!inserted.length) throw new UserError('Chekingiz allaqachon tekshirilmoqda.')
    // Chek kursga bog'lanadi: uni endi shu maktab ko'ra oladi va qayta ishlatib bo'lmaydi
    await tx.update(files).set({ courseId: course.id }).where(eq(files.id, receipt.id))
    await notifyStaff(tx, school.id, 'sales', 'Yangi chek', `${student.name} · ${course.title} · ${som(amount)}${parts > 1 ? ` · 1/${parts}-qism` : ''}`, '/ustoz/tekshirish')
    return 'pending'
  })
}

async function freshReceipt(tx: Tx, studentId: number, id: string | null) {
  const [receipt] = id ? await tx.select().from(files).where(and(eq(files.id, id), eq(files.ownerId, studentId), eq(files.access, 'receipt'), isNull(files.courseId))) : []
  if (!receipt) throw new UserError('Toʻlov chekini yuklang.')
  return receipt
}

/* Bo'lib to'lash */

export type Plan = { orderId: number; tariffName: string; paid: number; parts: number; partDays: number; total: number; accessDays: number | null; source: string; next: number; left: number }
/** To'lanmagan qismi bor reja: oxirgi tasdiqlangan to'lovdan aniqlanadi. */
export async function openPlan(db: Tx, courseId: number, studentId: number): Promise<Plan | null> {
  const [o] = await db.select().from(orders).where(and(eq(orders.courseId, courseId), eq(orders.studentId, studentId), eq(orders.status, 'approved'))).orderBy(desc(orders.id)).limit(1)
  return o && o.part < o.parts ? planFrom(o) : null
}
const planFrom = (o: typeof orders.$inferSelect): Plan => ({
  orderId: o.id, tariffName: o.tariffName, paid: o.part, parts: o.parts, partDays: o.partDays, total: o.total, accessDays: o.accessDays, source: o.source,
  next: sumParts(o.total, o.parts, o.part, o.part + 1), left: sumParts(o.total, o.parts, o.part, o.parts),
})
/** Shu to'lov kursni necha kunga ochadi; null = muddatsiz. Oxirgi qism tarifning to'liq muddatini yetkazib beradi. */
export function partAccess(o: { part: number; parts: number; partDays: number; accessDays: number | null }, before: number) {
  if (o.parts === 1) return o.accessDays
  if (o.part < o.parts) return o.partDays * (o.part - before)
  return o.accessDays === null ? null : Math.max(o.partDays * (o.parts - before), o.accessDays - o.partDays * before)
}

const lastPaid = sql`${orders.id} = (select max(o.id) from ${orders} o where o.course_id = ${orders.courseId} and o.student_id = ${orders.studentId} and o.status = 'approved')`
/** Maktabdagi tugallanmagan rejalar, muddati yaqini tepada. */
export async function schoolPlans(db: Tx, schoolId: number) {
  const rows = await db.select({ order: orders, course: courses.title, name: users.name, phone: users.phone, enrollmentId: enrollments.id, dueAt: enrollments.expiresAt,
    waiting: sql<boolean>`exists (select 1 from ${orders} w where w.course_id = ${orders.courseId} and w.student_id = ${orders.studentId} and w.status = 'pending')` })
    .from(orders).innerJoin(courses, eq(courses.id, orders.courseId)).innerJoin(users, eq(users.id, orders.studentId)).innerJoin(enrollments, and(eq(enrollments.courseId, orders.courseId), eq(enrollments.studentId, orders.studentId)))
    .where(and(eq(courses.schoolId, schoolId), sql`${orders.part} < ${orders.parts}`, lastPaid)).orderBy(asc(enrollments.expiresAt))
  return rows.map(({ order, ...r }) => ({ ...r, ...planFrom(order), studentId: order.studentId }))
}
/** O'quvchi hali to'lab tugatmagan kurslar. */
export const owedCourses = async (db: Tx, studentId: number) =>
  new Set((await db.select({ id: orders.courseId }).from(orders).where(and(eq(orders.studentId, studentId), sql`${orders.part} < ${orders.parts}`, lastPaid))).map(o => o.id))
async function ownPlan(tx: Tx, schoolId: number, orderId: number) {
  const [row] = await tx.select({ order: orders, course: courses }).from(orders).innerJoin(courses, eq(courses.id, orders.courseId))
    .where(and(eq(orders.id, orderId), eq(courses.schoolId, schoolId), sql`${orders.part} < ${orders.parts}`, lastPaid)).for('update', { of: orders })
  if (!row || row.order.status !== 'approved') throw new UserError('Bu qism allaqachon toʻlangan.')
  return { ...row, plan: planFrom(row.order) }
}
/** Ustoz keyingi qismni naqd oldi: chek kerak emas. */
export async function takeCash(db: Db, schoolId: number, orderId: number) {
  await db.transaction(async tx => {
    const { order: o, course, plan } = await ownPlan(tx, schoolId, orderId), part = plan.paid + 1
    if ((await tx.select({ id: orders.id }).from(orders).where(and(eq(orders.courseId, course.id), eq(orders.studentId, o.studentId), eq(orders.status, 'pending')))).length) throw new UserError('Oʻquvchi shu qism uchun chek yuborgan. Avval uni koʻrib chiqing.')
    await tx.insert(orders).values({ courseId: course.id, studentId: o.studentId, tariffName: o.tariffName, amount: plan.next, accessDays: o.accessDays, source: o.source, part, parts: o.parts, partDays: o.partDays, total: o.total, status: 'approved', reviewedAt: new Date() })
    await enroll(tx, course.id, o.studentId, { source: 'order', accessDays: partAccess({ ...o, part }, plan.paid), extend: true })
    await notify(tx, o.studentId, `${part}/${o.parts}-toʻlov qabul qilindi`, `${course.title}. ${som(plan.next)}`, '/kabinet/tolovlar')
  })
}
const askNext = (tx: Tx, studentId: number, course: { title: string; slug: string }, plan: Plan, dueAt: Date | null) => notify(tx, studentId, `${plan.paid + 1}/${plan.parts}-toʻlov vaqti keldi`,
  `${course.title}. ${som(plan.next)}${dueAt ? (dueAt > new Date() ? `, ${day(dueAt)}gacha` : '. Kurs toʻlovdan keyin yana ochiladi') : ''}`, `/k/${course.slug}/olish`)
export async function remindPlan(db: Db, schoolId: number, orderId: number) {
  await db.transaction(async tx => {
    const { order: o, course, plan } = await ownPlan(tx, schoolId, orderId)
    if (o.remindedAt && Date.now() - o.remindedAt.getTime() < DAY) throw new UserError('Oxirgi bir kunda eslatilgan. Ertaga yana eslatishingiz mumkin.')
    const [e] = await tx.select({ dueAt: enrollments.expiresAt }).from(enrollments).where(and(eq(enrollments.courseId, course.id), eq(enrollments.studentId, o.studentId)))
    await tx.update(orders).set({ remindedAt: new Date() }).where(eq(orders.id, o.id))
    await askNext(tx, o.studentId, course, plan, e?.dueAt ?? null)
  })
}
/** Uch kun ichida muddati keladigan qismlar haqida o'zi eslatadi. Har qism uchun bir marta. */
export async function remindParts(db: Db, now = new Date()) {
  const due = await db.select({ order: orders, course: courses, dueAt: enrollments.expiresAt }).from(orders).innerJoin(courses, eq(courses.id, orders.courseId))
    .innerJoin(enrollments, and(eq(enrollments.courseId, orders.courseId), eq(enrollments.studentId, orders.studentId)))
    .where(and(eq(orders.status, 'approved'), sql`${orders.part} < ${orders.parts}`, isNull(orders.remindedAt), lastPaid, lt(enrollments.expiresAt, new Date(now.getTime() + 3 * DAY)),
      sql`not exists (select 1 from ${orders} w where w.course_id = ${orders.courseId} and w.student_id = ${orders.studentId} and w.status = 'pending')`)).limit(200)
  for (const { order: o, course, dueAt } of due) {
    const mine = await db.update(orders).set({ remindedAt: now }).where(and(eq(orders.id, o.id), isNull(orders.remindedAt))).returning({ id: orders.id })
    if (mine.length) await askNext(db, o.studentId, course, planFrom(o), dueAt)
  }
  return due.length
}

export const cleanSource = (v: unknown) => String(v ?? '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24)

async function assertSeat(tx: Tx, courseId: number, limit: number | null) {
  if (!limit) return
  const [{ n }] = await tx.select({ n: count() }).from(enrollments)
    .where(and(eq(enrollments.courseId, courseId), or(isNull(enrollments.expiresAt), gt(enrollments.expiresAt, new Date()))))
  if (n >= limit) throw new UserError('Kursda boʻsh oʻrin qolmagan.')
}

export async function reviewOrder(db: Db, schoolId: number, orderId: number, approve: boolean, reason = '') {
  await db.transaction(async tx => {
    const [row] = await tx.select({ order: orders, course: courses }).from(orders)
      .innerJoin(courses, eq(courses.id, orders.courseId))
      .where(and(eq(orders.id, orderId), eq(courses.schoolId, schoolId))).for('update', { of: orders })
    if (!row) throw new UserError('Chek topilmadi.')
    if (row.order.status !== 'pending') throw new UserError('Bu chek allaqachon koʻrib chiqilgan.')
    if (!approve && !reason.trim()) throw new UserError('Rad etish sababini yozing, oʻquvchi uni koʻradi.')
    const { order: o } = row, before = approve && o.part > 1 ? (await openPlan(tx, o.courseId, o.studentId))?.paid ?? o.part - 1 : 0
    await tx.update(orders).set({
      status: approve ? 'approved' : 'rejected', rejectReason: approve ? '' : reason.trim().slice(0, 200), reviewedAt: new Date(),
    }).where(eq(orders.id, orderId))
    if (approve) await enroll(tx, row.course.id, row.order.studentId, { source: 'order', accessDays: partAccess(o, before), extend: o.parts > 1 })
    await notify(tx, row.order.studentId, approve ? o.part > 1 ? `${o.part}/${o.parts}-toʻlov qabul qilindi` : 'Kurs ochildi' : 'Chek rad etildi',
      approve ? row.course.title : `${row.course.title}: ${reason.trim()}`,
      approve ? `/oqish/${row.course.slug}` : `/k/${row.course.slug}/olish`)
  })
}

/* Promokodlar */

export const promoCode = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20)
export const discounted = (price: number, promo: Pick<Promo, 'percent'> | null) =>
  promo ? Math.max(1000, Math.round((price * (100 - promo.percent)) / 100 / 100) * 100) : price

/** Ishlatilgan soni rad etilmagan to'lovlardan hisoblanadi, alohida hisoblagich yo'q. */
export const promoUses = sql<number>`(select count(*) from ${orders} where ${orders.promoId} = ${promos.id} and ${orders.status} <> 'rejected')::int`

export async function findPromo(db: Tx, schoolId: number, courseId: number, code: string, lock = false) {
  const query = db.select().from(promos).where(and(eq(promos.schoolId, schoolId), eq(promos.code, promoCode(code))))
  const [promo] = await (lock ? query.for('update') : query)
  if (!promo || !promo.active || (promo.courseId && promo.courseId !== courseId)) throw new UserError('Bunday promokod yoʻq.')
  if (promo.expiresAt && promo.expiresAt <= new Date()) throw new UserError('Promokod muddati tugagan.')
  if (promo.maxUses) {
    const [{ n }] = await db.select({ n: promoUses }).from(promos).where(eq(promos.id, promo.id))
    if (n >= promo.maxUses) throw new UserError('Promokod ishlatib boʻlingan.')
  }
  return promo
}

export async function createPromo(db: Db, schoolId: number, v: { code: string; percent: number; courseId: number | null; maxUses: number | null; expiresAt: Date | null }) {
  const code = promoCode(v.code)
  if (code.length < 3) throw new UserError('Kod kamida 3 ta lotin harfi yoki raqamdan iborat boʻlsin.')
  if (!Number.isInteger(v.percent) || v.percent < 1 || v.percent > 95) throw new UserError('Chegirma 1 dan 95 foizgacha boʻladi.')
  if (v.maxUses !== null && (!Number.isInteger(v.maxUses) || v.maxUses < 1 || v.maxUses > 100_000)) throw new UserError('Necha marta ishlatilishini butun son bilan yozing.')
  if (v.expiresAt && !(v.expiresAt > new Date())) throw new UserError('Tugash sanasi kelajakda boʻlsin.')
  if (v.courseId && !(await db.select({ id: courses.id }).from(courses).where(and(eq(courses.id, v.courseId), eq(courses.schoolId, schoolId)))).length)
    throw new UserError('Kurs topilmadi.')
  const [row] = await db.insert(promos).values({ ...v, code, schoolId }).onConflictDoNothing().returning()
  if (!row) throw new UserError('Bu kod sizda bor, boshqasini yozing.')
}

/* Tariflar */

export type TariffInput = { id?: number; name: string; price: number; oldPrice: number | null; accessDays?: number | null; parts?: number; partDays?: number; description: string }

export function cleanTariffs(input: unknown): TariffInput[] {
  if (!Array.isArray(input) || !input.length || input.length > 4) throw new UserError('1 tadan 4 tagacha tarif kiriting.')
  return input.map((t, i) => {
    const name = String(t?.name ?? '').trim().slice(0, 40)
    const price = Number(t?.price)
    const oldPrice = t?.oldPrice ? Number(t.oldPrice) : null
    if (!name) throw new UserError(`${i + 1}-tarif nomini yozing.`)
    if (!Number.isInteger(price) || price < 0 || price > 1_000_000_000 || (price > 0 && price < 1000))
      throw new UserError(`"${name}" narxi 0 (bepul) yoki kamida 1 000 soʻm boʻlsin.`)
    if (oldPrice !== null && (!Number.isInteger(oldPrice) || oldPrice <= price || oldPrice > 1_000_000_000))
      throw new UserError(`"${name}" tarifida eski narx yangisidan katta boʻlishi kerak.`)
    const accessDays = cleanDays(t?.accessDays), parts = price && t?.parts ? Number(t.parts) : 1, partDays = parts > 1 ? Number(t?.partDays ?? 30) : 30
    if (!Number.isInteger(parts) || parts < 1 || parts > 12) throw new UserError(`"${name}": toʻlovni 2 tadan 12 tagacha qismga boʻlish mumkin.`)
    if (parts > 1 && price < parts * 1000) throw new UserError(`"${name}": har bir qism kamida 1 000 soʻm boʻlsin.`)
    if (!Number.isInteger(partDays) || partDays < 7 || partDays > 180) throw new UserError(`"${name}": qismlar orasi 7 dan 180 kungacha boʻladi.`)
    if (parts > 1 && accessDays && accessDays < parts * partDays) throw new UserError(`"${name}": ${parts} ta qism ${parts * partDays} kunga choʻziladi, kirish muddati undan qisqa boʻlmasin.`)
    return { id: Number.isInteger(t?.id) ? t.id : undefined, name, price, oldPrice, accessDays, parts, partDays, description: String(t?.description ?? '').trim().slice(0, 300) }
  })
}
export function cleanDays(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  if (!Number.isInteger(n) || n < 1 || n > 3650) throw new UserError('Kirish muddati 1 kundan 3650 kungacha boʻladi.')
  return n
}

export async function saveTariffs(db: Db, courseId: number, rows: TariffInput[]) {
  await db.transaction(async tx => {
    const existing = await tx.select().from(tariffs).where(eq(tariffs.courseId, courseId)).orderBy(asc(tariffs.id))
    const known = new Set(existing.map(t => t.id))
    const keep = new Set(rows.map(r => r.id).filter(id => id && known.has(id)))
    for (const t of existing) if (!keep.has(t.id)) await tx.delete(tariffs).where(eq(tariffs.id, t.id))
    for (const { id, ...row } of rows) {
      if (id && keep.delete(id)) await tx.update(tariffs).set(row).where(eq(tariffs.id, id))
      else await tx.insert(tariffs).values({ ...row, courseId })
    }
  })
}

export async function slugTaken(db: Tx, slug: string, exceptId = 0) {
  return (await db.select({ id: courses.id }).from(courses).where(and(eq(courses.slug, slug), ne(courses.id, exceptId)))).length > 0
}
