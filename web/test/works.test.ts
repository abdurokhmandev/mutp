import assert from 'node:assert/strict'
import { test } from 'node:test'
import { and, eq } from 'drizzle-orm'
import { cleanBlocks, clock, parseChapters } from '../lib/blocks.ts'
import { overview } from '../lib/core/cabinet.ts'
import { completeLesson, submitQuiz } from '../lib/core/learning.ts'
import { busiestCourse, extendDue, journal, myWork, oneWork, remind, reviewWork, saveDraft, saveWatch, schoolWorks, sendWork, watchedIn, withdrawWork } from '../lib/core/works.ts'
import { cleanQuestions, publicQuestion } from '../lib/quiz.ts'
import { attempts, enrollments, files, lessons, notifications, progress, schools, watches, works, workVersions } from '../lib/schema.ts'
import { cleanMarks, cleanTask, dueAt, type Task } from '../lib/task.ts'
import { person, sellingCourse, testDb } from './helpers.ts'

const DAY = 86400_000
const task = (over: Partial<Task> = {}) => cleanTask({ brief: [{ type: 'text', text: 'Insho yozing' }], criteria: [{ id: 'aaaaaaaa', text: 'Mazmun', points: 5 }, { id: 'bbbbbbbb', text: 'Imlo', points: 5 }], ways: ['text', 'files', 'voice', 'link'], dueDays: null, late: true, gate: 'accepted', sample: [{ type: 'text', text: 'Namuna' }], ...over })!

async function setup(over: Partial<Task> = {}, lesson: Partial<typeof lessons.$inferInsert> = {}, course = {}) {
  const db = await testDb(), teacher = await person(db, 'Ustoz', 'Maktab'), student = await person(db, 'Oʻquvchi')
  const c = await sellingCourse(db, teacher.id, 200_000, course)
  const [l] = await db.insert(lessons).values({ moduleId: c.mod.id, title: 'Insho', position: 0, task: task(over), ...lesson }).returning()
  const [e] = await db.insert(enrollments).values({ courseId: c.course.id, studentId: student.id, source: 'manual' }).returning()
  const file = async (ownerId: number, access: 'work' | 'course' = 'work', courseId = c.course.id) => (await db.insert(files).values({ ownerId, access, courseId, name: 'ish.jpg', mime: 'image/jpeg', size: 10 }).returning())[0].id
  const done = async () => (await db.select().from(progress).where(eq(progress.enrollmentId, e.id))).length
  const last = async () => (await myWork(db, e.id, l.id))!.versions[0]
  const id = async () => (await myWork(db, e.id, l.id))!.work.id
  return { db, teacher, student, ...c, l, e, file, done, last, id }
}
const fails = (p: Promise<unknown>, re: RegExp) => assert.rejects(p, re)

test('vazifa qoidalari tozalanadi', () => {
  assert.equal(cleanTask(null), null)
  assert.throws(() => cleanTask({ brief: [], criteria: [{ text: 'a', points: 1 }], ways: ['text'] }), /shartini/)
  assert.throws(() => task({ criteria: [] }), /mezon/)
  assert.throws(() => task({ criteria: [{ id: 'x', text: 'a', points: 0 }] }), /1 dan 100/)
  assert.throws(() => task({ ways: [] }), /nima koʻrinishda/)
  const twice = task({ criteria: [{ id: 'aaaaaaaa', text: 'a', points: 1 }, { id: 'aaaaaaaa', text: 'b', points: 1 }] })
  assert.notEqual(twice.criteria[0].id, twice.criteria[1].id)
})

test('belgilar matndan chiqmaydi va ustma-ust tushmaydi', () => {
  const m = cleanMarks([{ from: 5, to: 8, text: 'b' }, { from: 0, to: 3, tone: 'yaxshi' }, { from: 2, to: 6 }, { from: 9, to: 99 }, { from: 4, to: 4 }, { from: 1.5, to: 3 }], 10)
  assert.deepEqual(m.map(x => [x.from, x.to, x.tone]), [[0, 3, 'yaxshi'], [5, 8, 'xato']])
})

