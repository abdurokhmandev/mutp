import assert from 'node:assert/strict'
import test, { before } from 'node:test'
import { eq } from 'drizzle-orm'
import * as acc from '../lib/core/account.ts'
import { placeOrder, reviewOrder } from '../lib/core/commerce.ts'
import * as learn from '../lib/core/learning.ts'
import { deliver } from '../lib/core/notify.ts'
import type { Db } from '../lib/db.ts'
import { cleanQuestions } from '../lib/quiz.ts'
import { enrollments, lessons, notifications, orders, users } from '../lib/schema.ts'
import { person, receipt, sellingCourse, testDb } from './helpers.ts'

let db: Db
before(async () => { db = await testDb() })

test('chek yuborish, begona ustoz, tasdiqlash', async () => {
  const [t, other, s] = [await person(db, 'Ustoz', 'Maktab A'), await person(db, 'Begona', 'Maktab B'), await person(db, 'Talaba')]
  const { course, tariff, school } = await sellingCourse(db, t.id)
  const foreign = (await sellingCourse(db, other.id)).school
  const buy = (receiptId: string | null) => placeOrder(db, s, { courseId: course.id, tariffId: tariff.id, receiptId })
  await assert.rejects(buy(null), /chekini yuklang/)
  await assert.rejects(buy(await receipt(db, other.id)), /chekini yuklang/)
  const mine = await receipt(db, s.id)
  assert.equal(await buy(mine), 'pending')
  await assert.rejects(buy(await receipt(db, s.id)), /allaqachon tekshirilmoqda/)
  const [order] = await db.select().from(orders).where(eq(orders.studentId, s.id))
  assert.equal(order.amount, 200_000)
  await assert.rejects(reviewOrder(db, foreign.id, order.id, true), /topilmadi/)
  await assert.rejects(reviewOrder(db, school.id, order.id, false, ' '), /sababini/)
  await reviewOrder(db, school.id, order.id, false, 'Summa kam')
  await assert.rejects(buy(mine), /chekini yuklang/, 'eski chek qayta ishlamaydi')
  await buy(await receipt(db, s.id))
  const second = (await db.select().from(orders).where(eq(orders.studentId, s.id))).find(o => o.status === 'pending')!
  await reviewOrder(db, school.id, second.id, true)
  await assert.rejects(reviewOrder(db, school.id, second.id, true), /allaqachon/)
  assert.equal((await db.select().from(enrollments).where(eq(enrollments.studentId, s.id))).length, 1)
  assert.equal((await db.select().from(notifications).where(eq(notifications.userId, s.id))).length, 2)
})

test('oʻrinlar soni, qoralama va bepul kurs', async () => {
  const t = await person(db, 'Ustoz', 'Maktab C')
  const { course, tariff } = await sellingCourse(db, t.id, 0, { seatLimit: 1 })
  const buy = async () => placeOrder(db, await person(db, 'Talaba'), { courseId: course.id, tariffId: tariff.id, receiptId: null })
  assert.equal(await buy(), 'enrolled')
  await assert.rejects(buy(), /oʻrin qolmagan/)
  const draft = await sellingCourse(db, t.id, 0, { status: 'draft' })
  await assert.rejects(placeOrder(db, await person(db, 'Talaba'), { courseId: draft.course.id, tariffId: draft.tariff.id, receiptId: null }), /sotuvda emas/)
})

