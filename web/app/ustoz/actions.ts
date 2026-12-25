'use server'
import { and, asc, desc, eq, ilike, inArray, max, or } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { DESK, guard, myDesks, requireDesk, requireUser, type FormState } from '@/lib/auth'
import { isPalette } from '@/lib/adras'
import { cleanBlocks } from '@/lib/blocks'
import { cleanDays, cleanTariffs, createPromo, remindPlan, reviewOrder, saveTariffs, slugTaken, takeCash } from '@/lib/core/commerce'
import { cleanGift, cleanPlan, PARTS, type Part } from '@/lib/core/ai'
import { reviewAttempt } from '@/lib/core/learning'
import { dropReply, extendDue, remind, reviewWork, type Verdict } from '@/lib/core/works'
import { notify } from '@/lib/core/notify'
import { addMember, addStudents, AUDIENCES, audienceIds, broadcast, DAY, ownEnrollment, setAccess, setGroup, type Audience } from '@/lib/core/people'
import { limit } from '@/lib/core/account'
import { getDb } from '@/lib/db'
import { UserError } from '@/lib/errors'
import { isHandle, slugify } from '@/lib/format'
import { cleanSite, type Item, type Rules, type Site } from '@/lib/site'
import { cleanQuestions } from '@/lib/quiz'
import { cleanTask, endOfDay } from '@/lib/task'
import { courses, enrollments, files, groups, invites, lessons, members, modules, orders, promos, reviews, schools, tariffs, users } from '@/lib/schema'

const s = (d: FormData, k: string, n = 200) => String(d.get(k) ?? '').trim().slice(0, n)

async function ownCourse(id: number) {
  const { school, user } = await requireDesk('content')
  const db = await getDb()
  const [course] = await db.select().from(courses).where(and(eq(courses.id, id), eq(courses.schoolId, school.id)))
  if (!course) throw new UserError('Kurs topilmadi.')
  return { db, school, user, course }
}
async function ownModule(id: number) {
  const { school } = await requireDesk('content')
  const db = await getDb()
  const [row] = await db.select({ mod: modules, course: courses }).from(modules).innerJoin(courses, eq(courses.id, modules.courseId))
    .where(and(eq(modules.id, id), eq(courses.schoolId, school.id)))
  if (!row) throw new UserError('Modul topilmadi.')
  return { db, ...row }
}
async function ownLesson(id: number) {
  const { school } = await requireDesk('content')
  const db = await getDb()
  const [row] = await db.select({ lesson: lessons, course: courses }).from(lessons).innerJoin(modules, eq(modules.id, lessons.moduleId))
    .innerJoin(courses, eq(courses.id, modules.courseId)).where(and(eq(lessons.id, id), eq(courses.schoolId, school.id)))
  if (!row) throw new UserError('Dars topilmadi.')
  return { db, ...row }
}
async function ownImage(id: string, userId: number, current: string | null) {
  if (id === current) return current // boshqa jamoa a'zosi yuklagan bo'lishi mumkin
  if (!/^[0-9a-f-]{36}$/.test(id)) return null
  const [f] = await (await getDb()).select().from(files).where(and(eq(files.id, id), eq(files.ownerId, userId), eq(files.access, 'public')))
  return f?.id ?? null
}
const refresh = (courseId: number) => revalidatePath(`/ustoz/kurslar/${courseId}`, 'layout')

/* Cheklar va javoblar */
export async function approveOrder(id: number, _: FormState) {
  return guard(async () => { const { school } = await requireDesk('sales'); await reviewOrder(await getDb(), school.id, id, true); revalidatePath('/ustoz', 'layout'); return { ok: 'Toʻlov tasdiqlandi, kurs ochildi' } })
}
export async function rejectOrder(id: number, _: FormState, d: FormData) {
  return guard(async () => { const { school } = await requireDesk('sales'); await reviewOrder(await getDb(), school.id, id, false, s(d, 'reason')); revalidatePath('/ustoz', 'layout'); return { ok: 'Rad etildi, sabab oʻquvchiga yuborildi' } })
}
export async function cashPart(orderId: number, _: FormState) {
  return guard(async () => { const { school } = await requireDesk('sales'); await takeCash(await getDb(), school.id, orderId); revalidatePath('/ustoz', 'layout'); return { ok: 'Naqd toʻlov yozildi, kirish uzaydi' } })
}
export async function remindPart(orderId: number, _: FormState) {
  return guard(async () => { const { school } = await requireDesk('sales'); await remindPlan(await getDb(), school.id, orderId); return { ok: 'Eslatma yuborildi' } })
}
export async function gradeAttempt(id: number, answerIds: string[], _: FormState, d: FormData) {
  return guard(async () => {
    const { school } = await requireDesk('works')
    const marks = Object.fromEntries(answerIds.flatMap(a => { const v = d.get(`m-${a}`); return v === 'ha' ? [[a, true]] : v === 'yoq' ? [[a, false]] : [] }))
    await reviewAttempt(await getDb(), school.id, id, marks, s(d, 'comment', 1000))
    revalidatePath('/ustoz', 'layout')
    return { ok: 'Baho oʻquvchiga yuborildi' }
  })
}