test('muddat Toshkent kunining oxirida tugaydi', () => {
  // 20:00 UTC Toshkentda ertasi kun
  const at = new Date('2026-03-01T20:00:00Z')
  assert.equal(dueAt({ dueDays: 2 }, at)!.toISOString(), '2026-03-04T18:59:59.000Z')
  assert.equal(dueAt({ dueDays: null }, at), null)
  assert.equal(dueAt({ dueDays: 2 }, null), null) // dars hali ochilmagan
  // Vazifa keyin qo'shilsa, avval yozilgan o'quvchi darrov kechikkan bo'lmaydi
  assert.equal(dueAt({ dueDays: 2, since: '2026-06-10T08:00:00Z' }, at)!.toISOString(), '2026-06-12T18:59:59.000Z')
  const first = cleanTask({ ...task(), dueDays: 3 }, task(), at)!
  assert.equal(first.since, at.toISOString())
  assert.equal(cleanTask({ ...first, dueDays: 5, since: 'buzuq' }, first)!.since, at.toISOString()) // muddatni o'zgartirish hisobni qayta boshlamaydi
})

test('ketma-ket kursda muddat dars ochilgandan keyin boshlanadi', async () => {
  const t = await setup({}, {}, { sequential: true }), old = new Date(Date.now() - 20 * DAY)
  const [l2] = await t.db.insert(lessons).values({ moduleId: t.mod.id, title: 'Ikkinchi', position: 1, task: { ...task({ dueDays: 1, late: false }), since: null } }).returning()
  await t.db.update(enrollments).set({ createdAt: old }).where(eq(enrollments.id, t.e.id))
  const cell = async () => (await journal(t.db, t.course.id)).rows[0].cells[1].state
  assert.equal(await cell(), 'shut')
  await fails(remind(t.db, t.school.id, l2.id), /Hamma topshirgan/) // yopiq darsga eslatma bormaydi
  await sendWork(t.db, t.student, t.l.id, { text: 'x' })
  await reviewWork(t.db, t.teacher, t.school.id, await t.id(), (await t.last()).id, { accept: true, points: { aaaaaaaa: 5, bbbbbbbb: 5 } })
  assert.equal(await cell(), 'todo')
  assert.equal((await overview(t.db, t.student)).tasks.find(x => x.lessonId === l2.id)!.state, 'todo')
  await sendWork(t.db, t.student, l2.id, { text: 'y' })
  assert.equal((await myWork(t.db, t.e.id, l2.id))!.versions[0].late, false)
  await fails(withdrawWork(t.db, t.student, l2.id, new Date(Date.now() + 5 * DAY)), /Muddat tugagan/)
  await withdrawWork(t.db, t.student, l2.id)
})

