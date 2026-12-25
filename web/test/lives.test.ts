import assert from 'node:assert/strict'
import { test } from 'node:test'
import { eq } from 'drizzle-orm'
import { attendance, cancelLive, createLives, editLive, joinLive, liveDates, markVisit, myLives, remindLives, saveRecording, schoolLives } from '../lib/core/lives.ts'
import { liveHost, liveState } from '../lib/live.ts'
import { enroll } from '../lib/core/people.ts'
import { enrollments, lives, notifications } from '../lib/schema.ts'
import { person, sellingCourse, testDb } from './helpers.ts'

const at = (ms: number) => { const d = new Date(Date.now() + ms + 5 * 3600_000).toISOString(); return { date: d.slice(0, 10), time: d.slice(11, 16) } }
const HOUR = 3600_000

test('takrorlanadigan sanalar va holatlar', () => {
  const wed = new Date('2027-01-06T19:00:00+05:00') // chorshanba
  assert.deepEqual(liveDates(wed, 2, [0, 4]).map(d => d.toISOString().slice(0, 10)), ['2027-01-06', '2027-01-08', '2027-01-11', '2027-01-13', '2027-01-15'])
  const l = { startsAt: wed, minutes: 60, cancelled: false }, t = (m: number) => new Date(wed.getTime() + m * 60_000)
  assert.deepEqual([-16, -15, 0, 60, 90, 91].map(m => liveState(l, t(m))), ['soon', 'open', 'open', 'open', 'open', 'over'])
  assert.equal(liveState({ ...l, cancelled: true }, t(0)), 'cancelled')
  assert.equal(liveHost('https://us02web.zoom.us/j/1'), 'Zoom'); assert.equal(liveHost('https://zoom.us.evil.uz/j'), 'zoom.us.evil.uz')
})

test('jonli dars: belgilash, kirish, davomat, eslatma', async () => {
  const db = await testDb(), t = await person(db, 'Ustoz L', 'Maktab L'), s = await person(db, 'Oʻquvchi L'), other = await person(db, 'Begona L')
  const { school, course } = await sellingCourse(db, t.id)
  await enroll(db, course.id, s.id, { source: 'manual' })
  const v = { courseId: course.id, title: 'Speaking', url: 'meet.google.com/abc', minutes: 60, ...at(2 * HOUR) }
  await assert.rejects(createLives(db, school.id, { ...v, ...at(-HOUR) }), /oʻtib ketgan/)
  await assert.rejects(createLives(db, school.id, { ...v, url: 'javascript:alert(1)' }), /havolasini/)
  await assert.rejects(createLives(db, school.id + 1, v), /Kursni/)
  assert.deepEqual(await createLives(db, school.id, v), { made: 1, people: 1 })
  const [l] = await db.select().from(lives)
  assert.equal(l.url, 'https://meet.google.com/abc')
  const [mine] = await myLives(db, s.id)
  assert.equal(mine.state, 'soon'); assert.ok(!('url' in mine), 'havola oldindan chiqmaydi')
  await assert.rejects(joinLive(db, s, l.id), /15 daqiqa/)
  await assert.rejects(joinLive(db, other, l.id), /kursingizda emas/)
  assert.equal(await joinLive(db, t, l.id), l.url)
  assert.equal(await joinLive(db, s, l.id, new Date(l.startsAt.getTime() + 60_000)), l.url)
  const list = await attendance(db, school.id, l.id)
  assert.ok(list.rows[0].at)
  assert.equal((await schoolLives(db, school.id, false))[0].came, 1)
  assert.equal((await schoolLives(db, school.id, false))[0].expected, 1)
  await markVisit(db, school.id, l.id, list.rows[0].id, false)
  assert.equal((await attendance(db, school.id, l.id)).rows[0].at, null)
  assert.equal(await remindLives(db), 0)
  const near = new Date(l.startsAt.getTime() - 30 * 60_000)
  assert.equal(await remindLives(db, near), 1); assert.equal(await remindLives(db, near), 0)
  await editLive(db, school.id, l.id, { ...v, ...at(5 * HOUR) })
  await cancelLive(db, school.id, l.id, true)
  await assert.rejects(joinLive(db, s, l.id), /bekor/)
  await saveRecording(db, school.id, l.id, 'https://youtu.be/abc'); await saveRecording(db, school.id, l.id, 'https://youtu.be/abd')
  const titles = (await db.select().from(notifications).where(eq(notifications.userId, s.id))).map(n => n.title)
  assert.equal(titles.length, 5, titles.join(' | '))
})

test('davomat faqat o‘sha payt kursda bo‘lganlarni sanaydi', async () => {
  const db = await testDb(), t = await person(db, 'Ustoz D', 'Maktab D'), old = await person(db, 'Eski D'), late = await person(db, 'Yangi D')
  const { school, course } = await sellingCourse(db, t.id)
  await enroll(db, course.id, old.id, { source: 'manual' }); await enroll(db, course.id, late.id, { source: 'manual' })
  // Eski o'quvchi darsda bor edi, muddati keyin tugagan. Yangisi darsdan keyin yozilgan
  await db.update(enrollments).set({ createdAt: new Date(Date.now() - 30 * 24 * HOUR), expiresAt: new Date(Date.now() - 24 * HOUR) }).where(eq(enrollments.studentId, old.id))
  const [l] = await db.insert(lives).values({ courseId: course.id, title: 'Oʻtgan', url: 'https://meet.google.com/x', minutes: 60, startsAt: new Date(Date.now() - 48 * HOUR) }).returning()
  assert.deepEqual((await attendance(db, school.id, l.id)).rows.map(r => r.name), ['Eski D'])
  assert.equal((await schoolLives(db, school.id, true))[0].expected, 1)
  assert.equal((await myLives(db, late.id))[0].before, true)
})
