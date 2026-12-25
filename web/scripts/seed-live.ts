import { and, desc, eq, isNull } from 'drizzle-orm'
import { directChat, openRoom } from '../lib/core/chat.ts'
import { createLives } from '../lib/core/lives.ts'
import type { Db } from '../lib/db.ts'
import { sumParts } from '../lib/parts.ts'
import * as t from '../lib/schema.ts'

const DAY = 86400_000, HOUR = 3600_000
/** Namuna maktabga suhbat, jonli dars, bo'lib to'lash va arizalar. Odamlar va yozishmalar o'ylab topilgan. */
export async function live(db: Db, course: typeof t.courses.$inferSelect) {
  const now = Date.now(), ago = (h: number) => new Date(now - h * HOUR)
  const [school] = await db.select().from(t.schools).where(eq(t.schools.id, course.schoolId))
  const people = await db.select({ e: t.enrollments, u: t.users }).from(t.enrollments).innerJoin(t.users, eq(t.users.id, t.enrollments.studentId)).where(eq(t.enrollments.courseId, course.id)).orderBy(desc(t.enrollments.id))
  const jasur = people.find(p => p.u.phone === '998900000012') ?? people[0], rest = people.filter(p => p !== jasur)

  const say = async (chatId: number, list: [number, number, string][]) => {
    for (const [author, h, text] of list) await db.insert(t.messages).values({ chatId, authorId: author === 0 ? school.ownerId : author, text, createdAt: ago(h) })
    await db.update(t.chats).set({ lastAt: ago(list.at(-1)![1]) }).where(eq(t.chats.id, chatId))
  }
  const room = await openRoom(db, school.id, course.id, null, false)
  await say(room, [
    [0, 74, 'Assalomu alaykum! Bu yerda kurs boʻyicha umumiy savollarni yozasiz. Uy vazifasini esa darsning oʻzidan yuboring.'],
    [rest[0].u.id, 71, 'Assalomu alaykum, Present Perfect mashqining javoblari qachon ochiladi?'], [0, 70.5, 'Ishingizni yuborganingizdan keyin darhol koʻrinadi.'],
    [rest[1].u.id, 28, 'Kechagi jonli darsning yozuvi bormi? Ishdan kech qoldim.'], [jasur.u.id, 27.6, 'Jonli darslar boʻlimida turibdi, men koʻrdim.'], [rest[2].u.id, 3, 'Ertangi darsga qaysi mavzuni takrorlab kelamiz?']])
  const talks: [number, [number, number, string][]][] = [
    [jasur.u.id, [[jasur.u.id, 26, 'Ustoz, “for” bilan “since” farqini yana bir marta tushuntirib bera olasizmi?'], [0, 25, '“Since” boshlangan paytni aytadi: since Monday. “For” esa davomini: for three days. Uchta gap tuzib yuboring, tekshiraman.'], [jasur.u.id, 2, 'I have lived here since 2019. I have lived here for six years. She has been ill for a week.']]],
    [rest[3].u.id, [[rest[3].u.id, 50, 'Toʻlovni ikki kun kech qilsam boʻladimi?'], [0, 49, 'Ha, bemalol. Muddatingizni uzaytirib qoʻydim.']]],
    [rest[4].u.id, [[rest[4].u.id, 5, 'Test 4-savolida ikkita javob ham toʻgʻri koʻrinyapti.']]]]
  for (const [id, list] of talks) { await say(await directChat(db, school.id, id), list) }

  const iso = (d: Date) => new Date(d.getTime() + 5 * HOUR).toISOString()
  await createLives(db, school.id, { courseId: course.id, title: 'Speaking club: oʻzingiz haqingizda gapirish', note: 'Uchta gap tayyorlab keling: ishingiz, oilangiz, bugungi rejangiz.', url: 'https://meet.google.com/abc-defg-hij', date: iso(new Date(now + DAY)).slice(0, 10), time: '19:00', minutes: 60, weeks: 3, days: [] })
  for (const [days, title, recording] of [[2, 'Present Perfect: savol-javob', 'https://www.youtube.com/watch?v=aqz-KE-bpKQ'], [9, 'Oʻtgan zamon boʻyicha amaliyot', '']] as const) {
    const [l] = await db.insert(t.lives).values({ courseId: course.id, title, url: 'https://meet.google.com/abc-defg-hij', startsAt: new Date(`${iso(new Date(now - days * DAY)).slice(0, 10)}T19:00:00+05:00`), minutes: 60, recording, remindedAt: new Date(now - days * DAY) }).returning()
    await db.insert(t.liveVisits).values(people.filter((p, i) => i % 3 !== days % 3 || p === jasur).map(p => ({ liveId: l.id, enrollmentId: p.e.id, createdAt: l.startsAt })))
  }

  const [full] = await db.select().from(t.tariffs).where(eq(t.tariffs.courseId, course.id)).orderBy(desc(t.tariffs.price)).limit(1)
  await db.update(t.tariffs).set({ parts: 3, partDays: 30 }).where(eq(t.tariffs.id, full.id))
  const orders = await db.select().from(t.orders).where(and(eq(t.orders.courseId, course.id), eq(t.orders.status, 'approved'), eq(t.orders.tariffName, full.name), isNull(t.orders.promoId))).orderBy(desc(t.orders.id)).limit(4)
  for (const [i, o] of orders.entries()) {
    await db.update(t.orders).set({ part: 1, parts: 3, partDays: 30, total: full.price, amount: sumParts(full.price, 3, 0, 1) }).where(eq(t.orders.id, o.id))
    await db.update(t.enrollments).set({ expiresAt: new Date(now + [-2, 3, 11, 19][i] * DAY) }).where(and(eq(t.enrollments.courseId, course.id), eq(t.enrollments.studentId, o.studentId)))
  }

  const lead = (i: number, h: number, v: Partial<typeof t.leads.$inferInsert> & { name: string }) => ({ kind: 'form' as const, schoolId: school.id, courseId: course.id, phone: `99890000${2000 + i}`, source: ['telegram', 'instagram', 'katalog'][i % 3], createdAt: ago(h), updatedAt: ago(h), ...v })
  await db.insert(t.leads).values([
    lead(1, 2, { name: 'Shahzoda Ismoilova', question: 'Noldan boshlasam ham boʻladimi? Alifboni bilaman, xolos.' }), lead(2, 7, { name: 'Otabek Joʻrayev', kind: 'cart' }), lead(3, 20, { name: 'Mohira Tosheva', question: 'Darslarni telefondan koʻrsa boʻladimi?' }),
    lead(4, 30, { name: 'Sanjar Ortiqov', stage: 'talk', question: 'IELTS uchun ham yordam beradimi?', log: [{ at: ago(28).toISOString(), by: 'Dilnoza Rahimova', text: 'Darajasi A2. Avval shu kurs, keyin writing kursini maslahat berdim.' }] }),
    lead(5, 60, { name: 'Lola Rahmonova', stage: 'later', question: 'Narxini boʻlib toʻlasam boʻladimi?', callAt: new Date(now + 2 * DAY), log: [{ at: ago(55).toISOString(), by: 'Dilnoza Rahimova', text: 'Oylikdan keyin boshlamoqchi, qayta qoʻngʻiroq qilaman.' }] }),
    lead(6, 120, { name: 'Anvar Sultonov', kind: 'cart', stage: 'won' }), lead(7, 140, { name: 'Nigora Azimova', stage: 'lost', question: 'Bolam 7 yoshda, toʻgʻri keladimi?', log: [{ at: ago(138).toISOString(), by: 'Dilnoza Rahimova', text: 'Kurs kattalar uchun, bolalarnikini soʻradi.' }] }),
  ]).onConflictDoNothing()
}
