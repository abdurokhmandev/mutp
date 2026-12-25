import { and, asc, desc, eq, gt, ilike, inArray, isNull, or, sql } from 'drizzle-orm'
import type { Db } from '../db.ts'
import { UserError } from '../errors.ts'
import { attempts, courses, enrollments, files, groups, lessons, modules, progress, schools, users, watches, works, workVersions, type User } from '../schema.ts'
import { cleanMarks, dueAt, isAudio, MAX_FILES, maxPoints, type Attach, type WorkInput } from '../task.ts'
import { finishIfReady, openedAt, outline, requireOpen } from './learning.ts'
import { notify, notifyStaff, type Tx } from './notify.ts'
import { isActive } from './people.ts'

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

/** Faqat shu odam shu kursga "ish" sifatida yuklagan fayllar. Nomi va turi bazadan olinadi. */
async function ownFiles(db: Tx, ids: unknown, ownerId: number, courseId: number): Promise<Attach[]> {
  const list = [...new Set((Array.isArray(ids) ? ids : []).map(String))]
  if (list.length > MAX_FILES) throw new UserError(`Koʻpi bilan ${MAX_FILES} ta fayl qoʻshiladi.`)
  if (!list.length) return []
  if (!list.every(id => UUID.test(id))) throw new UserError('Faylni qayta yuklang.')
  const rows = await db.select({ id: files.id, name: files.name, mime: files.mime, size: files.size }).from(files)
    .where(and(inArray(files.id, list), eq(files.ownerId, ownerId), eq(files.access, 'work'), eq(files.courseId, courseId)))
  if (rows.length !== list.length) throw new UserError('Faylni qayta yuklang.')
  return list.map(id => rows.find(r => r.id === id)!)
}

const workOf = (enrollmentId: number, lessonId: number) => and(eq(works.enrollmentId, enrollmentId), eq(works.lessonId, lessonId))

export async function myWork(db: Db, enrollmentId: number, lessonId: number) {
  const [work] = await db.select().from(works).where(workOf(enrollmentId, lessonId))
  if (!work) return null
  const versions = await db.select({ v: workVersions, reviewer: users.name }).from(workVersions).leftJoin(users, eq(users.id, workVersions.reviewerId))
    .where(eq(workVersions.workId, work.id)).orderBy(desc(workVersions.n))
  return { work, versions: versions.map(r => ({ ...r.v, reviewer: r.reviewer })) }
}

/** Qoralama va yuborish bitta yo'ldan o'tadi. Qator qulflanadi: ikki oynadan ikki marta yuborilmaydi. */
async function write(tx: Tx, user: User, lessonId: number, input: WorkInput) {
  const open = await requireOpen(tx, user, lessonId)
  const task = open.lesson.task
  if (!task) throw new UserError('Bu darsda uy vazifasi yoʻq.')
  await tx.insert(works).values({ enrollmentId: open.enrollment.id, lessonId }).onConflictDoNothing()
  const [work] = await tx.select().from(works).where(workOf(open.enrollment.id, lessonId)).for('update')
  if (work.status === 'sent') throw new UserError('Ishingiz ustozda. Oʻzgartirish uchun avval qaytarib oling.')
  if (work.status === 'accepted') throw new UserError('Bu ish allaqachon qabul qilingan.')
  const raw = String(input?.link ?? '').trim().slice(0, 500)
  const link = raw && !/^https?:\/\//i.test(raw) ? `https://${raw}` : raw
  if (link && !(URL.canParse(link) && /^https?:$/.test(new URL(link).protocol))) throw new UserError('Havolani toʻliq yozing, masalan https://docs.google.com/…')
  const own = await ownFiles(tx, input?.files, user.id, open.course.id)
  const draft = {
    text: task.ways.includes('text') ? String(input?.text ?? '').slice(0, 20_000) : '', link: task.ways.includes('link') ? link : '',
    files: own.filter(f => (isAudio(f) ? task.ways.includes('voice') || task.ways.includes('files') : task.ways.includes('files'))),
  }
  return { ...open, task, work, draft }
}

export const saveDraft = (db: Db, user: User, lessonId: number, input: WorkInput) => db.transaction(async tx => {
  const { work, draft } = await write(tx, user, lessonId, input)
  await tx.update(works).set(draft).where(eq(works.id, work.id))
})