/** Bahodan keyin keyingi kutayotgan ishga o'tadi. */
export async function gradeWork(workId: number, versionId: number, next: number | null, input: Verdict): Promise<FormState> {
  return guard(async () => {
    const { user, school } = await requireDesk('works')
    await reviewWork(await getDb(), user, school.id, Number(workId), Number(versionId), input ?? {})
    revalidatePath('/ustoz', 'layout')
    if (next) redirect(`/ustoz/tekshirish/${Number(next)}`)
    return { ok: input.accept ? 'Ish qabul qilindi' : 'Ish tuzatishga qaytarildi' }
  })
}
export async function forgetReply(text: string): Promise<FormState> {
  return guard(async () => { const { school } = await requireDesk('works'); await dropReply(await getDb(), school.id, String(text)); revalidatePath('/ustoz/tekshirish', 'layout') })
}
export async function remindWork(lessonId: number, _: FormState) {
  return guard(async () => { const { school } = await requireDesk('works'); const n = await remind(await getDb(), school.id, lessonId); revalidatePath('/ustoz/baholar'); return { ok: `${n} oʻquvchiga eslatma yuborildi` } })
}
export async function extendWork(enrollmentId: number, lessonId: number, _: FormState, d: FormData) {
  return guard(async () => {
    const { school } = await requireDesk('works'), raw = s(d, 'due')
    if (!/^20\d\d-\d\d-\d\d$/.test(raw)) throw new UserError('Sanani tanlang.')
    await extendDue(await getDb(), school.id, enrollmentId, lessonId, endOfDay(raw))
    revalidatePath('/ustoz/baholar')
    return { ok: 'Yangi muddat oʻquvchiga yuborildi' }
  })
}

