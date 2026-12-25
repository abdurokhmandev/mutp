import { copyFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { and, asc, eq, gt } from 'drizzle-orm'
import { isoDay } from '../lib/core/stats.ts'
import type { Db } from '../lib/db.ts'
import * as t from '../lib/schema.ts'

const NAMES = ['Aziza Olimova', 'Bekzod Aliyev', 'Charos Nazarova', 'Davron Umarov', 'Ezoza Qodirova', 'Farrux Saidov', 'Gulnora Hamidova', 'Hasan Rashidov', 'Iroda Yusupova', 'Javohir Mirzayev', 'Kamola Sobirova', 'Laziz Tursunov', 'Malika Abdullayeva', 'Nodir Xolmatov', 'Oydin Rahmonova', 'Parviz Qosimov', 'Ruxshona Isoqova', 'Sanjar Botirov', 'Tamanno Joʻrayeva', 'Umid Norqulov', 'Vasila Hakimova', 'Xurshid Ismoilov', 'Yulduz Mahmudova', 'Zafar Eshonov']
const TEXTS: [number, string][] = [[5, 'Zamonlarni birinchi marta chalkashtirmasdan tushundim. Yozma ishga izoh yozib bergani juda foydali boʻldi.'], [5, 'Darslar qisqa, ishdan keyin ham ulguryapman.'], [4, 'Yaxshi, lekin oʻtgan zamon boʻlimida mashq koʻproq boʻlsa edi.'], [5, '']]

/** Namuna kursga ikki oylik sotuv, o'zlashtirish, sharh va tashriflar. Raqamlar o'ylab topilgan. */
export async function history(db: Db, course: typeof t.courses.$inferSelect, passwordHash: string) {
  // Har safar bir xil "tasodif"
  let x = 7
  const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647
  const DAY = 86400_000, now = Date.now(), ago = (d: number) => new Date(now - d * DAY)
  const tariffs = await db.select().from(t.tariffs).where(eq(t.tariffs.courseId, course.id)).orderBy(t.tariffs.price)
  const lessons = await db.select({ id: t.lessons.id, q: t.lessons.questions }).from(t.lessons).innerJoin(t.modules, eq(t.modules.id, t.lessons.moduleId)).where(eq(t.modules.courseId, course.id)).orderBy(asc(t.modules.position), asc(t.lessons.position))
  const [group] = await db.insert(t.groups).values({ courseId: course.id, name: 'Kuzgi guruh', startsAt: ago(50), open: false }).returning()
  const [promo] = await db.insert(t.promos).values([{ schoolId: course.schoolId, courseId: course.id, code: 'KANAL20', percent: 20, maxUses: 50 }, { schoolId: course.schoolId, code: 'DOSTIM', percent: 10 }]).returning()
  const dir = path.resolve(process.env.UPLOAD_DIR ?? '.data/files')
  const [sample] = await db.select().from(t.files).where(and(eq(t.files.access, 'receipt'), eq(t.files.name, 'chek.png'), gt(t.files.size, 1))).limit(1)
  const sources = ['telegram', 'telegram', 'telegram', 'instagram', 'instagram', 'youtube', 'katalog', '']
  for (const [i, name] of NAMES.entries()) {
    const days = 56 * (1 - i / NAMES.length) ** 1.25 + rnd() * 2 + 0.2
    const source = sources[Math.floor(rnd() * sources.length)], tariff = tariffs[rnd() > 0.62 ? 1 : 0], used = source === 'telegram' && rnd() > 0.45
    const [u] = await db.insert(t.users).values({ phone: `99890000${String(100 + i).padStart(4, '0')}`, name, role: 'student', passwordHash, phoneVerified: true }).returning()
    const [f] = await db.insert(t.files).values({ ownerId: u.id, courseId: course.id, access: 'receipt', name: 'chek.png', mime: 'image/png', size: sample?.size ?? 1 }).returning()
    if (sample && existsSync(path.join(dir, sample.id))) copyFileSync(path.join(dir, sample.id), path.join(dir, f.id))
    const discount = used ? tariff.price * 0.2 : 0
    await db.insert(t.orders).values({ courseId: course.id, studentId: u.id, tariffName: tariff.name, amount: tariff.price - discount, discount, promoId: used ? promo.id : null, source, receiptId: f.id, status: 'approved', createdAt: ago(days), reviewedAt: ago(days - 0.1) })
    const reached = i % 6 === 5 ? 0 : i % 4 === 0 ? 3 : Math.min(lessons.length, 1 + Math.floor(rnd() * lessons.length * 1.3))
    const whole = reached === lessons.length, idle = reached === 3 ? Math.min(days, 9 + rnd() * 12) : rnd() * Math.min(days, 6)
    const [e] = await db.insert(t.enrollments).values({ courseId: course.id, studentId: u.id, groupId: i < 9 ? group.id : null, source: 'order' as const, createdAt: ago(days - 0.1), lastSeenAt: reached ? ago(idle) : null, completedAt: whole ? ago(idle) : null, certificateCode: whole ? crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase() : null }).returning()
    for (const [k, l] of lessons.slice(0, reached).entries()) {
      const at = ago(idle + ((days - idle) * (reached - k - 1)) / reached)
      await db.insert(t.progress).values({ enrollmentId: e.id, lessonId: l.id, createdAt: at })
      if (l.q.length) await db.insert(t.attempts).values({ enrollmentId: e.id, lessonId: l.id, answers: {}, correct: l.q.length, total: l.q.length, score: 75 + Math.round(rnd() * 25), pending: false, longAnswers: [], createdAt: at })
    }
    if (reached > 3 && i / 3 < TEXTS.length && i % 3 !== 0) { const [rating, text] = TEXTS[Math.floor(i / 3)]; await db.insert(t.reviews).values({ enrollmentId: e.id, courseId: course.id, rating, text, createdAt: ago(idle) }).onConflictDoNothing() }
  }
  await db.insert(t.views).values(Array.from({ length: 60 }, (_, d) => ['telegram', 'instagram', 'youtube', 'katalog', ''].map((source, k) => ({ courseId: course.id, day: isoDay(ago(d)), source, n: Math.max(1, Math.round((9 - k * 1.7) * (0.5 + rnd()) * (1 - d / 100))) }))).flat()).onConflictDoNothing()
}