export const sendWork = (db: Db, user: User, lessonId: number, input: WorkInput, now = new Date()) => db.transaction(async tx => {
  const { work, draft, task, lesson, course, enrollment, opened } = await write(tx, user, lessonId, input)
  if (!draft.text.trim() && !draft.link && !draft.files.length) throw new UserError('Ish boʻsh. Avval javobingizni qoʻshing.')
  const due = dueAt(task, opened, work.dueAt), missed = !!due && now > due
  // Qaytarilgan ishni tuzatish uchun muddat to'siq bo'lmaydi: birinchi nusxa vaqtida topshirilgan
  if (missed && !task.late && work.status === 'draft') throw new UserError('Topshirish muddati tugagan. Muddatni uzaytirishni ustozdan soʻrang.')
  const [last] = await tx.select({ n: workVersions.n }).from(workVersions).where(eq(workVersions.workId, work.id)).orderBy(desc(workVersions.n)).limit(1)
  await tx.insert(workVersions).values({ ...draft, workId: work.id, n: (last?.n ?? 0) + 1, late: missed && work.status === 'draft', createdAt: now })
  await tx.update(works).set({ ...draft, status: 'sent', sentAt: now }).where(eq(works.id, work.id))
  const certificate = await finishIfReady(tx, enrollment.id, course.id, lesson)
  await notifyStaff(tx, course.schoolId, 'works', last ? 'Ish qayta topshirildi' : 'Yangi uy vazifasi', `${user.name} · ${lesson.title}`, `/ustoz/tekshirish/${work.id}`)
  return { certificate }
})

/** Ustoz hali ochmagan ishni o'quvchi qaytarib olib, tuzatib yuborishi mumkin. */
export const withdrawWork = (db: Db, user: User, lessonId: number, now = new Date()) => db.transaction(async tx => {
  const { enrollment, lesson, opened } = await requireOpen(tx, user, lessonId)
  const [work] = await tx.select().from(works).where(workOf(enrollment.id, lessonId)).for('update')
  if (work?.status !== 'sent') throw new UserError('Bu ish allaqachon tekshirilgan.')
  await tx.delete(workVersions).where(and(eq(workVersions.workId, work.id), isNull(workVersions.decision)))
  const [before] = await tx.select({ id: workVersions.id }).from(workVersions).where(eq(workVersions.workId, work.id)).limit(1)
  // Muddatdan keyin qaytarib olingan ishni qayta yuborib bo'lmay qolardi
  const due = lesson.task && !lesson.task.late && !before ? dueAt(lesson.task, opened, work.dueAt) : null
  if (due && now > due) throw new UserError('Muddat tugagan: ishni qaytarib olsangiz, qayta yubora olmaysiz. Oʻzgartirish kerak boʻlsa, ustozga yozing.')
  await tx.update(works).set({ status: before ? 'returned' : 'draft', sentAt: null }).where(eq(works.id, work.id))
})

/* Ustoz tomoni */

const joined = (db: Tx) => db.select({
  work: works, lesson: lessons, course: courses, enrollment: enrollments, student: { id: users.id, name: users.name, phone: users.phone }, group: groups.name, start: groups.startsAt,
}).from(works).innerJoin(lessons, eq(lessons.id, works.lessonId)).innerJoin(modules, eq(modules.id, lessons.moduleId)).innerJoin(courses, eq(courses.id, modules.courseId))
  .innerJoin(enrollments, eq(enrollments.id, works.enrollmentId)).innerJoin(users, eq(users.id, enrollments.studentId)).leftJoin(groups, eq(groups.id, enrollments.groupId))

export type WorkFilter = { status?: 'sent' | 'returned' | 'accepted'; courseId?: number; lessonId?: number; q?: string }
export async function schoolWorks(db: Db, schoolId: number, f: WorkFilter = {}, limit = 200) {
  const like = f.q ? `%${f.q.replace(/[\\%_]/g, '\\$&')}%` : null
  const rows = await db.select({
    id: works.id, status: works.status, sentAt: works.sentAt, lesson: lessons.title, lessonId: lessons.id, course: courses.title, student: users.name, group: groups.name,
    n: workVersions.n, late: workVersions.late, points: workVersions.points, criteria: workVersions.criteria, files: workVersions.files, text: workVersions.text, link: workVersions.link,
  }).from(works).innerJoin(lessons, eq(lessons.id, works.lessonId)).innerJoin(modules, eq(modules.id, lessons.moduleId)).innerJoin(courses, eq(courses.id, modules.courseId))
    .innerJoin(enrollments, eq(enrollments.id, works.enrollmentId)).innerJoin(users, eq(users.id, enrollments.studentId)).leftJoin(groups, eq(groups.id, enrollments.groupId))
    .innerJoin(workVersions, and(eq(workVersions.workId, works.id), sql`${workVersions.n} = (select max(x.n) from ${workVersions} x where x.work_id = ${works.id})`))
    .where(and(eq(courses.schoolId, schoolId), f.status ? eq(works.status, f.status) : undefined, f.courseId ? eq(courses.id, f.courseId) : undefined, f.lessonId ? eq(lessons.id, f.lessonId) : undefined,
      like ? or(ilike(users.name, like), ilike(lessons.title, like)) : undefined))
    // Kutayotganlarda eng ko'p kutgani birinchi, tekshirilganlarda yangisi birinchi
    .orderBy(f.status === 'sent' ? asc(works.sentAt) : desc(works.sentAt), asc(works.id)).limit(limit)
  return rows
}

