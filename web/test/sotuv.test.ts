import assert from 'node:assert/strict'
import { test } from 'node:test'
import { and, eq } from 'drizzle-orm'
import { cleanTariffs, openPlan, partAccess, placeOrder, remindParts, remindPlan, reviewOrder, saveTariffs, schoolPlans, takeCash } from '../lib/core/commerce.ts'
import { sumParts } from '../lib/parts.ts'
import { askCourse, enrollLead, moveLead, newLeads, noteLead, openedCheckout, schoolLeads } from '../lib/core/leads.ts'
import { DAY } from '../lib/core/people.ts'
import { enrollments, invites, leads, orders, tariffs, type User } from '../lib/schema.ts'
import type { Db } from '../lib/db.ts'
import { person, receipt, sellingCourse, testDb } from './helpers.ts'

test('qismlar summasi va ochiladigan muddat', () => {
  assert.deepEqual([1, 2, 3].map(n => sumParts(1_000_000, 3, n - 1, n)), [333_000, 333_000, 334_000])
  assert.equal(sumParts(1_000_000, 3, 1, 3), 667_000); assert.equal(sumParts(500_000, 1, 0, 1), 500_000)
  const o = { parts: 3, partDays: 30, accessDays: null }
  assert.deepEqual([partAccess({ ...o, part: 1 }, 0), partAccess({ ...o, part: 2 }, 1), partAccess({ ...o, part: 3 }, 2)], [30, 30, null])
  assert.equal(partAccess({ ...o, accessDays: 120, part: 3 }, 2), 60); assert.equal(partAccess({ ...o, accessDays: 120, part: 3 }, 1), 90)
  const t = { name: 'A', price: 900_000, parts: 3, partDays: 30 }
  assert.throws(() => cleanTariffs([{ ...t, accessDays: 60 }]), /90 kunga/); assert.throws(() => cleanTariffs([{ ...t, parts: 13 }]), /12 tagacha/)
  assert.equal(cleanTariffs([{ ...t, price: 0 }])[0].parts, 1)
})

const pay = async (db: Db, u: User, courseId: number, tariffId: number, over = {}) => placeOrder(db, u, { courseId, tariffId, receiptId: await receipt(db, u.id), split: true, ...over })
const daysLeft = async (db: Db, id: number) => { const [e] = await db.select().from(enrollments).where(eq(enrollments.studentId, id)); return e.expiresAt ? Math.round((e.expiresAt.getTime() - Date.now()) / DAY) : null }

test('bo‘lib to‘lash: qismma-qism ochiladi, oxirida muddatsiz', async () => {
  const db = await testDb(), t = await person(db, 'Ustoz P', 'Maktab P'), s = await person(db, 'Xaridor P'), s2 = await person(db, 'Xaridor R')
  const { school, course } = await sellingCourse(db, t.id)
  await saveTariffs(db, course.id, cleanTariffs([{ name: 'Toʻliq', price: 900_000, parts: 3, partDays: 30 }]))
  const [tariff] = await db.select().from(tariffs).where(eq(tariffs.courseId, course.id))
  const approveLast = async (u: User) => { const [o] = await db.select().from(orders).where(and(eq(orders.studentId, u.id), eq(orders.status, 'pending'))); await reviewOrder(db, school.id, o.id, true); return o }
  await pay(db, s, course.id, tariff.id)
  await assert.rejects(pay(db, s, course.id, tariff.id), /tekshirilmoqda/)
  assert.equal((await approveLast(s)).amount, 300_000); assert.equal(await daysLeft(db, s.id), 30)
  // Tarif o'zgarsa ham kelishilgan shart saqlanadi
  await saveTariffs(db, course.id, cleanTariffs([{ name: 'Yangi', price: 2_000_000 }]))
  assert.equal((await openPlan(db, course.id, s.id))!.next, 300_000)
  await pay(db, s, course.id, 0); await approveLast(s); assert.equal(await daysLeft(db, s.id), 60)
  assert.equal(await remindParts(db), 0)
  assert.equal(await remindParts(db, new Date(Date.now() + 58 * DAY)), 1); assert.equal(await remindParts(db, new Date(Date.now() + 58 * DAY)), 0)
  const [plan] = await schoolPlans(db, school.id)
  assert.deepEqual([plan.paid, plan.parts, plan.left, plan.waiting], [2, 3, 300_000, false])
  await assert.rejects(takeCash(db, school.id + 1, plan.orderId), /allaqachon/)
  await takeCash(db, school.id, plan.orderId)
  assert.equal(await daysLeft(db, s.id), null); assert.equal(await openPlan(db, course.id, s.id), null); assert.equal((await schoolPlans(db, school.id)).length, 0)
  await assert.rejects(takeCash(db, school.id, plan.orderId), /allaqachon/)
  await assert.rejects(pay(db, s, course.id, tariff.id), /allaqachon bor/)
  // Qolganini birdan to'lash
  const [t2] = await db.insert(tariffs).values({ courseId: course.id, name: 'B', price: 1_000_000, parts: 3, partDays: 30, accessDays: 120 }).returning()
  await pay(db, s2, course.id, t2.id); await approveLast(s2)
  await pay(db, s2, course.id, 0, { rest: true }); assert.equal((await approveLast(s2)).amount, 667_000)
  assert.equal(await daysLeft(db, s2.id), 120)
  const [p2] = await db.select().from(orders).where(eq(orders.studentId, s2.id))
  await assert.rejects(remindPlan(db, school.id, p2.id), /allaqachon/)
})