/* Kurs */
export async function createCourse(_: FormState, d: FormData) {
  return guard(async () => {
    const { school } = await requireDesk('content')
    const db = await getDb()
    const title = s(d, 'title', 120)
    if (title.length < 3) throw new UserError('Kurs nomini yozing.')
    const [course] = await db.insert(courses).values({ schoolId: school.id, title, slug: await freeSlug(db, title) }).returning()
    redirect(`/ustoz/kurslar/${course.id}`)
  })
}
export async function saveCourse(id: number, _: FormState, d: FormData) {
  return guard(async () => {
    const { db, user, course } = await ownCourse(id)
    const title = s(d, 'title', 120)
    if (title.length < 3) throw new UserError('Kurs nomini yozing.')
    await db.update(courses).set({
      title, summary: s(d, 'summary', 300), description: s(d, 'description', 8000), category: s(d, 'category', 40), level: s(d, 'level', 40),
      outcomes: String(d.get('outcomes') ?? '').split('\n').map(o => o.replace(/^[-•]\s*/, '').trim().slice(0, 160)).filter(Boolean).slice(0, 12),
      coverId: await ownImage(s(d, 'cover'), user.id, course.coverId),
    }).where(eq(courses.id, id))
    refresh(id)
  })
}
export async function saveAccess(id: number, _: FormState, d: FormData) {
  return guard(async () => {
    const { db } = await ownCourse(id)
    const seats = s(d, 'seatLimit') ? Number(s(d, 'seatLimit')) : null
    if (seats !== null && (!Number.isInteger(seats) || seats < 1 || seats > 1_000_000)) throw new UserError('Oʻrinlar soni 1 dan katta butun son boʻlsin.')
    let raw: unknown
    try { raw = JSON.parse(String(d.get('tariffs'))) } catch { throw new UserError('Tariflar notoʻgʻri.') }
    const rows = cleanTariffs(raw)
    await db.update(courses).set({
      sequential: d.has('sequential'), unlisted: d.has('unlisted'), watermark: d.has('watermark'), seatLimit: seats,
    }).where(eq(courses.id, id))
    await saveTariffs(db, id, rows)
    refresh(id)
  })
}
async function freeSlug(db: Awaited<ReturnType<typeof getDb>>, title: string) {
  const base = slugify(title) || 'kurs'
  let slug = base
  for (let n = 2; await slugTaken(db, slug); n++) slug = `${base}-${n}`
  return slug
}
/** Darslar, savollar va tariflar ko'chadi. O'quvchi, guruh va sharhlar yo'q. */
export async function copyCourse(id: number, _: FormState) {
  return guard(async () => {
    const { db, course: { id: _id, createdAt, ...course } } = await ownCourse(id)
    const title = `${course.title} (nusxa)`.slice(0, 120)
    const slug = await freeSlug(db, title)
    const copy = await db.transaction(async tx => {
      const [copy] = await tx.insert(courses).values({ ...course, title, slug, status: 'draft' }).returning()
      for (const { id: tid, ...t } of await tx.select().from(tariffs).where(eq(tariffs.courseId, id)).orderBy(asc(tariffs.id))) await tx.insert(tariffs).values({ ...t, courseId: copy.id })
      for (const { id: mid, ...m } of await tx.select().from(modules).where(eq(modules.courseId, id)).orderBy(asc(modules.position))) {
        const [mod] = await tx.insert(modules).values({ ...m, courseId: copy.id }).returning()
        const rows = await tx.select().from(lessons).where(eq(lessons.moduleId, mid)).orderBy(asc(lessons.position))
        if (rows.length) await tx.insert(lessons).values(rows.map(({ id: lid, ...l }) => ({ ...l, moduleId: mod.id })))
      }
      return copy
    })
    revalidatePath('/ustoz/kurslar')
    redirect(`/ustoz/kurslar/${copy.id}`)
  })
}
export async function publishCourse(id: number, on: boolean, _: FormState) {
  return guard(async () => {
    const { db, school, course } = await ownCourse(id)
    if (on) {
      if (!school.approved) throw new UserError('Maktabingiz hali tasdiqlanmagan. Tasdiqlangach sotuvga chiqara olasiz.')
      const price = await db.select().from(tariffs).where(eq(tariffs.courseId, course.id))
      if (!price.length) throw new UserError('Avval “Narx va kirish” boʻlimida narxni belgilang.')
      if (price.some(t => t.price > 0) && !school.cardNumber) throw new UserError('Avval maktab sozlamalarida toʻlov kartasini kiriting.')
      const [any] = await db.select({ id: lessons.id }).from(lessons).innerJoin(modules, eq(modules.id, lessons.moduleId)).where(eq(modules.courseId, course.id)).limit(1)
      if (!any) throw new UserError('Avval kamida bitta dars qoʻshing.')
      const unread = await db.select({ title: lessons.title }).from(lessons).innerJoin(modules, eq(modules.id, lessons.moduleId)).where(and(eq(modules.courseId, course.id), eq(lessons.aiDraft, true)))
      if (unread.length) throw new UserError(`AI yozgan ${unread.length} ta darsni hali koʻrib chiqmadingiz: “${unread[0].title}”${unread.length > 1 ? ' va boshqalar' : ''}. Ochib, oʻqib, saqlang.`)
    }
    await db.update(courses).set({ status: on ? 'published' : 'draft' }).where(eq(courses.id, id))
    refresh(id)
  })
}
export async function deleteCourse(id: number, _: FormState) {
  return guard(async () => {
    const { db } = await ownCourse(id)
    const [[a], [b]] = await Promise.all([
      db.select({ id: enrollments.id }).from(enrollments).where(eq(enrollments.courseId, id)).limit(1),
      db.select({ id: orders.id }).from(orders).where(eq(orders.courseId, id)).limit(1)])
    if (a || b) throw new UserError('Bu kursda oʻquvchi yoki toʻlov bor, uni oʻchirib boʻlmaydi. Sotuvdan olib qoʻying.')
    await db.delete(courses).where(eq(courses.id, id))
    redirect('/ustoz/kurslar')
  })
}