/** O'quvchilarning tugatgan darslari sanasi bilan. */
async function progressOf(db: Tx, ids: number[]) {
  const rows = ids.length ? await db.select({ e: progress.enrollmentId, l: progress.lessonId, at: progress.createdAt }).from(progress).where(inArray(progress.enrollmentId, ids)) : []
  return new Map([...Map.groupBy(rows, r => r.e)].map(([e, list]) => [e, new Map(list.map(r => [r.l, r.at]))]))
}
const NONE = new Map<number, Date>()
const orderOf = async (db: Tx, courseId: number) => (await outline(db, courseId)).flatMap(m => m.lessons)

export async function oneWork(db: Db, schoolId: number, workId: number) {
  const [row] = await joined(db).where(and(eq(works.id, workId), eq(courses.schoolId, schoolId)))
  if (!row) return null
  const versions = await db.select({ v: workVersions, reviewer: users.name }).from(workVersions).leftJoin(users, eq(users.id, workVersions.reviewerId)).where(eq(workVersions.workId, workId)).orderBy(desc(workVersions.n))
  if (!versions.length) return null // qoralamani ustoz ko'rmaydi
  const queue = (await db.select({ id: works.id }).from(works).innerJoin(lessons, eq(lessons.id, works.lessonId)).innerJoin(modules, eq(modules.id, lessons.moduleId)).innerJoin(courses, eq(courses.id, modules.courseId))
    .where(and(eq(courses.schoolId, schoolId), eq(works.status, 'sent'))).orderBy(asc(works.sentAt), asc(works.id)).limit(500)).map(r => r.id)
  const opened = openedAt(await orderOf(db, row.course.id), row.lesson.id, row.start ?? row.enrollment.createdAt, (await progressOf(db, [row.enrollment.id])).get(row.enrollment.id) ?? NONE, row.course.sequential)
  return { ...row, versions: versions.map(r => ({ ...r.v, reviewer: r.reviewer })), queue, due: row.lesson.task && dueAt(row.lesson.task, opened, row.work.dueAt) }
}
export type OneWork = NonNullable<Awaited<ReturnType<typeof oneWork>>>

