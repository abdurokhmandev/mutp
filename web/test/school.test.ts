import assert from 'node:assert/strict'
import test, { before } from 'node:test'
import { and, desc, eq } from 'drizzle-orm'
import { createPromo, discounted, findPromo, placeOrder, reviewOrder } from '../lib/core/commerce.ts'
import * as learn from '../lib/core/learning.ts'
import { deliver } from '../lib/core/notify.ts'
import * as people from '../lib/core/people.ts'
import * as stats from '../lib/core/stats.ts'
import type { Db } from '../lib/db.ts'
import { UserError } from '../lib/errors.ts'
import { checkType } from '../lib/file-rules.ts'
import { cleanQuestions } from '../lib/quiz.ts'
import { attempts, enrollments, files, groups, invites, lessons, members, notifications, orders, tariffs, users } from '../lib/schema.ts'
import { person, receipt, sellingCourse, testDb } from './helpers.ts'

let db: Db
before(async () => { db = await testDb() })
const enrollmentOf = async (userId: number, courseId: number) =>
  (await db.select().from(enrollments).where(and(eq(enrollments.studentId, userId), eq(enrollments.courseId, courseId))))[0]
const days = (n: number) => new Date(Date.now() + n * people.DAY)

test('promokod: chegirma, chegara, muddat va begona maktab', async () => {
  const t = await person(db, 'Ustoz', 'Promo A')
  const { school, course, tariff } = await sellingCourse(db, t.id, 199_900)
  const other = await sellingCourse(db, (await person(db, 'Begona', 'Promo B')).id)
  const base = { courseId: null, maxUses: 1, expiresAt: null }
  await createPromo(db, school.id, { ...base, code: 'yoz-20', percent: 20 })
  await assert.rejects(createPromo(db, school.id, { ...base, code: 'YOZ20', percent: 10 }), /sizda bor/)
  await assert.rejects(createPromo(db, school.id, { ...base, code: 'HAMMASI', percent: 100 }), /95/)
  await assert.rejects(createPromo(db, school.id, { ...base, code: 'BEGONA', percent: 10, courseId: other.course.id }), /topilmadi/)
  await assert.rejects(findPromo(db, other.school.id, other.course.id, 'YOZ20'), /yoʻq/)
  const buy = async (promo: string) => { const s = await person(db, 'Talaba'); return placeOrder(db, s, { courseId: course.id, tariffId: tariff.id, receiptId: await receipt(db, s.id), promo, source: 'Insta gram!' }) }
  assert.equal(await buy('yoz20'), 'pending')
  const [o] = await db.select().from(orders).where(eq(orders.courseId, course.id))
  assert.deepEqual([o.amount, o.discount, o.source], [159_900, 40_000, 'instagram'])
  await assert.rejects(buy('YOZ20'), /ishlatib boʻlingan/)
  await reviewOrder(db, school.id, o.id, false, 'Summa kam')
  assert.equal(await buy('YOZ20'), 'pending', 'rad etilgan toʻlov promokodni band qilmaydi')
  assert.equal(discounted(1500, { percent: 95 }), 1000)
})

test('kirish muddati: tugaydi, dars yopiladi, qayta sotib olinadi', async () => {
  const [t, s] = [await person(db, 'Ustoz', 'Muddat'), await person(db, 'Talaba')]
  const { school, course, tariff, mod } = await sellingCourse(db, t.id)
  await db.update(tariffs).set({ accessDays: 30 }).where(eq(tariffs.id, tariff.id))
  const [lesson] = await db.insert(lessons).values({ moduleId: mod.id, title: 'Bir', position: 0 }).returning()
  const buy = async () => {
    await placeOrder(db, s, { courseId: course.id, tariffId: tariff.id, receiptId: await receipt(db, s.id) })
    const o = (await db.select().from(orders).where(eq(orders.studentId, s.id))).find(o => o.status === 'pending')!
    await reviewOrder(db, school.id, o.id, true)
  }
  await buy()
  const e = await enrollmentOf(s.id, course.id)
  assert.equal(Math.round((e.expiresAt!.getTime() - Date.now()) / people.DAY), 30)
  await assert.rejects(buy(), /allaqachon bor/)
  await db.update(enrollments).set({ expiresAt: days(-1) }).where(eq(enrollments.id, e.id))
  assert.equal((await learn.openLesson(db, s, lesson.id))!.allowed, false)
  await assert.rejects(learn.completeLesson(db, s, lesson.id), /muddati tugagan/)
  await buy()
  assert.equal((await learn.openLesson(db, s, lesson.id))!.allowed, true)
  await people.setAccess(db, school.id, e.id, null)
  await people.enroll(db, course.id, s.id, { source: 'manual', accessDays: 5 })
  assert.equal((await enrollmentOf(s.id, course.id)).expiresAt, null, 'muddatsiz kirish qisqarmaydi')
})