/* Modul va darslar */
export async function addModule(courseId: number, _: FormState, d: FormData) {
  return guard(async () => {
    const { db } = await ownCourse(courseId)
    const [{ p }] = await db.select({ p: max(modules.position) }).from(modules).where(eq(modules.courseId, courseId))
    await db.insert(modules).values({ courseId, title: s(d, 'title') || 'Yangi modul', position: (p ?? -1) + 1 })
    refresh(courseId)
  })
}
export async function renameModule(id: number, title: string) {
  const { db, course } = await ownModule(id)
  if (title.trim()) await db.update(modules).set({ title: title.trim().slice(0, 200) }).where(eq(modules.id, id))
  refresh(course.id)
}
export async function deleteModule(id: number, _: FormState) {
  return guard(async () => {
    const { db, course } = await ownModule(id)
    if ((await db.select({ id: lessons.id }).from(lessons).where(eq(lessons.moduleId, id)).limit(1)).length) throw new UserError('Avval moduldagi darslarni oʻchiring yoki koʻchiring.')
    await db.delete(modules).where(eq(modules.id, id))
    refresh(course.id)
  })
}
/** Butun dastur tartibini saqlaydi. Ro'yxat bazadagiga aynan mos bo'lmasa (kimdir o'zgartirgan) rad etiladi. */
export async function reorder(courseId: number, plan: { id: number; lessons: number[] }[]): Promise<FormState> {
  return guard(async () => {
    const { db } = await ownCourse(courseId)
    await db.transaction(async tx => {
      const mods = (await tx.select({ id: modules.id }).from(modules).where(eq(modules.courseId, courseId))).map(m => m.id)
      const known = mods.length ? (await tx.select({ id: lessons.id }).from(lessons).where(inArray(lessons.moduleId, mods))).map(l => l.id) : []
      const same = (a: number[], b: number[]) => a.length === b.length && new Set(a).size === a.length && a.every(x => b.includes(x))
      if (!Array.isArray(plan) || !same(plan.map(m => m.id), mods) || !same(plan.flatMap(m => m.lessons), known)) throw new UserError('Dastur oʻzgargan. Sahifani yangilang.')
      for (const [position, m] of plan.entries()) {
        await tx.update(modules).set({ position }).where(eq(modules.id, m.id))
        for (const [k, id] of m.lessons.entries()) await tx.update(lessons).set({ position: k, moduleId: m.id }).where(eq(lessons.id, id))
      }
    })
    refresh(courseId)
  })
}
export async function addLesson(moduleId: number, _: FormState, d: FormData) {
  return guard(async () => {
    const { db, course } = await ownModule(moduleId)
    const title = s(d, 'title')
    if (!title) throw new UserError('Dars nomini yozing.')
    const [{ p }] = await db.select({ p: max(lessons.position) }).from(lessons).where(eq(lessons.moduleId, moduleId))
    const [lesson] = await db.insert(lessons).values({ moduleId, title, position: (p ?? -1) + 1 }).returning()
    refresh(course.id)
    redirect(`/ustoz/kurslar/${course.id}/dars/${lesson.id}`)
  })
}
export async function copyLesson(id: number, _: FormState) {
  return guard(async () => {
    const { db, course, lesson: { id: _id, ...lesson } } = await ownLesson(id)
    const [{ p }] = await db.select({ p: max(lessons.position) }).from(lessons).where(eq(lessons.moduleId, lesson.moduleId))
    await db.insert(lessons).values({ ...lesson, title: `${lesson.title} (nusxa)`.slice(0, 200), position: (p ?? 0) + 1 })
    refresh(course.id)
  })
}
export async function deleteLesson(id: number, _: FormState) {
  return guard(async () => {
    const { db, course } = await ownLesson(id)
    await db.delete(lessons).where(eq(lessons.id, id))
    refresh(course.id)
  })
}
/** Ustoz ko'rib tuzatgan AI dasturi: modul va darslar mavjudlarining oxiriga qo'shiladi. */
export async function addPlan(courseId: number, raw: unknown): Promise<{ error?: string; lessons?: { id: number; title: string }[] }> {
  let made: { id: number; title: string }[] = []
  const r = await guard(async () => {
    const { db } = await ownCourse(courseId)
    const plan = cleanPlan(raw)
    made = await db.transaction(async tx => {
      const [{ p }] = await tx.select({ p: max(modules.position) }).from(modules).where(eq(modules.courseId, courseId))
      const out: typeof made = []
      for (const [i, m] of plan.modules.entries()) {
        const [mod] = await tx.insert(modules).values({ courseId, title: m.title, position: (p ?? -1) + 1 + i }).returning()
        out.push(...await tx.insert(lessons).values(m.lessons.map((l, k) => ({ moduleId: mod.id, title: l.title, position: k, minutes: l.minutes, blocks: l.goal ? [{ type: 'text' as const, text: l.goal }] : [] }))).returning({ id: lessons.id, title: lessons.title }))
      }
      return out
    })
    refresh(courseId)
  })
  return r?.error ? { error: r.error } : { lessons: made }
}
/** Bir nechta darsni ketma-ket yozdirish: natija "ko'rib chiqing" belgisi bilan saqlanadi. Sotuvdagi kursda ishlamaydi, u yerda o'quvchi darrov ko'rib qoladi. */
export async function saveGift(id: number, raw: unknown): Promise<FormState> {
  return guard(async () => {
    const { db, course, lesson } = await ownLesson(id)
    if (course.status === 'published') throw new UserError('Kurs sotuvda: darsni ochib, AI yozganini koʻrib saqlang.')
    const g = cleanGift(raw, Object.keys(PARTS) as Part[])
    await db.update(lessons).set({
      blocks: cleanBlocks([...lesson.blocks, ...g.blocks]), questions: cleanQuestions([...lesson.questions, ...g.questions]), task: lesson.task ?? g.task, minutes: lesson.minutes || g.minutes, aiDraft: true,
    }).where(eq(lessons.id, id))
    refresh(course.id)
  })
}
export type LessonDraft = { title: string; blocks: unknown; questions: unknown; passPercent: number; maxAttempts: number; freePreview: boolean; openAfterDays: number; minutes: number; task: unknown }
export async function saveLesson(id: number, draft: LessonDraft): Promise<FormState> {
  return guard(async () => {
    const { db, course, lesson } = await ownLesson(id)
    const title = String(draft?.title ?? '').trim().slice(0, 200)
    if (!title) throw new UserError('Dars nomini yozing.')
    const int = (v: unknown, lo: number, hi: number, d: number) => (Number.isInteger(v) ? Math.min(hi, Math.max(lo, v as number)) : d)
    await db.update(lessons).set({
      title, blocks: cleanBlocks(draft.blocks), questions: cleanQuestions(draft.questions),
      passPercent: int(draft.passPercent, 1, 100, 70), maxAttempts: int(draft.maxAttempts, 0, 20, 0), freePreview: draft.freePreview === true, openAfterDays: int(draft.openAfterDays, 0, 365, 0),
      minutes: int(draft.minutes, 0, 600, 0), task: cleanTask(draft.task, lesson.task), aiDraft: false,
    }).where(eq(lessons.id, id))
    refresh(course.id)
    return { ok: 'Dars saqlandi' }
  })
}

