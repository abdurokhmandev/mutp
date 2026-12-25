'use server'
import { and, eq, isNull } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { clientIp, currentUser, flush, guard, myDesks, requireUser, safePath, signIn, signOut, type FormState } from '@/lib/auth'
import * as acc from '@/lib/core/account'
import { discounted, findPromo, placeOrder } from '@/lib/core/commerce'
import { askCourse } from '@/lib/core/leads'
import * as learn from '@/lib/core/learning'
import { notify, notifyStaff } from '@/lib/core/notify'
import { saveReview } from '@/lib/core/people'
import { saveDraft, sendWork, withdrawWork } from '@/lib/core/works'
import { getDb } from '@/lib/db'
import { UserError } from '@/lib/errors'
import { isPalette } from '@/lib/adras'
import { parsePhone } from '@/lib/format'
import { rulesOf } from '@/lib/site'
import type { Answers } from '@/lib/quiz'
import type { WorkInput } from '@/lib/task'
import { comments, courses, members, notifications, schools, tariffs, users } from '@/lib/schema'

const s = (d: FormData, k: string) => String(d.get(k) ?? '')
const paletteKey = (v: string) => (isPalette(v) ? v : 'anor')

/** Kirish so'rovining o'zida cookie hali yo'q, shuning uchun foydalanuvchi alohida beriladi. */
async function hasDesk(userId: number) {
  const db = await getDb()
  return (await db.select({ id: schools.id }).from(schools).where(eq(schools.ownerId, userId))).length > 0
    || (await db.select().from(members).where(eq(members.userId, userId)).limit(1)).length > 0
}
export async function loginAction(_: FormState, d: FormData) {
  return guard(async () => {
    const user = await acc.login(await getDb(), s(d, 'phone'), s(d, 'password'), await clientIp())
    await signIn(user.id)
    redirect(safePath(d.get('keyin'), user.role === 'admin' ? '/admin' : (await hasDesk(user.id)) ? '/ustoz' : '/kabinet'))
  })
}
export async function registerAction(_: FormState, d: FormData) {
  return guard(async () => {
    const db = await getDb()
    await acc.limit(db, `register:${await clientIp()}`, 10, 60)
    const isTeacher = d.has('school')
    const user = await acc.register(db, { name: s(d, 'name'), phone: s(d, 'phone'), password: s(d, 'password'), school: isTeacher ? s(d, 'school') : undefined })
    if (isTeacher) await db.update(schools).set({ palette: paletteKey(s(d, 'palette')) }).where(eq(schools.ownerId, user.id))
    await signIn(user.id)
    redirect(isTeacher ? '/ustoz' : safePath(d.get('keyin'), '/kurslar'))
  })
}
/** Hisobi bor o'quvchi ham maktab ocha oladi. */
export async function openSchoolAction(_: FormState, d: FormData) {
  return guard(async () => {
    const user = await requireUser('/maktab-ochish')
    if ((await myDesks()).some(d => d.role === 'owner')) redirect('/ustoz')
    const name = s(d, 'school').trim().slice(0, 60)
    if (name.length < 2) throw new UserError('Maktabingizga nom bering.')
    const db = await getDb()
    await db.insert(schools).values({ ownerId: user.id, name, handle: await acc.freeHandle(db, name), palette: paletteKey(s(d, 'palette')) })
    if (user.role === 'student') await db.update(users).set({ role: 'teacher' }).where(eq(users.id, user.id))
    redirect('/ustoz')
  })
}
export async function logoutAction() {
  await signOut()
  redirect('/')
}