test('guruh va sana boʻyicha ochiladigan darslar', async () => {
  const [t, s] = [await person(db, 'Ustoz', 'Oqim'), await person(db, 'Talaba')]
  const { school, course, tariff, mod } = await sellingCourse(db, t.id, 0)
  const [l1, l2] = await db.insert(lessons).values([{ moduleId: mod.id, title: 'Bir', position: 0 }, { moduleId: mod.id, title: 'Ikki', position: 1, openAfterDays: 3 }]).returning()
  const [g] = await db.insert(groups).values({ courseId: course.id, name: 'Yanvar', startsAt: days(2) }).returning()
  await placeOrder(db, s, { courseId: course.id, tariffId: tariff.id, receiptId: null })
  const e = await enrollmentOf(s.id, course.id)
  assert.equal(e.groupId, g.id)
  assert.equal((await learn.openLesson(db, s, l1.id))!.allowed, false, 'guruh hali boshlanmagan')
  await assert.rejects(learn.completeLesson(db, s, l1.id), /hali ochilmagan/)
  await people.setGroup(db, school.id, e.id, null)
  assert.equal((await learn.openLesson(db, s, l1.id))!.allowed, true)
  const second = (await learn.openLesson(db, s, l2.id))!
  assert.equal(second.allowed, false)
  assert.equal(Math.round((second.dates.get(l2.id)!.getTime() - Date.now()) / people.DAY), 3)
  await assert.rejects(people.setGroup(db, school.id, e.id, 9999), /Guruh topilmadi/)
})

test('roʻyxatdan qoʻshish: hisobi borga darhol, yoʻqqa kirganda', async () => {
  const [t, s] = [await person(db, 'Ustoz', 'Roʻyxat'), await person(db, 'Bor')]
  const { school, course } = await sellingCourse(db, t.id)
  const other = await sellingCourse(db, (await person(db, 'Begona', 'Boshqa')).id)
  const list = `+${s.phone} Bor\n97 111 22 33, Aziza Olimova\n`
  await assert.rejects(people.addStudents(db, other.school.id, course.id, list, null), /Kursni tanlang/)
  await assert.rejects(people.addStudents(db, school.id, course.id, 'Aziza', null), /1-qatorda/)
  assert.deepEqual(await people.addStudents(db, school.id, course.id, list, 10), { opened: 1, invited: 1, already: 0 })
  assert.deepEqual(await people.addStudents(db, school.id, course.id, list, 10), { opened: 0, invited: 1, already: 1 })
  assert.equal((await db.select().from(invites).where(eq(invites.courseId, course.id)))[0].name, 'Aziza Olimova')
  const [late] = await db.insert(users).values({ phone: '998971112233', name: 'Aziza', passwordHash: 'x' }).returning()
  assert.equal(await people.claimInvites(db, late), 1)
  assert.ok((await enrollmentOf(late.id, course.id)).expiresAt)
  assert.equal(await people.claimInvites(db, late), 0)
})

test('jamoa: kurator darsni koʻradi, xaridor boʻla olmaydi', async () => {
  const [t, c] = [await person(db, 'Ustoz', 'Jamoa'), await person(db, 'Kurator')]
  const { school, course, tariff, mod } = await sellingCourse(db, t.id, 0)
  const [l] = await db.insert(lessons).values({ moduleId: mod.id, title: 'Bir', position: 0 }).returning()
  await assert.rejects(people.addMember(db, school.id, t.phone, 'curator'), /sizning raqamingiz/)
  await assert.rejects(people.addMember(db, school.id, c.phone, 'owner'), /Vazifasini/)
  await people.addMember(db, school.id, c.phone, 'curator')
  assert.equal((await db.select().from(members)).length, 1)
  assert.equal((await learn.openLesson(db, c, l.id))!.isStaff, true)
  await assert.rejects(placeOrder(db, c, { courseId: course.id, tariffId: tariff.id, receiptId: null }), /sizning maktabingiz/)
})

test('fayl topshirish: faqat oʻzining shu kursga yuklagan fayli', async () => {
  const [t, s] = [await person(db, 'Ustoz', 'Fayl'), await person(db, 'Talaba')]
  const { course, tariff, mod, school } = await sellingCourse(db, t.id, 0)
  const questions = cleanQuestions([{ kind: 'file', text: 'Chizmangizni yuklang' }])
  const [l] = await db.insert(lessons).values({ moduleId: mod.id, title: 'Uy vazifa', position: 0, questions }).returning()
  await placeOrder(db, s, { courseId: course.id, tariffId: tariff.id, receiptId: null })
  const file = async (ownerId: number) => (await db.insert(files).values({ ownerId, access: 'work', courseId: course.id, name: 'chizma.pdf', mime: 'application/pdf', size: 1 }).returning())[0].id
  const send = (id: string) => learn.submitQuiz(db, s, l.id, { [questions[0].id]: id })
  await assert.rejects(send(''), /fayl qilib yuklang/)
  await assert.rejects(send(await file(t.id)), /qayta yuklang/)
  assert.equal((await send(await file(s.id))).pending, true)
  const [a] = await db.select().from(attempts).where(eq(attempts.lessonId, l.id))
  assert.equal(a.longAnswers[0].file!.name, 'chizma.pdf')
  const told = async () => (await db.select().from(notifications).where(eq(notifications.userId, s.id)).orderBy(desc(notifications.id)))[0]
  await learn.reviewAttempt(db, school.id, a.id, { [questions[0].id]: false }, 'Chizgʻich bilan chizing')
  assert.deepEqual([(await told()).title, (await told()).body], ['Ishni qayta topshiring', 'Uy vazifa\nChizgʻich bilan chizing'])
  await send(await file(s.id))
  const [again] = await db.select().from(attempts).where(and(eq(attempts.lessonId, l.id), eq(attempts.pending, true)))
  await learn.reviewAttempt(db, school.id, again.id, { [questions[0].id]: true }, '')
  assert.deepEqual([(await told()).title, (await told()).body], ['Ishingiz qabul qilindi', 'Uy vazifa'])
  assert.ok((await enrollmentOf(s.id, course.id)).completedAt)
  await people.saveReview(db, s, course.id, 5, 'Zoʻr')
  await people.saveReview(db, s, course.id, 4, 'Yaxshi')
  assert.deepEqual(await stats.rating(db, course.id), { avg: 4, n: 1 })
})