/* Maktab */
export async function saveSchool(_: FormState, d: FormData) {
  return guard(async () => {
    const { user, school } = await requireDesk('school')
    const db = await getDb()
    const name = s(d, 'name', 60), handle = s(d, 'handle', 40).toLowerCase()
    const telegram = s(d, 'telegram', 80).replace(/^(https?:\/\/)?(t\.me\/)?@?/, '')
    if (name.length < 2) throw new UserError('Maktab nomini yozing.')
    if (!isHandle(handle)) throw new UserError('Manzilda 3–30 ta lotin harfi, raqam yoki chiziqcha boʻlsin. Bu manzil band boʻlishi ham mumkin.')
    if (telegram && !/^\w{4,32}$/.test(telegram)) throw new UserError('Telegram manzilini @nom koʻrinishida yozing.')
    const [taken] = await db.select({ id: schools.id }).from(schools).where(eq(schools.handle, handle))
    if (taken && taken.id !== school.id) throw new UserError('Bu manzil band, boshqasini tanlang.')
    await db.update(schools).set({
      name, handle, telegram, headline: s(d, 'headline', 160), about: s(d, 'about', 3000), logoId: await ownImage(s(d, 'logo'), user.id, school.logoId),
    }).where(eq(schools.id, school.id))
    revalidatePath('/ustoz', 'layout')
  })
}

