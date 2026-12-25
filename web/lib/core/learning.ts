import { and, asc, count, desc, eq, gte, inArray, sql } from 'drizzle-orm'
import type { Db } from '../db.ts'
import { UserError } from '../errors.ts'
import { byTeacher, grade, reasons, type Answers } from '../quiz.ts'
import { attempts, courses, enrollments, files, groups, lessons, members, modules, progress, schools, users, works, type Lesson, type User } from '../schema.ts'
import { notify, notifyStaff, type Tx } from './notify.ts'
import { DAY, isActive } from './people.ts'

/** Modul va darslar tartib bilan. Dars mazmuni bu yerda yo'q. */
export async function outline(db: Tx, courseId: number) {
  const mods = await db.select({ id: modules.id, title: modules.title }).from(modules)
    .where(eq(modules.courseId, courseId)).orderBy(asc(modules.position), asc(modules.id))
  const rows = mods.length ? await db.select({
    id: lessons.id, moduleId: lessons.moduleId, title: lessons.title, freePreview: lessons.freePreview, openAfterDays: lessons.openAfterDays,
    minutes: lessons.minutes, quiz: sql<boolean>`jsonb_array_length(${lessons.questions}) > 0`, task: sql<boolean>`${lessons.task} is not null`, video: sql<boolean>`${lessons.blocks} @> '[{"type":"video"}]'`,
    file: sql<boolean>`${lessons.blocks} @> '[{"type":"file"}]'`, // AI dasturi har darsga bitta maqsad gapini yozadi, u hali konspekt emas
    words: sql<boolean>`(jsonb_array_length(jsonb_path_query_array(${lessons.blocks}, '$[*] ? (@.type != "video" && @.type != "audio" && @.type != "file" && @.type != "button")')) > 1 or length(${lessons.blocks}::text) > 600)`, aiDraft: lessons.aiDraft,
  }).from(lessons).where(inArray(lessons.moduleId, mods.map(m => m.id))).orderBy(asc(lessons.position), asc(lessons.id)) : []
  return mods.map(m => ({ ...m, lessons: rows.filter(l => l.moduleId === m.id) }))
}
export type Outline = Awaited<ReturnType<typeof outline>>

export function lockedLessons(plan: Outline, done: Set<number>, sequential: boolean) {
  const all = plan.flatMap(m => m.lessons)
  const firstOpen = sequential ? all.findIndex(l => !done.has(l.id)) : -1
  return new Set(firstOpen < 0 ? [] : all.slice(firstOpen + 1).filter(l => !done.has(l.id)).map(l => l.id))
}

/** Sanasi kelmagan darslar: hisob guruh boshlangan yoki o'quvchi yozilgan kundan. */
export function openDates(plan: Outline, from: Date, now = new Date()) {
  const out = new Map<number, Date>()
  for (const l of plan.flatMap(m => m.lessons)) {
    const at = new Date(from.getTime() + l.openAfterDays * DAY)
    if (at > now) out.set(l.id, at)
  }
  return out
}

/** Dars shu o'quvchiga qachon ochilgan: o'z sanasida, ketma-ket kursda esa oldingi darslar tugaganda. Hali yopiq bo'lsa null. */
export function openedAt(order: { id: number; openAfterDays: number }[], lessonId: number, start: Date, doneAt: Map<number, Date>, sequential: boolean, now = new Date()) {
  const i = order.findIndex(l => l.id === lessonId)
  if (i < 0) return null
  let at = start.getTime() + order[i].openAfterDays * DAY
  if (sequential) for (const l of order.slice(0, i)) {
    const d = doneAt.get(l.id)
    if (d) at = Math.max(at, d.getTime())
    else if (!doneAt.has(lessonId)) return null
  }
  return at > now.getTime() ? null : new Date(at)
}