test('fayl turi: telefon formatlari faqat oʻquvchi ishiga', () => {
  for (const name of ['IMG_1.MOV', 'IMG_2.HEIC', 'ovoz.aac']) {
    assert.ok(checkType(name, 'work').max > 0)
    assert.throws(() => checkType(name, 'course'), /yuklab boʻlmaydi/)
  }
  for (const access of ['public', 'course', 'receipt', 'work'] as const) for (const name of ['a.html', 'a.svg', 'a.exe', 'constructor', '']) assert.throws(() => checkType(name, access), UserError)
  assert.throws(() => checkType('chek.mp4', 'receipt'), /Chek/)
})

test('xabar yuborish faqat oʻz oʻquvchilariga boradi, Telegramga bir marta chiqadi', async () => {
  const [t, a, b] = [await person(db, 'Ustoz', 'Xabar'), await person(db, 'Anvar'), await person(db, 'Bahor')]
  const { school, course, tariff } = await sellingCourse(db, t.id, 0)
  for (const s of [a, b]) await placeOrder(db, s, { courseId: course.id, tariffId: tariff.id, receiptId: null })
  await db.update(enrollments).set({ createdAt: days(-20) }).where(and(eq(enrollments.studentId, b.id), eq(enrollments.courseId, course.id)))
  await assert.rejects(people.saveReview(db, a, course.id, 5, ''), /uchdan birini/)
  assert.deepEqual(await people.audienceIds(db, school.id, 'stalled', null), [b.id])
  await assert.rejects(people.broadcast(db, school.id, { audience: 'done', courseId: null, title: 'Salom', body: 'x' }), /oʻquvchi yoʻq/)
  assert.equal(await people.broadcast(db, school.id, { audience: 'all', courseId: course.id, title: 'Yangi dars', body: 'Kiring' }), 2)
  await db.update(notifications).set({ sentAt: new Date() }).where(eq(notifications.userId, b.id))
  await db.update(users).set({ telegramChatId: '77' }).where(eq(users.id, a.id))
  const sent: string[] = []
  const send = async (chat: string, text: string) => { sent.push(`${chat}:${text}`) }
  await Promise.all([deliver(db, send), deliver(db, send)])
  assert.deepEqual(sent, ['77:Xabar: Yangi dars\nKiring'])
})

test('statistika: kunlar, voronka va manbalar', async () => {
  const [t, s] = [await person(db, 'Ustoz', 'Raqamlar'), await person(db, 'Talaba')]
  const { school, course, tariff } = await sellingCourse(db, t.id, 100_000)
  for (const src of ['telegram', 'telegram', '']) await stats.countView(db, course.id, src)
  await placeOrder(db, s, { courseId: course.id, tariffId: tariff.id, receiptId: await receipt(db, s.id), source: 'telegram' })
  const [o] = await db.select().from(orders).where(eq(orders.courseId, course.id))
  await reviewOrder(db, school.id, o.id, true)
  const scope = { schoolId: school.id }
  const byDay = await stats.revenueByDay(db, scope, 7)
  assert.equal(byDay.length, 7)
  assert.deepEqual(byDay.at(-1), { day: stats.isoDay(new Date()), amount: 100_000, sales: 1 })
  const f = await stats.funnel(db, scope, 7)
  assert.deepEqual([f.views, f.sent, f.paid], [3, 1, 1])
  assert.deepEqual(f.sources[0], { source: 'telegram', views: 2, sent: 1, paid: 1, amount: 100_000 })
  const sum = await stats.totals(db, scope, 7)
  assert.deepEqual([sum.amount, sum.amountPrev, sum.sales, sum.joined, sum.students, sum.stalled], [100_000, 0, 1, 1, 1, 0])
  assert.equal((await stats.topCourses(db, school.id, 7))[0].sales, 1)
})