/** Muharrirdagi sayt. Begona yoki yo'q rasm jimgina tushib qoladi, buzuq havola esa xato beradi. */
export async function saveSite(raw: string): Promise<FormState> {
  return guard(async () => {
    const { user, school } = await requireDesk('school')
    if (typeof raw !== 'string' || raw.length > 400_000) throw new UserError('Sayt juda katta. Baʼzi boʻlimlarni olib tashlang.')
    let doc: { site?: unknown; palette?: unknown }
    try { doc = JSON.parse(raw) } catch { throw new UserError('Sahifani yangilab, qayta urining.') }
    const site = cleanSite(doc?.site), db = await getDb()
    const ids = [...new Set(siteImages(site))], had = new Set(school.site ? siteImages(school.site) : [])
    const mine = ids.length ? await db.select({ id: files.id }).from(files).where(and(inArray(files.id, ids), eq(files.ownerId, user.id), eq(files.access, 'public'))) : []
    const ok = new Set([...mine.map(f => f.id), ...had])
    const keep = (v: unknown) => (ok.has(v as string) ? v : '')
    for (const x of site.pages.flatMap(p => p.sections)) {
      if ('image' in x) x.image = keep(x.image)
      if (Array.isArray(x.images)) x.images = x.images.filter(i => ok.has(i))
      if (Array.isArray(x.items)) for (const i of x.items as Item[]) if (i.image) i.image = keep(i.image) as string
    }
    await db.update(schools).set({ site, palette: typeof doc.palette === 'string' && isPalette(doc.palette) ? doc.palette : school.palette }).where(eq(schools.id, school.id))
    revalidatePath('/', 'layout')
    return { ok: 'Saytga chiqarildi' }
  })
}
const siteImages = (site: Site) => site.pages.flatMap(p => p.sections).flatMap(x => [x.image, ...(Array.isArray(x.images) ? x.images : []), ...(Array.isArray(x.items) ? (x.items as Item[]).map(i => i.image) : [])]).filter((v): v is string => typeof v === 'string' && !!v)

export async function saveRules(_: FormState, d: FormData) {
  return guard(async () => {
    const { school } = await requireDesk('school')
    const rules: Rules = { catalog: d.has('catalog'), questions: d.has('questions'), reviews: d.has('reviews'), chat: d.has('chat'), leads: d.has('leads'), welcome: s(d, 'welcome', 280), certText: s(d, 'certText', 200), certSigner: s(d, 'certSigner', 80), certRole: s(d, 'certRole', 80) }
    await (await getDb()).update(schools).set({ rules }).where(eq(schools.id, school.id))
    revalidatePath('/', 'layout')
  })
}

export async function saveCard(_: FormState, d: FormData) {
  return guard(async () => {
    const { school } = await requireDesk('school')
    const card = s(d, 'card', 40).replace(/\D/g, '')
    if (card && card.length !== 16) throw new UserError('Karta raqami 16 ta raqamdan iborat.')
    if (card && s(d, 'holder').length < 3) throw new UserError('Karta egasining ismini yozing, oʻquvchi pul oʻtkazishda solishtiradi.')
    await (await getDb()).update(schools).set({ cardNumber: card, cardHolder: s(d, 'holder', 60).toUpperCase() }).where(eq(schools.id, school.id))
    revalidatePath('/ustoz', 'layout')
  })
}
export async function switchDesk(schoolId: number) {
  if ((await myDesks()).some(d => d.school.id === schoolId)) (await cookies()).set(DESK, String(schoolId), { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 31536000 })
  revalidatePath('/ustoz', 'layout')
  redirect('/ustoz')
}

export async function searchDesk(raw: string): Promise<{ href: string; title: string; hint: string; icon: 'book' | 'text' | 'team' }[]> {
  const { school, can } = await requireDesk('students')
  const q = String(raw).trim().slice(0, 60)
  if (q.length < 2) return []
  const like = (v: string) => `%${v.replace(/[\\%_]/g, '\\$&')}%`
  const digits = q.replace(/\D/g, '')
  const db = await getDb()
  const content = can('content')
  const [cs, ls, st] = await Promise.all([
    content ? db.select({ id: courses.id, title: courses.title }).from(courses).where(and(eq(courses.schoolId, school.id), ilike(courses.title, like(q)))).orderBy(desc(courses.id)).limit(5) : [],
    content ? db.select({ id: lessons.id, title: lessons.title, courseId: courses.id, course: courses.title }).from(lessons).innerJoin(modules, eq(modules.id, lessons.moduleId)).innerJoin(courses, eq(courses.id, modules.courseId))
      .where(and(eq(courses.schoolId, school.id), ilike(lessons.title, like(q)))).limit(6) : [],
    db.select({ id: enrollments.id, name: users.name, course: courses.title }).from(enrollments).innerJoin(users, eq(users.id, enrollments.studentId)).innerJoin(courses, eq(courses.id, enrollments.courseId))
      .where(and(eq(courses.schoolId, school.id), or(ilike(users.name, like(q)), digits.length > 3 ? ilike(users.phone, like(digits)) : undefined))).orderBy(desc(enrollments.id)).limit(6),
  ])
  return [...st.map(x => ({ href: `/ustoz/oquvchilar/${x.id}`, title: x.name, hint: x.course, icon: 'team' as const })),
    ...cs.map(x => ({ href: `/ustoz/kurslar/${x.id}`, title: x.title, hint: 'Kurs', icon: 'book' as const })),
    ...ls.map(x => ({ href: `/ustoz/kurslar/${x.courseId}/dars/${x.id}`, title: x.title, hint: x.course, icon: 'text' as const }))]
}