export async function unlinkTelegram(_: FormState) {
  return guard(async () => {
    const user = await requireUser('/hisob')
    await (await getDb()).update(users).set({ telegramChatId: null }).where(eq(users.id, user.id))
    revalidatePath('/', 'layout')
    return { ok: 'Telegramga xabar endi bormaydi' }
  })
}
export async function startReset(_: FormState, d: FormData) {
  return guard(async () => {
    const db = await getDb()
    await acc.limit(db, `reset:${await clientIp()}`, 8, 60)
    const phone = parsePhone(s(d, 'phone'))
    const [user] = phone ? await db.select({ id: users.id }).from(users).where(eq(users.phone, phone)) : []
    if (!user) throw new UserError('Bu raqam bilan hisob topilmadi.')
    redirect(`/parol?t=${await acc.startCheck(db, user.id, 'reset')}`)
  })
}
export async function finishReset(token: string, _: FormState, d: FormData) {
  return guard(async () => {
    await signIn(await acc.resetPassword(await getDb(), token, s(d, 'password')))
    redirect('/hisob')
  })
}
export async function saveAccount(_: FormState, d: FormData) {
  return guard(async () => {
    const user = await requireUser('/hisob')
    const name = s(d, 'name').trim().slice(0, 80)
    if (name.length < 2) throw new UserError('Ismingizni yozing.')
    await (await getDb()).update(users).set({ name }).where(eq(users.id, user.id))
    revalidatePath('/', 'layout')
  })
}
export async function changePassword(_: FormState, d: FormData) {
  return guard(async () => {
    const user = await requireUser('/hisob')
    const db = await getDb()
    await acc.limit(db, `password:${user.id}`, 8, 15)
    if (!(await acc.checkPassword(s(d, 'old').slice(0, 200), user.passwordHash))) throw new UserError('Hozirgi parol notoʻgʻri.')
    await db.update(users).set({ passwordHash: await acc.hashPassword(acc.requirePassword(s(d, 'password'))) }).where(eq(users.id, user.id))
    return { ok: 'Parol almashtirildi' }
  })
}

export async function buy(courseId: number, tariffId: number, _: FormState, d: FormData) {
  return guard(async () => {
    const user = await requireUser()
    const id = s(d, 'receipt')
    const r = await placeOrder(await getDb(), user, { courseId, tariffId, receiptId: /^[0-9a-f-]{36}$/.test(id) ? id : null, promo: s(d, 'promo'), source: s(d, 'source'), split: d.has('split'), rest: d.has('rest') })
    revalidatePath('/', 'layout')
    if (r === 'enrolled') redirect('/kabinet')
    return { ok: 'Chek yuborildi' }
  })
}

/** Kurs sahifasidagi savol. Kirmagan odam ham yozadi, shuning uchun manzil bo'yicha cheklangan. */
export async function askAbout(courseId: number, _: FormState, d: FormData) {
  return guard(async () => {
    if (s(d, 'sayt')) return { ok: 'Yuborildi' } // yashirin maydonni faqat robot to'ldiradi
    const db = await getDb()
    await acc.limit(db, `ariza:${await clientIp()}`, 8, 60)
    await askCourse(db, courseId, { name: s(d, 'name'), phone: s(d, 'phone'), question: s(d, 'question'), source: s(d, 'source'), user: await currentUser() })
    return { ok: 'Savolingiz ustozga yetdi' }
  })
}

export async function checkPromo(courseId: number, tariffId: number, code: string): Promise<{ error: string } | { code: string; percent: number; amount: number }> {
  try {
    const user = await requireUser()
    const db = await getDb()
    await acc.limit(db, `promo:${user.id}`, 20, 15)
    const [row] = await db.select({ price: tariffs.price, schoolId: courses.schoolId }).from(tariffs).innerJoin(courses, eq(courses.id, tariffs.courseId))
      .where(and(eq(tariffs.id, tariffId), eq(courses.id, courseId)))
    if (!row) throw new UserError('Tarifni tanlang.')
    const promo = await findPromo(db, row.schoolId, courseId, String(code))
    return { code: promo.code, percent: promo.percent, amount: discounted(row.price, promo) }
  } catch (e) {
    if (e instanceof UserError) return { error: e.message }
    throw e
  }
}
export async function reviewCourse(courseId: number, _: FormState, d: FormData) {
  return guard(async () => {
    await saveReview(await getDb(), await requireUser(), courseId, Number(s(d, 'rating')), s(d, 'text'))
    revalidatePath('/k', 'layout')
    return { ok: 'Rahmat, sharhingiz kurs sahifasida chiqdi' }
  })
}