test('qoralama, yuborish, qaytarish, qayta yuborish va qabul', async () => {
  const t = await setup()
  await saveDraft(t.db, t.student, t.l.id, { text: 'Birinchi' })
  assert.equal((await schoolWorks(t.db, t.school.id)).length, 0) // qoralamani ustoz ko'rmaydi
  assert.equal(await oneWork(t.db, t.school.id, await t.id()), null)
  await fails(sendWork(t.db, t.student, t.l.id, { text: '  ' }), /boʻsh/)
  await fails(completeLesson(t.db, t.student, t.l.id), /uy vazifasini/)
  await sendWork(t.db, t.student, t.l.id, { text: 'She go home.' })
  await fails(sendWork(t.db, t.student, t.l.id, { text: 'yana' }), /ustozda/)
  const v1 = await t.last(), id = await t.id()
  await fails(reviewWork(t.db, t.teacher, t.school.id, id, v1.id, { accept: false }), /Nimani tuzatish/)
  await fails(reviewWork(t.db, t.teacher, t.school.id, id, v1.id, { accept: true, points: { aaaaaaaa: 5 } }), /Imlo/)
  await fails(reviewWork(t.db, t.teacher, t.school.id, id, v1.id, { accept: true, points: { aaaaaaaa: 6, bbbbbbbb: 1 } }), /0 dan 5/)
  await reviewWork(t.db, t.teacher, t.school.id, id, v1.id, { accept: false, marks: [{ from: 4, to: 6, text: 'goes' }], comment: 'Feʼlga qarang', remember: true })
  assert.equal((await t.last()).marks[0].text, 'goes')
  assert.deepEqual((await t.db.select().from(schools))[0].replies, ['Feʼlga qarang'])
  assert.equal(await t.done(), 0)
  await sendWork(t.db, t.student, t.l.id, { text: 'She goes home.' })
  const v2 = await t.last()
  assert.equal(v2.n, 2)
  await fails(reviewWork(t.db, t.teacher, t.school.id, id, v1.id, { accept: true, points: { aaaaaaaa: 5, bbbbbbbb: 5 } }), /yangilang/)
  await reviewWork(t.db, t.teacher, t.school.id, id, v2.id, { accept: true, points: { aaaaaaaa: 5, bbbbbbbb: 4 } })
  assert.equal(await t.done(), 1)
  await fails(sendWork(t.db, t.student, t.l.id, { text: 'yana' }), /qabul qilingan/)
  // Mezon o'zgarsa ham qo'yilgan baho o'z mezoni bilan qoladi, tuzatish ham o'shanga ko'ra
  await t.db.update(lessons).set({ task: task({ criteria: [{ id: 'cccccccc', text: 'Boshqa', points: 1 }] }) }).where(eq(lessons.id, t.l.id))
  await reviewWork(t.db, t.teacher, t.school.id, id, v2.id, { accept: true, points: { aaaaaaaa: 3, bbbbbbbb: 4 } })
  assert.equal((await t.last()).criteria.length, 2)
  await fails(reviewWork(t.db, t.teacher, t.school.id, id, v2.id, { accept: false, comment: 'x' }), /qaytarib boʻlmaydi/)
  const o = await overview(t.db, t.student), w = o.tasks.find(x => x.kind === 'work')!
  assert.deepEqual([w.state, w.points], ['done', [7, 10]])
  assert.equal(o.results.filter(r => r.points).length, 1)
})

test('qaytarib olish: tekshirilmagan nusxa o‘chadi, matn qoralamada qoladi', async () => {
  const t = await setup()
  await sendWork(t.db, t.student, t.l.id, { text: 'Bir' })
  const old = await t.last()
  await withdrawWork(t.db, t.student, t.l.id)
  const m = (await myWork(t.db, t.e.id, t.l.id))!
  assert.deepEqual([m.work.status, m.work.text, m.versions.length], ['draft', 'Bir', 0])
  await fails(reviewWork(t.db, t.teacher, t.school.id, m.work.id, old.id, { accept: false, comment: 'x' }), /yangilang/)
  await fails(withdrawWork(t.db, t.student, t.l.id), /tekshirilgan/)
})

test('begona maktab, begona fayl va yozilmagan odam', async () => {
  const t = await setup(), other = await person(t.db, 'Begona', 'Boshqa')
  const [foreign] = await t.db.select().from(schools).where(eq(schools.ownerId, other.id))
  await fails(sendWork(t.db, t.student, t.l.id, { files: [await t.file(other.id)] }), /qayta yuklang/)
  await fails(sendWork(t.db, t.student, t.l.id, { files: [await t.file(t.student.id, 'course')] }), /qayta yuklang/)
  await fails(sendWork(t.db, t.student, t.l.id, { files: ["' or 1=1"] }), /qayta yuklang/)
  await fails(sendWork(t.db, t.student, t.l.id, { link: 'javascript:alert(1)' }), /Havola/)
  await assert.rejects(sendWork(t.db, other, t.l.id, { text: 'x' }))
  await sendWork(t.db, t.student, t.l.id, { files: [await t.file(t.student.id)], link: 'docs.google.com/a' })
  const id = await t.id(), v = await t.last()
  assert.equal(v.link, 'https://docs.google.com/a')
  assert.equal(await oneWork(t.db, foreign.id, id), null)
  await fails(reviewWork(t.db, other, foreign.id, id, v.id, { accept: false, comment: 'x' }), /topilmadi/)
  await fails(remind(t.db, foreign.id, t.l.id), /topilmadi/)
  await fails(extendDue(t.db, foreign.id, t.e.id, t.l.id, new Date(Date.now() + DAY)), /topilmadi/)
  // Ustoz o'quvchining faylini o'ziniki qilib biriktira olmaydi
  await fails(reviewWork(t.db, t.teacher, t.school.id, id, v.id, { accept: false, files: [v.files[0].id] }), /qayta yuklang/)
  await reviewWork(t.db, t.teacher, t.school.id, id, v.id, { accept: false, files: [await t.file(t.teacher.id)] })
  assert.equal((await t.last()).replyFiles.length, 1)
})