export type Verdict = { points?: Record<string, unknown>; marks?: unknown; comment?: unknown; files?: unknown; accept?: boolean; remember?: boolean }
export const reviewWork = (db: Db, reviewer: User, schoolId: number, workId: number, versionId: number, input: Verdict) => db.transaction(async tx => {
  const [row] = await joined(tx).where(and(eq(works.id, workId), eq(courses.schoolId, schoolId))).for('update', { of: works })
  if (!row) throw new UserError('Ish topilmadi.')
  const [version] = await tx.select().from(workVersions).where(eq(workVersions.workId, workId)).orderBy(desc(workVersions.n)).limit(1)
  if (!version || version.id !== versionId) throw new UserError('Oʻquvchi ishni oʻzgartirgan. Sahifani yangilang.')
  const { work, lesson, course } = row, again = !!version.decision, accept = input.accept === true
  if (work.status === 'accepted' && !accept) throw new UserError('Qabul qilingan ishni qaytarib boʻlmaydi. Ball va izohni oʻzgartirishingiz mumkin.')
  // Baho qo'yilgach mezon o'zgargan bo'lsa ham shu nusxa o'z mezoni bilan qoladi
  const criteria = again ? version.criteria : lesson.task?.criteria ?? version.criteria
  const points: Record<string, number> = {}
  for (const c of criteria) {
    const p = Number(input.points?.[c.id])
    if (input.points?.[c.id] === '' || input.points?.[c.id] === undefined || !Number.isInteger(p) || p < 0 || p > c.points) {
      if (!accept && (input.points?.[c.id] === '' || input.points?.[c.id] === undefined)) continue // qaytarishda ball shart emas
      throw new UserError(`“${c.text}” uchun 0 dan ${c.points} gacha ball qoʻying.`)
    }
    points[c.id] = p
  }
  const comment = String(input.comment ?? '').trim().slice(0, 4000), marks = cleanMarks(input.marks, version.text.length)
  // Bahoni boshqa jamoa a'zosi o'zgartirsa, avvalgi fayllar o'z joyida qoladi
  const kept = version.replyFiles.filter(f => Array.isArray(input.files) && input.files.includes(f.id))
  const replyFiles = [...kept, ...await ownFiles(tx, (Array.isArray(input.files) ? input.files : []).filter(id => !kept.some(f => f.id === id)), reviewer.id, course.id)]
  if (!accept && !comment && !marks.length && !replyFiles.length) throw new UserError('Nimani tuzatish kerakligini yozing: izoh, matndagi belgi yoki ovozli javob.')
  await tx.update(workVersions).set({ decision: accept ? 'accepted' : 'returned', criteria, points, marks, comment, replyFiles, reviewerId: reviewer.id, reviewedAt: new Date() }).where(eq(workVersions.id, version.id))
  await tx.update(works).set({ status: accept ? 'accepted' : 'returned' }).where(eq(works.id, workId))
  if (input.remember && comment) {
    const [school] = await tx.select({ replies: schools.replies }).from(schools).where(eq(schools.id, schoolId)).for('update')
    await tx.update(schools).set({ replies: [comment.slice(0, 500), ...school.replies.filter(r => r !== comment.slice(0, 500))].slice(0, 20) }).where(eq(schools.id, schoolId))
  }
  if (accept) await finishIfReady(tx, row.enrollment.id, course.id, lesson)
  const sum = Object.values(points).reduce((a, b) => a + b, 0)
  await notify(tx, row.student.id, again ? 'Uy vazifasi bahosi oʻzgardi' : accept ? 'Uy vazifangiz qabul qilindi' : 'Uy vazifasini tuzatib yuboring',
    [`${lesson.title}${accept ? `: ${maxPoints(criteria)} balldan ${sum}` : ''}`, comment].filter(Boolean).join('\n'), `/oqish/${course.slug}/${lesson.id}#vazifa`)
})

export async function dropReply(db: Db, schoolId: number, text: string) {
  const [school] = await db.select({ replies: schools.replies }).from(schools).where(eq(schools.id, schoolId))
  await db.update(schools).set({ replies: school.replies.filter(r => r !== text) }).where(eq(schools.id, schoolId))
}

/* Baholar jurnali */

export type CellState = 'none' | 'shut' | 'todo' | 'late' | 'sent' | 'returned' | 'accepted' | 'passed' | 'failed' | 'pending'
export type Cell = { state: CellState; score: number | null; max: number | null; workId?: number }

/** Jurnal shu kursdan ochiladi: baholanadigan ishi bor va o'quvchisi eng ko'p. */
export async function busiestCourse(db: Db, schoolId: number) {
  const [row] = await db.select({ id: courses.id }).from(courses).innerJoin(enrollments, eq(enrollments.courseId, courses.id))
    .where(and(eq(courses.schoolId, schoolId), sql`exists (select 1 from ${lessons} join ${modules} on ${modules.id} = ${lessons.moduleId} where ${modules.courseId} = ${courses.id} and (jsonb_array_length(${lessons.questions}) > 0 or ${lessons.task} is not null))`))
    .groupBy(courses.id).orderBy(desc(sql`count(*)`), desc(courses.id)).limit(1)
  return row?.id ?? null
}