test('arizalar: savol, tashlab ketilgan to‘lov, izoh va kursga yozish', async () => {
  const db = await testDb(), t = await person(db, 'Ustoz Q', 'Maktab Q'), s = await person(db, 'Xaridor Q')
  const { school, course } = await sellingCourse(db, t.id)
  await assert.rejects(askCourse(db, course.id, { name: 'A', phone: '901234567' }), /Ismingizni/); await assert.rejects(askCourse(db, course.id, { name: 'Ali', phone: '12' }), /Telefon/)
  await askCourse(db, course.id, { name: 'Ali', phone: '99 111 22 33', question: 'Narxi?' })
  await askCourse(db, course.id, { name: 'Ali', phone: '991112233', question: 'Qachon boshlanadi?' })
  let [l] = await schoolLeads(db, school.id)
  assert.equal(l.question, 'Qachon boshlanadi?'); assert.deepEqual(l.log.map(x => x.text), ['Narxi?'])
  await noteLead(db, school.id, l.id, 'Ustoz Q', { text: 'Qoʻngʻiroq qildim' })
  ;[l] = await schoolLeads(db, school.id); assert.equal(l.stage, 'talk'); assert.equal(l.log.length, 2)
  assert.equal(await newLeads(db, school.id), 0)
  await assert.rejects(moveLead(db, school.id + 1, l.id, 'lost'), /topilmadi/); await assert.rejects(moveLead(db, school.id, l.id, 'toString'), /Holatni/)
  assert.deepEqual(await enrollLead(db, school.id, l.id, ''), { opened: 0, invited: 1, already: 0 })
  assert.equal((await db.select().from(invites)).length, 1); assert.equal((await schoolLeads(db, school.id))[0].stage, 'won')
  // To'lov sahifasini ochgan: yarim soatdan keyin ko'rinadi, sotib olsa o'zi yopiladi
  await openedCheckout(db, course.id, s, 'instagram')
  assert.equal(await newLeads(db, school.id), 0)
  await db.update(leads).set({ updatedAt: new Date(Date.now() - 3600_000) }).where(eq(leads.userId, s.id))
  assert.equal(await newLeads(db, school.id), 1)
  const [tariff] = await db.select().from(tariffs)
  await pay(db, s, course.id, tariff.id); assert.equal(await newLeads(db, school.id), 0, 'cheki tekshirilayotgan odam ariza emas')
  await reviewOrder(db, school.id, (await db.select().from(orders))[0].id, true)
  assert.equal((await db.select().from(leads).where(eq(leads.userId, s.id)))[0].stage, 'won')
})
