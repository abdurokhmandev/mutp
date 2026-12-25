import assert from 'node:assert/strict'
import { test } from 'node:test'
import { eq } from 'drizzle-orm'
import { chatList, chatMessages, directChat, dropMessage, findMessages, markRead, openRoom, recentlyGone, roomOf, seenTo, sendMessage } from '../lib/core/chat.ts'
import { addMember, enroll } from '../lib/core/people.ts'
import { enrollments, files, groups, notifications, schools } from '../lib/schema.ts'
import { DEFAULT_RULES } from '../lib/site.ts'
import { person, sellingCourse, testDb } from './helpers.ts'

test('yakka suhbat: yozish, o‘qilgani, sanoq va begonalar', async () => {
  const db = await testDb(), t = await person(db, 'Ustoz Bir', 'Maktab'), s = await person(db, 'Ali Valiyev'), stranger = await person(db, 'Begona Odam'), helper = await person(db, 'Kurator Kishi')
  const { school, course } = await sellingCourse(db, t.id)
  await assert.rejects(directChat(db, school.id, s.id), /oʻquvchisi/)
  await enroll(db, course.id, s.id, { source: 'manual' })
  await addMember(db, school.id, helper.phone, 'curator')
  const id = await directChat(db, school.id, s.id)
  assert.equal(await directChat(db, school.id, s.id), id)
  assert.deepEqual(await chatList(db, t, school.id), [], 'yozilmagan suhbat ro‘yxatda turmaydi')
  const m1 = await sendMessage(db, s, id, { text: ' Salom ustoz ' })
  await sendMessage(db, s, id, { text: 'Bir savolim bor' })
  assert.equal(await roomOf(db, stranger, id), null)
  await assert.rejects(sendMessage(db, stranger, id, { text: 'x' }), /topilmadi/)
  const [row] = await chatList(db, t, school.id)
  assert.equal(row.unread, 2); assert.equal(row.title, 'Ali Valiyev'); assert.equal(row.last, 'Bir savolim bor')
  assert.equal((await chatList(db, s, null))[0].unread, 0)
  const bell = await db.select().from(notifications).where(eq(notifications.userId, t.id))
  assert.equal(bell.filter(n => n.href === `/ustoz/suhbat/${id}`).length, 1, 'ketma-ket xabarga bitta bildirishnoma')
  const room = (await roomOf(db, t, id))!, { list } = await chatMessages(db, room)
  assert.deepEqual(list.map(m => [m.text, m.staff]), [['Salom ustoz', false], ['Bir savolim bor', false]])
  assert.equal(await seenTo(db, (await roomOf(db, s, id))!), 0)
  await markRead(db, t, room, list[1].id)
  assert.equal(await seenTo(db, (await roomOf(db, s, id))!), list[1].id)
  assert.equal((await chatList(db, t, school.id))[0].unread, 0)
  // Kurator o'qimagan, lekin egasi javob berdi: unga ham yangi emas
  await sendMessage(db, t, id, { text: 'Eshitaman', replyId: m1 })
  assert.equal((await chatList(db, helper, school.id))[0].unread, 0)
  const mine = (await chatMessages(db, (await roomOf(db, s, id))!, { after: list[1].id })).list
  assert.equal(mine[0].reply?.text, 'Salom ustoz'); assert.equal(mine[0].staff, true)
  await assert.rejects(dropMessage(db, t, m1), /oʻchira olmaysiz/)
  await dropMessage(db, s, m1)
  assert.deepEqual(await recentlyGone(db, id), [m1])
  assert.equal((await chatMessages(db, room)).list.length, 2)
  assert.equal((await findMessages(db, t, school.id, 'savolim')).length, 1)
  assert.equal((await findMessages(db, stranger, null, 'savolim')).length, 0)
  await db.update(schools).set({ rules: { ...DEFAULT_RULES, chat: false } }).where(eq(schools.id, school.id))
  await assert.rejects(sendMessage(db, s, id, { text: 'x' }), /yopib qoʻygan/)
  await sendMessage(db, t, id, { text: 'Ustoz yoza oladi' })
})

test('guruh suhbati: faqat shu guruh, muddati tugagan ko‘rmaydi', async () => {
  const db = await testDb(), t = await person(db, 'Ustoz Ikki', 'Maktab 2'), a = await person(db, 'Aziza A'), b = await person(db, 'Bobur B')
  const { school, course } = await sellingCourse(db, t.id)
  const [g] = await db.insert(groups).values({ courseId: course.id, name: 'Kechki', startsAt: new Date() }).returning()
  await enroll(db, course.id, a.id, { source: 'manual' }); await enroll(db, course.id, b.id, { source: 'manual' })
  await db.update(enrollments).set({ groupId: g.id }).where(eq(enrollments.studentId, a.id))
  await db.update(enrollments).set({ groupId: null }).where(eq(enrollments.studentId, b.id))
  const all = await openRoom(db, school.id, course.id, null, true), kechki = await openRoom(db, school.id, course.id, g.id, false)
  assert.equal(await openRoom(db, school.id, course.id, null, true), all)
  assert.deepEqual((await chatList(db, a, null)).map(c => c.id).sort(), [all, kechki].sort())
  assert.deepEqual((await chatList(db, b, null)).map(c => c.id), [all])
  await assert.rejects(sendMessage(db, a, all, { text: 'x' }), /faqat ustozlar/)
  await sendMessage(db, t, kechki, { text: 'Ertaga dars bor' })
  assert.equal((await chatList(db, a, null)).find(c => c.id === kechki)!.unread, 1)
  assert.equal(await roomOf(db, b, kechki), null)
  const own = await sendMessage(db, a, kechki, { text: 'Rahmat' })
  await dropMessage(db, t, own)
  await db.update(enrollments).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(enrollments.studentId, a.id))
  assert.equal(await roomOf(db, a, kechki), null)
  assert.deepEqual(await chatList(db, a, null), [])
})

test('suhbatga birovning yoki boshqa suhbatning fayli qo‘yilmaydi', async () => {
  const db = await testDb(), t = await person(db, 'Ustoz Uch', 'Maktab 3'), a = await person(db, 'Aziza C'), b = await person(db, 'Bobur D')
  const { school, course } = await sellingCourse(db, t.id)
  await enroll(db, course.id, a.id, { source: 'manual' }); await enroll(db, course.id, b.id, { source: 'manual' })
  const ca = await directChat(db, school.id, a.id), cb = await directChat(db, school.id, b.id)
  const [f] = await db.insert(files).values({ ownerId: a.id, access: 'chat', chatId: ca, name: 'rasm.png', mime: 'image/png', size: 5 }).returning()
  await assert.rejects(sendMessage(db, b, cb, { files: [f.id] }), /qayta yuklang/)
  await assert.rejects(sendMessage(db, a, ca, { text: ' ' }), /Xabar yozing/)
  await sendMessage(db, a, ca, { files: [f.id] })
  assert.equal((await chatList(db, t, school.id))[0].last, 'Rasm')
})