export async function journal(db: Db, courseId: number, groupId?: number, now = new Date()) {
  const cols = await db.select({ id: lessons.id, title: lessons.title, module: modules.title, task: lessons.task, openAfterDays: lessons.openAfterDays, pass: lessons.passPercent, quiz: sql<boolean>`jsonb_array_length(${lessons.questions}) > 0` })
    .from(lessons).innerJoin(modules, eq(modules.id, lessons.moduleId)).where(and(eq(modules.courseId, courseId), sql`(jsonb_array_length(${lessons.questions}) > 0 or ${lessons.task} is not null)`))
    .orderBy(asc(modules.position), asc(modules.id), asc(lessons.position), asc(lessons.id))
  const people = await db.select({ id: enrollments.id, userId: users.id, name: users.name, createdAt: enrollments.createdAt, expiresAt: enrollments.expiresAt, start: groups.startsAt, group: groups.name }).from(enrollments)
    .innerJoin(users, eq(users.id, enrollments.studentId)).leftJoin(groups, eq(groups.id, enrollments.groupId))
    .where(and(eq(enrollments.courseId, courseId), groupId ? eq(enrollments.groupId, groupId) : undefined)).orderBy(asc(users.name)).limit(1000)
  const ids = people.map(p => p.id), lids = cols.map(c => c.id)
  const [[course], order, done] = await Promise.all([db.select({ sequential: courses.sequential }).from(courses).where(eq(courses.id, courseId)), orderOf(db, courseId), progressOf(db, ids)])
  const [tries, sent] = ids.length && lids.length ? await Promise.all([
    db.select({ e: attempts.enrollmentId, l: attempts.lessonId, score: attempts.score, pending: attempts.pending }).from(attempts).where(and(inArray(attempts.enrollmentId, ids), inArray(attempts.lessonId, lids))),
    db.select({ id: works.id, e: works.enrollmentId, l: works.lessonId, status: works.status, dueAt: works.dueAt, points: workVersions.points, criteria: workVersions.criteria }).from(works)
      .leftJoin(workVersions, and(eq(workVersions.workId, works.id), sql`${workVersions.n} = (select max(x.n) from ${workVersions} x where x.work_id = ${works.id})`))
      .where(and(inArray(works.enrollmentId, ids), inArray(works.lessonId, lids))),
  ]) : [[], []]
  const key = (e: number, l: number) => `${e}-${l}`
  const byTry = Map.groupBy(tries, t => key(t.e, t.l)), byWork = new Map(sent.map(w => [key(w.e, w.l), w]))
  // Bitta darsda test ham, vazifa ham bo'lsa, ikki ustun chiqadi
  const columns = cols.flatMap(c => [...(c.quiz ? [{ id: c.id, title: c.title, module: c.module, kind: 'test' as const, max: null }] : []), ...(c.task ? [{ id: c.id, title: c.title, module: c.module, kind: 'work' as const, max: maxPoints(c.task.criteria) }] : [])])
  const rows = people.map(p => {
    const base = p.start ?? p.createdAt, closed = !isActive(p), own = done.get(p.id) ?? NONE
    const cells = cols.flatMap((c): Cell[] => {
      const opened = openedAt(order, c.id, base, own, course.sequential, now), shut = closed || !opened, out: Cell[] = []
      if (c.quiz) {
        const list = byTry.get(key(p.id, c.id)) ?? [], graded = list.filter(t => !t.pending), best = graded.length ? Math.round(Math.max(...graded.map(t => t.score))) : null
        out.push({ score: best, max: 100, state: list.some(t => t.pending) ? 'pending' : best === null ? (own.has(c.id) ? 'none' : shut ? 'shut' : 'todo') : best >= c.pass ? 'passed' : 'failed' })
      }
      if (c.task) {
        const w = byWork.get(key(p.id, c.id)), due = dueAt(c.task, opened, w?.dueAt ?? null)
        const sum = w?.criteria && Object.keys(w.points ?? {}).length ? Object.values(w.points!).reduce((a, b) => a + b, 0) : null
        out.push(!w || w.status === 'draft' ? { score: null, max: null, state: shut ? 'shut' : due && now > due ? 'late' : 'todo' }
          : { score: w.status === 'sent' ? null : sum, max: maxPoints(w.criteria?.length ? w.criteria : c.task.criteria), state: w.status, workId: w.id })
      }
      return out
    })
    const marked = cells.filter(c => c.score !== null && c.max)
    return { ...p, cells, avg: marked.length ? Math.round(marked.reduce((a, c) => a + (c.score! / c.max!) * 100, 0) / marked.length) : null }
  })
  return { columns, rows }
}
export type Journal = Awaited<ReturnType<typeof journal>>