export async function sendQuiz(lessonId: number, answers: Answers) {
  const user = await requireUser()
  try {
    if (!answers || typeof answers !== 'object' || JSON.stringify(answers).length > 200_000) throw new UserError('Javob notoʻgʻri.')
    const r = await learn.submitQuiz(await getDb(), user, lessonId, answers)
    after(flush)
    revalidatePath('/', 'layout')
    return r
  } catch (e) {
    if (e instanceof UserError) return { error: e.message }
    throw e
  }
}
/** Uy vazifasi: qoralama jim saqlanadi, yuborish va qaytarib olish sahifani yangilaydi. */
async function onWork<T>(fn: () => Promise<T>): Promise<T | { error: string }> {
  try { return await fn() } catch (e) {
    if (e instanceof UserError) return { error: e.message }
    throw e
  }
}
export const draftWork = async (lessonId: number, input: WorkInput) => onWork(async () => { await saveDraft(await getDb(), await requireUser(), Number(lessonId), input); return {} as { error?: string } })
export async function submitWork(lessonId: number, input: WorkInput) {
  return onWork(async (): Promise<{ error?: string; certificate?: string | null }> => {
    const user = await requireUser(), db = await getDb()
    await acc.limit(db, `work:${user.id}`, 40, 60)
    const r = await sendWork(db, user, Number(lessonId), input)
    after(flush)
    revalidatePath('/', 'layout')
    return r
  })
}
export async function recallWork(lessonId: number) {
  return onWork(async (): Promise<{ error?: string }> => { await withdrawWork(await getDb(), await requireUser(), Number(lessonId)); revalidatePath('/', 'layout'); return {} })
}
export async function finishLesson(lessonId: number, next: string, _: FormState) {
  return guard(async () => {
    const code = await learn.completeLesson(await getDb(), await requireUser(), lessonId)
    revalidatePath('/', 'layout')
    redirect(code ? `/sertifikat/${code}?yangi=1` : `${safePath(next, '/kabinet').split('?')[0]}?tugadi=${lessonId}`)
  })
}
export async function addComment(lessonId: number, parentId: number | null, _: FormState, d: FormData) {
  return guard(async () => {
    const user = await requireUser()
    const db = await getDb()
    const open = await learn.openLesson(db, user, lessonId)
    if (!open?.allowed || !(open.enrollment || open.isStaff)) throw new UserError('Savol berish uchun kursga yoziling.')
    if (!open.isStaff && !rulesOf(open.school).questions) throw new UserError('Bu maktabda dars savollari yopiq.')
    const text = s(d, 'text').trim().slice(0, 3000)
    if (!text) throw new UserError('Matn yozing.')
    await acc.limit(db, `comment:${user.id}`, 30, 60)
    let parent: typeof comments.$inferSelect | undefined
    if (parentId) {
      [parent] = await db.select().from(comments).where(and(eq(comments.id, parentId), eq(comments.lessonId, lessonId)))
      if (!parent) throw new UserError('Savol topilmadi.')
    }
    await db.insert(comments).values({ lessonId, authorId: user.id, parentId: parent ? parent.parentId ?? parent.id : null, text })
    const href = `/oqish/${open.course.slug}/${lessonId}#savollar`
    const body = `${user.name}: ${text}`.slice(0, 200)
    if (parent && parent.authorId !== user.id) await notify(db, parent.authorId, 'Savolingizga javob keldi', body, href)
    if (!parent && !open.isStaff) await notifyStaff(db, open.school.id, 'works', 'Darsda yangi savol', body, '/ustoz/tekshirish?tur=savollar')
    revalidatePath(`/oqish/${open.course.slug}/${lessonId}`)
    revalidatePath('/ustoz', 'layout')
  })
}
export async function readNotifications() {
  const user = await requireUser()
  await (await getDb()).update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)))
  revalidatePath('/', 'layout')
}