test('ketma-ket darslar, test, ustoz bahosi va sertifikat', async () => {
  const [t, other, s] = [await person(db, 'Ustoz', 'Maktab D'), await person(db, 'Begona', 'Maktab E'), await person(db, 'Talaba')]
  const { course, tariff, mod, school } = await sellingCourse(db, t.id, 0, { sequential: true })
  const foreign = (await sellingCourse(db, other.id)).school
  const quiz = cleanQuestions([{ kind: 'single', text: '?', options: [{ text: 'a', correct: true }, { text: 'b' }] }, { kind: 'long', text: 'Yozing' }])
  const [l1, l2] = await db.insert(lessons).values([
    { moduleId: mod.id, title: 'Bir', position: 0 },
    { moduleId: mod.id, title: 'Ikki', position: 1, questions: quiz, maxAttempts: 2 },
  ]).returning()
  await assert.rejects(learn.completeLesson(db, s, l1.id), /yoziling/)
  assert.equal((await learn.openLesson(db, s, l1.id))!.allowed, false)
  assert.equal((await learn.openLesson(db, null, l1.id))!.allowed, false)
  await placeOrder(db, s, { courseId: course.id, tariffId: tariff.id, receiptId: null })
  assert.equal((await learn.openLesson(db, s, l2.id))!.allowed, false)
  await assert.rejects(learn.submitQuiz(db, s, l2.id, {}), /oldingi darsni/)
  await learn.completeLesson(db, s, l1.id)
  await assert.rejects(learn.completeLesson(db, s, l2.id), /testdan/)

  const answers = { [quiz[0].id]: quiz[0].options[0].id, [quiz[1].id]: 'Mening javobim' }
  await assert.rejects(learn.submitQuiz(db, s, l2.id, {}), /Batafsil javobni/)
  assert.equal((await learn.submitQuiz(db, s, l2.id, answers)).pending, true)
  await assert.rejects(learn.submitQuiz(db, s, l2.id, answers), /tekshirilmoqda/)
  assert.equal((await learn.pendingAttempts(db, foreign.id)).length, 0)
  const review = async (ok: boolean) => {
    const [{ attempt }] = await learn.pendingAttempts(db, school.id)
    await assert.rejects(learn.reviewAttempt(db, foreign.id, attempt.id, { [quiz[1].id]: true }, ''), /topilmadi/)
    await assert.rejects(learn.reviewAttempt(db, school.id, attempt.id, {}, ''), /baholang/)
    await learn.reviewAttempt(db, school.id, attempt.id, { [quiz[1].id]: ok }, 'Izoh')
  }
  await review(false)
  const mine = () => db.select().from(enrollments).where(eq(enrollments.studentId, s.id)).then(r => r[0])
  assert.equal((await mine()).completedAt, null)
  await learn.submitQuiz(db, s, l2.id, answers)
  await review(true)
  assert.match((await mine()).certificateCode!, /^[0-9A-F]{12}$/)
  await assert.rejects(learn.submitQuiz(db, s, l2.id, answers), /Urinishlar tugagan/)
})

test('kirish, sessiya va cheklov', async () => {
  const u = await acc.register(db, { name: 'Ali', phone: '99 555 44 33', password: 'uzun-parol' })
  await assert.rejects(acc.register(db, { name: 'Vali', phone: '+998995554433', password: 'uzun-parol' }), /roʻyxatdan oʻtgan/)
  assert.equal((await acc.login(db, '995554433', 'uzun-parol', 'ip')).id, u.id)
  const { token } = await acc.openSession(db, u.id)
  assert.equal((await acc.sessionUser(db, token))!.id, u.id)
  await acc.closeSession(db, token)
  assert.equal(await acc.sessionUser(db, token), null)
  for (let i = 0; i < 8; i++) await assert.rejects(acc.login(db, '995554433', 'xato', 'ip'), /notoʻgʻri/)
  await assert.rejects(acc.login(db, '995554433', 'uzun-parol', 'ip'), /Birozdan keyin/)
})

test('Telegram: faqat oʻz raqami tasdiqlaydi, parol bir marta tiklanadi', async () => {
  const u = await acc.register(db, { name: 'Ali', phone: '90 777 00 00', password: 'eski-parol' })
  const token = await acc.startCheck(db, u.id, 'reset')
  await db.insert(notifications).values({ userId: u.id, title: 'Eski', body: 'Ulanishdan oldin', href: '/' })
  const chat = { id: 5, type: 'private' }
  const contact = (phone_number: string, user_id: number) => acc.telegramUpdate(db, { message: { chat, from: { id: 5 }, contact: { phone_number, user_id } } })
  assert.equal((await acc.telegramUpdate(db, { message: { chat, from: { id: 5 }, text: `/start ${token}` } }))!.ask, true)
  await contact('998907770000', 6)
  await contact('998900000000', 5)
  await assert.rejects(acc.resetPassword(db, token, 'yangi-parol'), /eskirgan/)
  await contact('+998907770000', 5)
  await acc.resetPassword(db, token, 'yangi-parol')
  await assert.rejects(acc.resetPassword(db, token, 'yana-parol'), /eskirgan/)
  await acc.login(db, '907770000', 'yangi-parol', 'ip2')
  assert.equal((await db.select().from(users).where(eq(users.id, u.id)))[0].phoneVerified, true)
  // Eski bildirishnoma yangi ulangan Telegramga to'kilmaydi
  await deliver(db, async () => assert.fail('eski xabar ketdi'))
})