/** Vazifani topshirmagan, lekin darsi ochiq o'quvchilar. */
async function owing(db: Tx, schoolId: number, lessonId: number, now: Date) {
  const [l] = await db.select({ lesson: lessons, course: courses }).from(lessons).innerJoin(modules, eq(modules.id, lessons.moduleId)).innerJoin(courses, eq(courses.id, modules.courseId))
    .where(and(eq(lessons.id, lessonId), eq(courses.schoolId, schoolId)))
  if (!l?.lesson.task) throw new UserError('Uy vazifasi topilmadi.')
  const rows = await db.select({ id: enrollments.id, userId: enrollments.studentId, createdAt: enrollments.createdAt, start: groups.startsAt, status: works.status, remindedAt: works.remindedAt }).from(enrollments)
    .leftJoin(groups, eq(groups.id, enrollments.groupId)).leftJoin(works, and(eq(works.enrollmentId, enrollments.id), eq(works.lessonId, lessonId)))
    .where(and(eq(enrollments.courseId, l.course.id), or(isNull(enrollments.expiresAt), gt(enrollments.expiresAt, now)), or(isNull(works.status), inArray(works.status, ['draft', 'returned']))))
  const [order, done] = await Promise.all([orderOf(db, l.course.id), progressOf(db, rows.map(r => r.id))])
  return { ...l, rows: rows.filter(r => openedAt(order, lessonId, r.start ?? r.createdAt, done.get(r.id) ?? NONE, l.course.sequential, now)) }
}

/** Bir o'quvchiga bitta vazifa bo'yicha kuniga bir martadan ko'p eslatilmaydi. */
export const remind = (db: Db, schoolId: number, lessonId: number, now = new Date()) => db.transaction(async tx => {
  const { lesson, course, rows } = await owing(tx, schoolId, lessonId, now)
  const list = rows.filter(r => !r.remindedAt || now.getTime() - r.remindedAt.getTime() > 20 * 3600_000)
  if (!list.length) throw new UserError(rows.length ? 'Hammaga bugun eslatilgan. Ertaga yana yuborishingiz mumkin.' : 'Hamma topshirgan, eslatadigan odam yoʻq.')
  for (const r of list) {
    await tx.insert(works).values({ enrollmentId: r.id, lessonId, remindedAt: now }).onConflictDoUpdate({ target: [works.enrollmentId, works.lessonId], set: { remindedAt: now } })
    await notify(tx, r.userId, 'Uy vazifasi kutmoqda', `${course.title} · ${lesson.title}`, `/oqish/${course.slug}/${lessonId}#vazifa`)
  }
  return list.length
})

/** Bitta o'quvchiga yangi muddat. */
export const extendDue = (db: Db, schoolId: number, enrollmentId: number, lessonId: number, due: Date) => db.transaction(async tx => {
  const [row] = await tx.select({ lesson: lessons, course: courses, studentId: enrollments.studentId }).from(enrollments).innerJoin(courses, eq(courses.id, enrollments.courseId))
    .innerJoin(modules, eq(modules.courseId, courses.id)).innerJoin(lessons, eq(lessons.moduleId, modules.id))
    .where(and(eq(enrollments.id, enrollmentId), eq(lessons.id, lessonId), eq(courses.schoolId, schoolId)))
  if (!row?.lesson.task) throw new UserError('Uy vazifasi topilmadi.')
  if (Number.isNaN(due.getTime()) || due < new Date()) throw new UserError('Bugundan keyingi sanani tanlang.')
  await tx.insert(works).values({ enrollmentId, lessonId, dueAt: due }).onConflictDoUpdate({ target: [works.enrollmentId, works.lessonId], set: { dueAt: due } })
  await notify(tx, row.studentId, 'Vazifa muddati uzaytirildi', row.lesson.title, `/oqish/${row.course.slug}/${lessonId}#vazifa`)
})

/* Video */

export async function saveWatch(db: Db, user: User, lessonId: number, url: string, at: number, total: number) {
  if (!Number.isFinite(at) || !Number.isFinite(total) || at < 0 || total <= 0 || total > 86400 || at > total + 5) return
  const { lesson, enrollment } = await requireOpen(db, user, lessonId)
  if (!lesson.blocks.some(b => b.type === 'video' && b.url === url)) return
  await db.insert(watches).values({ enrollmentId: enrollment.id, lessonId, url, at, far: at, total })
    .onConflictDoUpdate({ target: [watches.enrollmentId, watches.lessonId, watches.url], set: { at, total, far: sql`greatest(${watches.far}, excluded.far)`, updatedAt: new Date() } })
}
export const watchedIn = async (db: Db, enrollmentId: number, lessonId: number) =>
  new Map((await db.select().from(watches).where(and(eq(watches.enrollmentId, enrollmentId), eq(watches.lessonId, lessonId)))).map(w => [w.url, w.at / w.total > .97 ? 0 : w.at]))