/* Jamoa */
export async function addMemberAction(_: FormState, d: FormData) {
  return guard(async () => {
    const { school } = await requireDesk('school')
    await addMember(await getDb(), school.id, s(d, 'phone'), s(d, 'role'))
    revalidatePath('/ustoz/jamoa')
    return { ok: 'Jamoaga qoʻshildi' }
  })
}
export async function removeMember(userId: number, _: FormState) {
  return guard(async () => {
    const { school } = await requireDesk('school')
    await (await getDb()).delete(members).where(and(eq(members.schoolId, school.id), eq(members.userId, userId)))
    revalidatePath('/ustoz/jamoa')
  })
}

/* O'quvchilar */
const refreshPeople = () => revalidatePath('/ustoz', 'layout')
export async function addStudentsAction(_: FormState, d: FormData) {
  return guard(async () => {
    const { school } = await requireDesk('students')
    const r = await addStudents(await getDb(), school.id, Number(s(d, 'course')), s(d, 'list', 60_000), cleanDays(s(d, 'accessDays')))
    refreshPeople()
    return { ok: [r.opened && `${r.opened} ta oʻquvchiga kurs ochildi.`, r.invited && `${r.invited} tasi hali roʻyxatdan oʻtmagan, shu raqam bilan kirganda kurs ochiladi.`, r.already && `${r.already} tasida kurs bor edi.`].filter(Boolean).join(' ') }
  })
}
export async function cancelInvite(courseId: number, phone: string, _: FormState) {
  return guard(async () => {
    const { school } = await requireDesk('students')
    const db = await getDb()
    if ((await db.select().from(courses).where(and(eq(courses.id, courseId), eq(courses.schoolId, school.id)))).length)
      await db.delete(invites).where(and(eq(invites.courseId, courseId), eq(invites.phone, phone)))
    refreshPeople()
  })
}
export async function extendAccess(id: number, _: FormState, d: FormData) {
  return guard(async () => {
    const { school } = await requireDesk('students')
    const db = await getDb()
    const { e } = await ownEnrollment(db, school.id, id)
    const days = cleanDays(s(d, 'days'))
    const from = Math.max(Date.now(), e.expiresAt?.getTime() ?? 0)
    await setAccess(db, school.id, id, days ? new Date(from + days * DAY) : null)
    refreshPeople()
  })
}
export async function closeAccess(id: number, _: FormState) {
  return guard(async () => { const { school } = await requireDesk('students'); await setAccess(await getDb(), school.id, id, new Date()); refreshPeople() })
}
export async function saveStudent(id: number, _: FormState, d: FormData) {
  return guard(async () => {
    const { school } = await requireDesk('students')
    const db = await getDb()
    await setGroup(db, school.id, id, Number(s(d, 'group')) || null)
    await db.update(enrollments).set({ note: s(d, 'note', 2000) }).where(eq(enrollments.id, id))
    refreshPeople()
  })
}