test('ruxsat etilmagan ko‘rinish yuborilmaydi', async () => {
  const t = await setup({ ways: ['text'] })
  await fails(sendWork(t.db, t.student, t.l.id, { files: [await t.file(t.student.id)] }), /boʻsh/)
})

test('muddat: kechikkan, yopiq va uzaytirilgan', async () => {
  const t = await setup({ dueDays: 1, late: false }), later = new Date(Date.now() + 5 * DAY)
  await fails(sendWork(t.db, t.student, t.l.id, { text: 'x' }, later), /muddati tugagan/)
  await extendDue(t.db, t.school.id, t.e.id, t.l.id, new Date(Date.now() + 9 * DAY))
  await sendWork(t.db, t.student, t.l.id, { text: 'x' }, later)
  assert.equal((await t.last()).late, false)
  // Qaytarilgan ishni tuzatishga muddat to'siq emas
  await reviewWork(t.db, t.teacher, t.school.id, await t.id(), (await t.last()).id, { accept: false, comment: 'x' })
  await sendWork(t.db, t.student, t.l.id, { text: 'y' }, new Date(Date.now() + 30 * DAY))
  assert.equal((await t.last()).late, false)
  const l = await setup({ dueDays: 1, late: true })
  await sendWork(l.db, l.student, l.l.id, { text: 'x' }, later)
  assert.equal((await l.last()).late, true)
})

test('dars qachon tugaydi: test va vazifa birga', async () => {
  const questions = cleanQuestions([{ kind: 'short', text: '2+2', why: 'Qoʻshing', options: [{ text: '4' }] }]), q = questions[0]
  assert.equal('why' in publicQuestion(q), false) // javobdan oldin ko'rinmaydi
  const t = await setup({ gate: 'sent' }, { questions })
  await sendWork(t.db, t.student, t.l.id, { text: 'x' })
  assert.equal(await t.done(), 0) // hali test qolgan
  const r = await submitQuiz(t.db, t.student, t.l.id, { [q.id]: '4' })
  assert.equal(r.why[q.id], 'Qoʻshing')
  assert.equal(await t.done(), 1)
  const b = await setup({ gate: 'accepted' }, { questions })
  await submitQuiz(b.db, b.student, b.l.id, { [q.id]: '4' })
  await sendWork(b.db, b.student, b.l.id, { text: 'x' })
  assert.equal(await b.done(), 0)
  await reviewWork(b.db, b.teacher, b.school.id, await b.id(), (await b.last()).id, { accept: true, points: { aaaaaaaa: 0, bbbbbbbb: 0 } })
  assert.equal(await b.done(), 1)
  const n = await setup({ gate: 'none' })
  await completeLesson(n.db, n.student, n.l.id)
  assert.equal(await n.done(), 1)
})

test('oxirgi vazifa qabul qilinganda sertifikat beriladi', async () => {
  const t = await setup()
  await sendWork(t.db, t.student, t.l.id, { text: 'x' })
  await reviewWork(t.db, t.teacher, t.school.id, await t.id(), (await t.last()).id, { accept: true, points: { aaaaaaaa: 5, bbbbbbbb: 5 } })
  assert.ok((await t.db.select().from(enrollments).where(eq(enrollments.id, t.e.id)))[0].certificateCode)
})

