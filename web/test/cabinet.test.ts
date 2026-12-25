import assert from 'node:assert/strict'
import { test } from 'node:test'
import { eq } from 'drizzle-orm'
import { isPalette, palette } from '../lib/adras.ts'
import { overview, saveNote, myNotes, setGoal, streakOf, weekOf, findLessons } from '../lib/core/cabinet.ts'
import { completeLesson, submitQuiz } from '../lib/core/learning.ts'
import { enroll, saveReview } from '../lib/core/people.ts'
import { cleanQuestions } from '../lib/quiz.ts'
import * as t from '../lib/schema.ts'
import { cleanSite, DEFAULT_RULES, siteOf } from '../lib/site.ts'
import { person, sellingCourse, testDb } from './helpers.ts'

test('zanjir va hafta', () => {
  const days = new Set(['2026-12-20', '2026-12-21', '2026-12-22'])
  assert.equal(streakOf(days, '2026-12-22'), 3)
  assert.equal(streakOf(days, '2026-12-23'), 3, 'bugun hali o‘qilmagan bo‘lsa uzilmaydi')
  assert.equal(streakOf(days, '2026-12-24'), 0)
  assert.deepEqual([weekOf('2026-12-27')[0], weekOf('2026-12-27')[6], weekOf('2026-12-21')[0]], ['2026-12-21', '2026-12-27', '2026-12-21'])
})

test('kabinet: davom etish, topshiriqlar, konspekt va boshqa odamdan ajratilgani', async () => {
  const db = await testDb()
  const teacher = await person(db, 'Ustoz', 'Maktab'), ali = await person(db, 'Ali'), vali = await person(db, 'Vali')
  const { course, mod } = await sellingCourse(db, teacher.id, 0, { sequential: true })
  const add = async (title: string, position: number, questions: unknown[] = []) => (await db.insert(t.lessons).values({ moduleId: mod.id, title, position, questions: cleanQuestions(questions) }).returning())[0]
  const one = await add('Birinchi', 0), quiz = await add('Test', 1, [{ kind: 'single', text: '2+2', options: [{ text: '4', correct: true }, { text: '5' }] }]), last = await add('Oxirgi', 2)
  await enroll(db, course.id, ali.id, { source: 'manual', accessDays: null })

  let o = await overview(db, ali)
  assert.equal(o.current?.next?.id, one.id)
  assert.equal(o.tasks.length, 0, 'yopiq test topshiriqlarda chiqmaydi')
  await completeLesson(db, ali, one.id)
  o = await overview(db, ali)
  assert.deepEqual([o.courses[0].percent, o.streak, o.tasks[0].state, o.current?.next?.id], [33, 1, 'todo', quiz.id])

  const stored = (await db.select().from(t.lessons).where(eq(t.lessons.id, quiz.id)))[0].questions[0]
  await submitQuiz(db, ali, quiz.id, { [stored.id]: stored.options[1].id })
  o = await overview(db, ali)
  assert.deepEqual([o.tasks[0].state, o.tasks[0].score], ['retry', 0])
  await submitQuiz(db, ali, quiz.id, { [stored.id]: stored.options[0].id })
  o = await overview(db, ali)
  assert.deepEqual([o.tasks[0].state, o.tasks[0].score, o.results.length], ['done', 100, 2])

  await saveNote(db, ali, one.id, 'Muhim qoida 100%')
  await saveNote(db, ali, one.id, 'Muhim qoida 50%')
  assert.deepEqual((await myNotes(db, ali.id)).map(n => n.text), ['Muhim qoida 50%'])
  assert.equal((await myNotes(db, ali.id, '100%')).length, 0)
  assert.equal((await myNotes(db, vali.id)).length, 0)
  await assert.rejects(saveNote(db, vali, one.id, 'begona'), /kurs ochiq/)
  await saveNote(db, ali, one.id, '  ')
  assert.equal((await myNotes(db, ali.id)).length, 0)
  assert.equal((await findLessons(db, ali.id, 'birinchi')).length, 1)
  assert.equal((await findLessons(db, vali.id, 'birinchi')).length, 0)
  await setGoal(db, ali.id, 5)
  await assert.rejects(setGoal(db, ali.id, 9), /1 dan 7/)
  assert.equal((await overview(db, vali)).courses.length, 0)
  await completeLesson(db, ali, last.id)
  assert.equal((await overview(db, ali)).current, null)
})

test('maktab qoidalari: salom bir marta boradi, sharh yopiladi', async () => {
  const db = await testDb()
  const teacher = await person(db, 'Ustoz', 'Maktab'), ali = await person(db, 'Ali')
  const { course, school } = await sellingCourse(db, teacher.id, 0)
  await db.update(t.schools).set({ rules: { ...DEFAULT_RULES, reviews: false, welcome: 'Xush kelibsiz!' } }).where(eq(t.schools.id, school.id))
  for (let i = 0; i < 2; i++) await enroll(db, course.id, ali.id, { source: 'manual', accessDays: null })
  assert.deepEqual((await db.select().from(t.notifications).where(eq(t.notifications.userId, ali.id))).filter(n => n.body === 'Xush kelibsiz!').length, 1)
  await assert.rejects(saveReview(db, ali, course.id, 5, 'zoʻr'), /sharhlar yopiq/)
})

test('sayt muharriri faqat toza maʼlumotni saqlaydi', async () => {
  const base = siteOf({ name: 'M', headline: '', about: '', telegram: '', site: null })
  const page = { ...base.pages[0], sections: [{ id: 'a', kind: 'banner', title: 'x', begona: 1 }, { id: 'b', kind: 'yoq-bunday' }] }
  let kept: ReturnType<typeof cleanSite> | null = null
  try { kept = cleanSite({ ...base, pages: [page] }) } catch { /* rad etilishi ham to'g'ri */ }
  if (kept) assert.ok(!JSON.stringify(kept).match(/begona|yoq-bunday/))
  let evil = ''
  try { evil = JSON.stringify(cleanSite({ ...base, pages: [{ ...page, sections: [{ id: 'a', kind: 'banner', title: 'x', button: 'b', link: 'javascript:alert(1)' }] }] })) } catch { /* rad etildi */ }
  assert.ok(!evil.includes('javascript:'))
  assert.throws(() => cleanSite(null))
  assert.ok(isPalette('x-2f9e5b') && isPalette('anor') && !isPalette('x-zzz') && !isPalette('__proto__'))
  assert.match(palette('x-2f9e5b').main, /^#[0-9a-f]{6}$/i)
})