/* Guruhlar */
export async function addGroup(courseId: number, _: FormState, d: FormData) {
  return guard(async () => {
    const { db } = await ownCourse(courseId)
    const name = s(d, 'name', 60), start = s(d, 'start')
    if (name.length < 2) throw new UserError('Guruhga nom bering.')
    if (!/^\d{4}-\d\d-\d\d$/.test(start) || Number.isNaN(Date.parse(start))) throw new UserError('Boshlanish sanasini tanlang.')
    await db.update(groups).set({ open: false }).where(eq(groups.courseId, courseId))
    await db.insert(groups).values({ courseId, name, startsAt: new Date(`${start}T00:00:00+05:00`) })
    refresh(courseId)
  })
}
async function ownGroup(id: number) {
  const { school } = await requireDesk('content')
  const db = await getDb()
  const [row] = await db.select({ g: groups }).from(groups).innerJoin(courses, eq(courses.id, groups.courseId)).where(and(eq(groups.id, id), eq(courses.schoolId, school.id)))
  if (!row) throw new UserError('Guruh topilmadi.')
  return { db, group: row.g }
}
/** Bir vaqtda bitta guruhga qabul ochiq bo'ladi. */
export async function toggleGroup(id: number, _: FormState) {
  return guard(async () => {
    const { db, group } = await ownGroup(id)
    await db.update(groups).set({ open: false }).where(eq(groups.courseId, group.courseId))
    if (!group.open) await db.update(groups).set({ open: true }).where(eq(groups.id, id))
    refresh(group.courseId)
  })
}
export async function deleteGroup(id: number, _: FormState) {
  return guard(async () => { const { db, group } = await ownGroup(id); await db.delete(groups).where(eq(groups.id, id)); refresh(group.courseId) })
}

/* Promokod, xabar, sharh */
export async function addPromo(_: FormState, d: FormData) {
  return guard(async () => {
    const { school } = await requireDesk('sales')
    const until = s(d, 'until')
    await createPromo(await getDb(), school.id, {
      code: s(d, 'code'), percent: Number(s(d, 'percent')), courseId: Number(s(d, 'course')) || null,
      maxUses: s(d, 'maxUses') ? Number(s(d, 'maxUses')) : null, expiresAt: until ? new Date(`${until}T23:59:59+05:00`) : null,
    })
    revalidatePath('/ustoz/promokodlar')
    return { ok: 'Promokod tayyor' }
  })
}
export async function togglePromo(id: number, active: boolean, _: FormState) {
  return guard(async () => {
    const { school } = await requireDesk('sales')
    await (await getDb()).update(promos).set({ active }).where(and(eq(promos.id, id), eq(promos.schoolId, school.id)))
    revalidatePath('/ustoz/promokodlar')
  })
}
export async function countAudience(audience: string, courseId: number | null) {
  const { school } = await requireDesk('news')
  return Object.hasOwn(AUDIENCES, audience) ? (await audienceIds(await getDb(), school.id, audience as Audience, Number(courseId) || null)).length : 0
}
export async function sendBroadcast(_: FormState, d: FormData) {
  return guard(async () => {
    const { school } = await requireDesk('news')
    const db = await getDb()
    await limit(db, `news:${school.id}`, 20, 1440)
    const n = await broadcast(db, school.id, { audience: s(d, 'audience') as Audience, courseId: Number(s(d, 'course')) || null, title: s(d, 'title'), body: s(d, 'body', 1000) })
    revalidatePath('/ustoz/xabarlar')
    return { ok: `${n} ta oʻquvchiga yuborildi` }
  })
}
export async function replyReview(enrollmentId: number, _: FormState, d: FormData) {
  return guard(async () => {
    const { school } = await requireDesk('content')
    const db = await getDb()
    const { course, student } = await ownEnrollment(db, school.id, enrollmentId)
    const reply = s(d, 'reply', 1000)
    await db.update(reviews).set({ reply }).where(eq(reviews.enrollmentId, enrollmentId))
    if (reply) await notify(db, student.id, 'Sharhingizga javob keldi', reply, `/k/${course.slug}#sharhlar`)
    refresh(course.id)
  })
}

/* Admin */
export async function setApproved(schoolId: number, on: boolean, _: FormState) {
  return guard(async () => {
    const user = await requireUser('/admin')
    if (user.role !== 'admin') throw new UserError('Ruxsat yoʻq.')
    const db = await getDb()
    const [school] = await db.update(schools).set({ approved: on }).where(eq(schools.id, schoolId)).returning()
    if (school) await notify(db, school.ownerId, on ? 'Maktabingiz tasdiqlandi' : 'Maktab toʻxtatildi', on ? 'Endi kurslaringizni sotuvga chiqara olasiz.' : 'Sababini bilish uchun biz bilan bogʻlaning.', '/ustoz/kurslar')
    revalidatePath('/admin')
  })
}