/** Dars, uning kursi va shu foydalanuvchining huquqi. Ruxsat bo'lmasa null. */
export async function openLesson(db: Tx, user: User | null, lessonId: number) {
  const [row] = await db.select({ lesson: lessons, course: courses, school: schools }).from(lessons)
    .innerJoin(modules, eq(modules.id, lessons.moduleId))
    .innerJoin(courses, eq(courses.id, modules.courseId))
    .innerJoin(schools, eq(schools.id, courses.schoolId))
    .where(eq(lessons.id, lessonId))
  if (!row) return null
  const isStaff = !!user && (row.school.ownerId === user.id
    || (await db.select().from(members).where(and(eq(members.schoolId, row.school.id), eq(members.userId, user.id)))).length > 0)
  const [mine] = user ? await db.select({ e: enrollments, start: groups.startsAt }).from(enrollments).leftJoin(groups, eq(groups.id, enrollments.groupId))
    .where(and(eq(enrollments.courseId, row.course.id), eq(enrollments.studentId, user.id))) : []
  const expired = !!mine && !isActive(mine.e)
  const enrollment = mine && !expired ? mine.e : null
  const plan = await outline(db, row.course.id)
  const doneAt = new Map(enrollment
    ? (await db.select({ id: progress.lessonId, at: progress.createdAt }).from(progress).where(eq(progress.enrollmentId, enrollment.id))).map(p => [p.id, p.at])
    : [])
  const done = new Set(doneAt.keys())
  const dates = enrollment ? openDates(plan, mine.start ?? enrollment.createdAt) : new Map<number, Date>()
  const locked = enrollment ? lockedLessons(plan, done, row.course.sequential) : new Set<number>()
  for (const id of dates.keys()) if (!done.has(id)) locked.add(id)
  const preview = row.lesson.freePreview && row.course.status === 'published'
  const allowed = isStaff || preview || (!!enrollment && !locked.has(lessonId))
  return { ...row, enrollment, expired, isStaff, plan, done, locked, dates, allowed, opened: enrollment ? openedAt(plan.flatMap(m => m.lessons), lessonId, mine.start ?? enrollment.createdAt, doneAt, row.course.sequential) : null }
}

export async function requireOpen(db: Tx, user: User, lessonId: number) {
  const open = await openLesson(db, user, lessonId)
  if (!open?.enrollment) throw new UserError(open?.expired ? 'Kursga kirish muddati tugagan.' : 'Avval kursga yoziling.')
  if (open.locked.has(lessonId)) throw new UserError(open.dates.has(lessonId) ? 'Bu dars hali ochilmagan.' : 'Avval oldingi darsni tugating.')
  return { ...open, enrollment: open.enrollment }
}

/** Kurs shu darsda tugasa, yangi sertifikat raqamini qaytaradi. */
async function markDone(db: Tx, enrollmentId: number, courseId: number, lessonId: number) {
  await db.insert(progress).values({ enrollmentId, lessonId }).onConflictDoNothing()
  const [{ total }] = await db.select({ total: count() }).from(lessons)
    .innerJoin(modules, eq(modules.id, lessons.moduleId)).where(eq(modules.courseId, courseId))
  const [{ done }] = await db.select({ done: count() }).from(progress).where(eq(progress.enrollmentId, enrollmentId))
  if (done < total) return null
  const [e] = await db.select().from(enrollments).where(eq(enrollments.id, enrollmentId))
  if (e.completedAt) return null
  const certificateCode = crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()
  await db.update(enrollments).set({ completedAt: new Date(), certificateCode }).where(eq(enrollments.id, enrollmentId))
  return certificateCode
}

/** Darsni tugatish uchun yana nima qolgan: test, uy vazifasi yoki hech narsa. */
export async function unmet(db: Tx, enrollmentId: number, lesson: Pick<Lesson, 'id' | 'questions' | 'passPercent' | 'task'>): Promise<'test' | 'work' | null> {
  if (lesson.questions.length) {
    const [ok] = await db.select({ id: attempts.id }).from(attempts)
      .where(and(eq(attempts.enrollmentId, enrollmentId), eq(attempts.lessonId, lesson.id), eq(attempts.pending, false), gte(attempts.score, lesson.passPercent))).limit(1)
    if (!ok) return 'test'
  }
  if (lesson.task && lesson.task.gate !== 'none') {
    const [work] = await db.select({ status: works.status, sentAt: works.sentAt }).from(works).where(and(eq(works.enrollmentId, enrollmentId), eq(works.lessonId, lesson.id)))
    if (!work || (lesson.task.gate === 'accepted' ? work.status !== 'accepted' : work.status === 'draft')) return 'work'
  }
  return null
}
export const finishIfReady = async (db: Tx, enrollmentId: number, courseId: number, lesson: Lesson) =>
  (await unmet(db, enrollmentId, lesson)) ? null : markDone(db, enrollmentId, courseId, lesson.id)

export async function completeLesson(db: Db, user: User, lessonId: number) {
  const { lesson, course, enrollment } = await requireOpen(db, user, lessonId)
  const left = await unmet(db, enrollment.id, lesson)
  if (left) throw new UserError(left === 'test' ? 'Bu dars testdan oʻtilganda tugaydi.' : 'Avval uy vazifasini topshiring.')
  return markDone(db, enrollment.id, course.id, lessonId)
}