test('eslatma kuniga bir marta, topshirganga bormaydi', async () => {
  const t = await setup(), sent = () => t.db.select().from(notifications).where(and(eq(notifications.userId, t.student.id), eq(notifications.title, 'Uy vazifasi kutmoqda')))
  assert.equal(await remind(t.db, t.school.id, t.l.id), 1)
  await fails(remind(t.db, t.school.id, t.l.id), /bugun eslatilgan/)
  assert.equal(await remind(t.db, t.school.id, t.l.id, new Date(Date.now() + DAY)), 1)
  assert.equal((await sent()).length, 2)
  await sendWork(t.db, t.student, t.l.id, { text: 'x' })
  await fails(remind(t.db, t.school.id, t.l.id), /Hamma topshirgan/)
})

test('jurnal kataklari', async () => {
  const t = await setup({ dueDays: 1 }), late = new Date(Date.now() + 5 * DAY)
  const at = async (now?: Date) => (await journal(t.db, t.course.id, undefined, now)).rows[0]
  assert.equal((await at()).cells[0].state, 'todo')
  assert.equal((await at(late)).cells[0].state, 'late')
  await sendWork(t.db, t.student, t.l.id, { text: 'x' })
  assert.equal((await at(late)).cells[0].state, 'sent')
  await reviewWork(t.db, t.teacher, t.school.id, await t.id(), (await t.last()).id, { accept: true, points: { aaaaaaaa: 4, bbbbbbbb: 4 } })
  assert.equal(await busiestCourse(t.db, t.school.id), t.course.id)
  const r = await at()
  assert.deepEqual([r.cells[0].state, r.cells[0].score, r.avg], ['accepted', 8, 80])
  assert.equal((await t.db.select().from(attempts)).length, 0)
})

test('video joyi saqlanadi, begona havola yozilmaydi', async () => {
  const url = 'https://youtu.be/dQw4w9WgXcQ', t = await setup({}, { blocks: [{ type: 'video', url }] })
  await saveWatch(t.db, t.student, t.l.id, url, 60, 600)
  await saveWatch(t.db, t.student, t.l.id, url, 30, 600)
  await saveWatch(t.db, t.student, t.l.id, 'https://boshqa.uz/a.mp4', 30, 600)
  await saveWatch(t.db, t.student, t.l.id, url, NaN, 600)
  const rows = await t.db.select().from(watches)
  assert.deepEqual(rows.map(r => [r.at, r.far]), [[30, 60]])
  assert.equal((await watchedIn(t.db, t.e.id, t.l.id)).get(url), 30)
  await saveWatch(t.db, t.student, t.l.id, url, 595, 600)
  assert.equal((await watchedIn(t.db, t.e.id, t.l.id)).get(url), 0) // oxirigacha ko'rilgan video boshidan ochiladi
})

test('yangi bloklar va video bo‘limlari', () => {
  assert.deepEqual(parseChapters('2:15 Qoida\nbekor\n0:00 – Kirish\n1:02:03 Yakun').map(c => [c.at, c.text]), [[0, 'Kirish'], [135, 'Qoida'], [3723, 'Yakun']])
  assert.equal(clock(3723), '1:02:03')
  const got = cleanBlocks([{ type: 'note', tone: 'yoq', text: 'a' }, { type: 'fold', text: 'a', body: '' }, { type: 'cards', rows: [{ a: '1', b: '2' }, { a: '1', b: '' }] }, { type: 'table', rows: [['a', 'b'], ['c'], ['', '']] }] as never)
  assert.deepEqual(got, [{ type: 'note', tone: 'muhim', text: 'a' }, { type: 'cards', rows: [{ a: '1', b: '2' }] }, { type: 'table', rows: [['a', 'b'], ['c', '']] }])
})

test('kurs o‘chsa ishlar ham o‘chadi', async () => {
  const t = await setup()
  await sendWork(t.db, t.student, t.l.id, { text: 'x' })
  await t.db.delete(lessons).where(eq(lessons.id, t.l.id))
  assert.equal((await t.db.select().from(works)).length + (await t.db.select().from(workVersions)).length, 0)
})