export async function submitQuiz(db: Db, user: User, lessonId: number, answers: Answers) {
  return db.transaction(async tx => {
    const { lesson, course, enrollment } = await requireOpen(tx, user, lessonId)
    if (!lesson.questions.length) throw new UserError('Bu darsda test yoʻq.')
    // Urinishlar soni parallel so'rovlar bilan oshib ketmasin
    await tx.select().from(enrollments).where(eq(enrollments.id, enrollment.id)).for('update')
    const past = await tx.select().from(attempts)
      .where(and(eq(attempts.enrollmentId, enrollment.id), eq(attempts.lessonId, lessonId)))
    if (past.some(a => a.pending)) throw new UserError('Oldingi javobingiz hali tekshirilmoqda.')
    if (lesson.maxAttempts && past.length >= lesson.maxAttempts) throw new UserError('Urinishlar tugagan.')

    const { results, long, correct, total } = grade(lesson.questions, answers)
    for (const a of long) if (a.file) {
      const [f] = await tx.select().from(files).where(and(eq(files.id, a.file.id), eq(files.ownerId, user.id), eq(files.access, 'work'), eq(files.courseId, course.id)))
      if (!f) throw new UserError('Faylni qayta yuklang.')
      a.file.name = f.name
    }
    const pending = long.length > 0
    const score = pending ? 0 : (correct / total) * 100
    const passed = !pending && score >= lesson.passPercent
    await tx.insert(attempts).values({
      enrollmentId: enrollment.id, lessonId, answers, correct, total, score, pending, longAnswers: long,
    })
    if (passed) await finishIfReady(tx, enrollment.id, course.id, lesson)
    if (pending) await notifyStaff(tx, course.schoolId, 'works', 'Yangi ish topshirildi', `${user.name} · ${lesson.title}`, '/ustoz/tekshirish?tur=ishlar')
    return { pending, passed, score: Math.round(score), correct, total, results, why: reasons(lesson.questions) }
  })
}

const pendingFor = (schoolId: number) => and(eq(attempts.pending, true), eq(courses.schoolId, schoolId))

export const pendingAttempts = (db: Db, schoolId: number) =>
  db.select({ attempt: attempts, student: users.name, lesson: lessons.title, course: courses.title }).from(attempts)
    .innerJoin(lessons, eq(lessons.id, attempts.lessonId)).innerJoin(modules, eq(modules.id, lessons.moduleId))
    .innerJoin(courses, eq(courses.id, modules.courseId))
    .innerJoin(enrollments, eq(enrollments.id, attempts.enrollmentId)).innerJoin(users, eq(users.id, enrollments.studentId))
    .where(pendingFor(schoolId)).orderBy(asc(attempts.id))

export async function reviewAttempt(db: Db, schoolId: number, attemptId: number, marks: Record<string, boolean>, comment: string) {
  await db.transaction(async tx => {
    const [row] = await tx.select({ attempt: attempts, lesson: lessons, course: courses, studentId: enrollments.studentId }).from(attempts)
      .innerJoin(lessons, eq(lessons.id, attempts.lessonId)).innerJoin(modules, eq(modules.id, lessons.moduleId))
      .innerJoin(courses, eq(courses.id, modules.courseId))
      .innerJoin(enrollments, eq(enrollments.id, attempts.enrollmentId))
      .where(and(pendingFor(schoolId), eq(attempts.id, attemptId))).for('update', { of: attempts })
    if (!row) throw new UserError('Bu javob topilmadi yoki allaqachon baholangan.')
    const { attempt, lesson, course } = row
    if (attempt.longAnswers.some(a => typeof marks[a.id] !== 'boolean')) throw new UserError('Har bir javobni baholang.')
    const correct = attempt.correct + attempt.longAnswers.filter(a => marks[a.id]).length
    const score = (correct / attempt.total) * 100
    await tx.update(attempts).set({ pending: false, correct, score, comment: comment.trim().slice(0, 1000) })
      .where(eq(attempts.id, attemptId))
    const passed = score >= lesson.passPercent
    if (passed) await finishIfReady(tx, attempt.enrollmentId, course.id, lesson)
    const homework = lesson.questions.every(q => byTeacher(q.kind))
    const [{ n }] = await tx.select({ n: count() }).from(attempts).where(and(eq(attempts.enrollmentId, attempt.enrollmentId), eq(attempts.lessonId, lesson.id)))
    const title = !homework ? 'Javobingiz tekshirildi' : passed ? 'Ishingiz qabul qilindi' : lesson.maxAttempts && n >= lesson.maxAttempts ? 'Ishingiz qabul qilinmadi' : 'Ishni qayta topshiring'
    await notify(tx, row.studentId, title, [`${lesson.title}${homework ? '' : `: ${Math.round(score)}%`}`, comment.trim()].filter(Boolean).join('\n'), `/oqish/${course.slug}/${lesson.id}`)
  })
}

export const lessonAttempts = (db: Db, enrollmentId: number, lessonId: number) =>
  db.select().from(attempts).where(and(eq(attempts.enrollmentId, enrollmentId), eq(attempts.lessonId, lessonId))).orderBy(desc(attempts.id))
