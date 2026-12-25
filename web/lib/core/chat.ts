import { and, asc, desc, eq, gt, ilike, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm'
import type { Db } from '../db.ts'
import { UserError } from '../errors.ts'
import { chatReads, chats, courses, enrollments, files, groups, members, messages, notifications, schools, users, type Chat, type User } from '../schema.ts'
import { rulesOf } from '../site.ts'
import { staffFor } from '../roles.ts'
import type { Attach } from '../task.ts'
import { limit } from './account.ts'
import type { Tx } from './notify.ts'

export type Side = 'ustoz' | 'kabinet'
export const chatHref = (side: Side, id: number) => `/${side}/suhbat/${id}`
export const MAX_CHAT_FILES = 5

const openNow = or(isNull(enrollments.expiresAt), gt(enrollments.expiresAt, sql`now()`))
/** Umumiy suhbatda kimlar bor: kirishi ochiq o'quvchilar, guruhniki bo'lsa faqat shu guruh. */
const inRoom = (c: Pick<Chat, 'courseId' | 'groupId'>) => and(eq(enrollments.courseId, c.courseId!), c.groupId ? eq(enrollments.groupId, c.groupId) : undefined, openNow)

async function isStaff(db: Tx, schoolId: number, userId: number) {
  const [own] = await db.select({ id: schools.id }).from(schools).where(and(eq(schools.id, schoolId), eq(schools.ownerId, userId)))
  if (own) return true
  return (await db.select({ id: members.userId }).from(members).where(and(eq(members.schoolId, schoolId), eq(members.userId, userId)))).length > 0
}
async function staffOf(db: Tx, schoolId: number) {
  const [s] = await db.select({ id: schools.ownerId }).from(schools).where(eq(schools.id, schoolId))
  const team = await db.select({ id: members.userId }).from(members).where(and(eq(members.schoolId, schoolId), inArray(members.role, staffFor('works'))))
  return [...new Set([s.id, ...team.map(m => m.id)])]
}

/** Suhbat va undagi o'rni. Begonaga null: borligini ham bildirmaymiz. */
export async function roomOf(db: Tx, user: User, chatId: number) {
  const [row] = await db.select({ chat: chats, school: schools, course: courses.title, group: groups.name, student: users.name, phone: users.phone }).from(chats).innerJoin(schools, eq(schools.id, chats.schoolId))
    .leftJoin(courses, eq(courses.id, chats.courseId)).leftJoin(groups, eq(groups.id, chats.groupId)).leftJoin(users, eq(users.id, chats.studentId)).where(eq(chats.id, chatId))
  if (!row) return null
  if (await isStaff(db, row.chat.schoolId, user.id)) return { ...row, staff: true, mayWrite: true }
  if (row.chat.studentId) return row.chat.studentId === user.id ? { ...row, staff: false, mayWrite: rulesOf(row.school).chat } : null
  const [e] = await db.select({ id: enrollments.id }).from(enrollments).where(and(inRoom(row.chat), eq(enrollments.studentId, user.id)))
  return e ? { ...row, staff: false, mayWrite: !row.chat.readOnly } : null
}
export type Room = NonNullable<Awaited<ReturnType<typeof roomOf>>>

/** O'quvchi bilan yakka suhbat: bo'lmasa ochiladi. */
export async function directChat(db: Db, schoolId: number, studentId: number) {
  const [known] = await db.select({ id: enrollments.id }).from(enrollments).innerJoin(courses, eq(courses.id, enrollments.courseId)).where(and(eq(courses.schoolId, schoolId), eq(enrollments.studentId, studentId))).limit(1)
  if (!known) throw new UserError('Suhbat faqat maktab oʻquvchisi bilan ochiladi.')
  await db.insert(chats).values({ schoolId, studentId }).onConflictDoNothing()
  const [row] = await db.select({ id: chats.id }).from(chats).where(and(eq(chats.schoolId, schoolId), eq(chats.studentId, studentId)))
  return row.id
}

/** Kurs yoki guruh uchun umumiy suhbat. Bor bo'lsa, faqat qoidasi yangilanadi. */
export async function openRoom(db: Db, schoolId: number, courseId: number, groupId: number | null, readOnly: boolean) {
  const [course] = await db.select({ id: courses.id }).from(courses).where(and(eq(courses.id, courseId), eq(courses.schoolId, schoolId)))
  if (!course) throw new UserError('Kursni tanlang.')
  if (groupId && !(await db.select({ id: groups.id }).from(groups).where(and(eq(groups.id, groupId), eq(groups.courseId, courseId)))).length) throw new UserError('Guruh shu kursniki emas.')
  await db.insert(chats).values({ schoolId, courseId, groupId, readOnly }).onConflictDoNothing()
  const [row] = await db.update(chats).set({ readOnly }).where(and(eq(chats.courseId, courseId), groupId ? eq(chats.groupId, groupId) : isNull(chats.groupId))).returning()
  return row.id
}
export async function closeRoom(db: Db, schoolId: number, chatId: number) {
  const [gone] = await db.delete(chats).where(and(eq(chats.id, chatId), eq(chats.schoolId, schoolId), isNull(chats.studentId))).returning()
  if (!gone) throw new UserError('Suhbat topilmadi.')
}

const brief = (t: string, f: Attach[]) => t.replace(/\s+/g, ' ').trim().slice(0, 120) || (f[0]?.mime.startsWith('audio/') ? 'Ovozli xabar' : f[0]?.mime.startsWith('image/') ? 'Rasm' : f.length ? 'Fayl' : '')

export type ChatRow = { id: number; direct: boolean; title: string; hint: string; seed: string; palette: string | null; logoId: string | null; last: string; lastAt: string; mine: boolean; unread: number }
/** Suhbatlar ro'yxati, oxirgi xabari tepada. Ustozga bitta maktabniki, o'quvchiga hammasi. */
export async function chatList(db: Tx, user: User, schoolId: number | null): Promise<ChatRow[]> {
  const staff = schoolId !== null
  const mine = await db.select({ chat: chats, school: schools, course: courses.title, group: groups.name, student: users.name, read: chatReads.lastId, since: staff ? sql<Date | null>`null` : enrollments.createdAt }).from(chats)
    .innerJoin(schools, eq(schools.id, chats.schoolId)).leftJoin(courses, eq(courses.id, chats.courseId)).leftJoin(groups, eq(groups.id, chats.groupId)).leftJoin(users, eq(users.id, chats.studentId))
    .leftJoin(chatReads, and(eq(chatReads.chatId, chats.id), eq(chatReads.userId, user.id)))
    .leftJoin(enrollments, staff ? sql`false` : and(eq(enrollments.studentId, user.id), eq(enrollments.courseId, chats.courseId), or(isNull(chats.groupId), eq(chats.groupId, enrollments.groupId)), openNow))
    .where(staff ? eq(chats.schoolId, schoolId) : or(eq(chats.studentId, user.id), sql`${enrollments.id} is not null`)).orderBy(desc(chats.lastAt)).limit(300)
  if (!mine.length) return []
  const ids = mine.map(m => m.chat.id)
  const [last, fresh] = await Promise.all([
    db.selectDistinctOn([messages.chatId], { chatId: messages.chatId, text: messages.text, files: messages.files, authorId: messages.authorId, author: users.name, at: messages.createdAt }).from(messages).innerJoin(users, eq(users.id, messages.authorId))
      .where(and(inArray(messages.chatId, ids), isNull(messages.deletedAt))).orderBy(messages.chatId, desc(messages.id)),
    // Yakka suhbatga jamoadan kimdir javob bergan bo'lsa, u hammaga o'qilgan hisoblanadi
    db.select({ chatId: messages.chatId, n: sql<number>`count(*)::int` }).from(messages).innerJoin(chats, eq(chats.id, messages.chatId)).leftJoin(chatReads, and(eq(chatReads.chatId, chats.id), eq(chatReads.userId, user.id)))
      .where(and(inArray(messages.chatId, ids), isNull(messages.deletedAt), ne(messages.authorId, user.id), sql`${messages.id} > coalesce(${chatReads.lastId}, 0)`,
        staff ? sql`(${chats.studentId} is null or ${messages.id} > coalesce((select max(m.id) from ${messages} m where m.chat_id = ${chats.id} and m.author_id <> ${chats.studentId}), 0))`
          : sql`(${chats.studentId} is not null or ${messages.createdAt} > (select min(e.created_at) from ${enrollments} e where e.course_id = ${chats.courseId} and e.student_id = ${user.id}))`)).groupBy(messages.chatId),
  ])
  const lastOf = new Map(last.map(l => [l.chatId, l])), n = new Map(fresh.map(f => [f.chatId, f.n]))
  return mine.flatMap(({ chat, school, course, group, student }) => {
    const l = lastOf.get(chat.id), direct = !!chat.studentId
    if (direct && !l) return [] // ochilgan-u, hech kim yozmagan
    const text = l ? brief(l.text, l.files) : 'Hali xabar yoʻq'
    return [{
      id: chat.id, direct, title: direct ? (staff ? student! : school.name) : group ?? course!, hint: direct ? '' : group ? course! : 'Kurs suhbati', seed: direct ? (staff ? student! : school.name) : course!,
      palette: direct && staff ? null : school.palette, logoId: direct && !staff ? school.logoId : null,
      last: l && !direct && l.authorId !== user.id ? `${l.author.split(' ')[0]}: ${text}` : text, lastAt: (l?.at ?? chat.createdAt).toISOString(), mine: l?.authorId === user.id, unread: n.get(chat.id) ?? 0,
    }]
  }).sort((a, b) => b.lastAt.localeCompare(a.lastAt))
}

export type Msg = { id: number; authorId: number; author: string; staff: boolean; text: string; files: Attach[]; at: string; reply: { id: number; author: string; text: string } | null }
const PAGE = 50
/** `after`: yangilari, `before`: eskilari, ikkalasi ham bo'lmasa oxirgi sahifa. Tartibi eskidan yangiga. */
export async function chatMessages(db: Tx, room: Pick<Room, 'chat'>, { after, before }: { after?: number; before?: number } = {}): Promise<{ list: Msg[]; more: boolean }> {
  const rows = await db.select({ m: messages, author: users.name }).from(messages).innerJoin(users, eq(users.id, messages.authorId))
    .where(and(eq(messages.chatId, room.chat.id), isNull(messages.deletedAt), after ? gt(messages.id, after) : undefined, before ? lt(messages.id, before) : undefined))
    .orderBy(after ? asc(messages.id) : desc(messages.id)).limit(PAGE + 1)
  const more = rows.length > PAGE, list = rows.slice(0, PAGE)
  if (!after) list.reverse()
  const ids = [...new Set(list.flatMap(r => (r.m.replyId ? [r.m.replyId] : [])))]
  const quoted = new Map((ids.length ? await db.select({ id: messages.id, text: messages.text, files: messages.files, gone: messages.deletedAt, author: users.name }).from(messages).innerJoin(users, eq(users.id, messages.authorId)).where(and(inArray(messages.id, ids), eq(messages.chatId, room.chat.id))) : []).map(q => [q.id, q]))
  const staff = new Set(await staffOf(db, room.chat.schoolId))
  return { more, list: list.map(({ m, author }) => { const q = m.replyId ? quoted.get(m.replyId) : undefined
    return { id: m.id, authorId: m.authorId, author, staff: room.chat.studentId ? m.authorId !== room.chat.studentId : staff.has(m.authorId), text: m.text, files: m.files, at: m.createdAt.toISOString(), reply: q ? { id: q.id, author: q.author, text: q.gone ? 'Oʻchirilgan xabar' : brief(q.text, q.files) } : null } }) }
}
/** Yaqinda o'chirilganlar: ochiq turgan ekranlardan ham yo'qoladi. */
export const recentlyGone = async (db: Tx, chatId: number) =>
  (await db.select({ id: messages.id }).from(messages).where(and(eq(messages.chatId, chatId), sql`${messages.deletedAt} > now() - interval '3 minutes'`))).map(m => m.id)

/** Qarshi tomon qaysi xabargacha o'qigan. Umumiy suhbatda ko'rsatilmaydi. */
export async function seenTo(db: Tx, room: Pick<Room, 'chat' | 'staff'>) {
  const { chat, staff } = room
  if (!chat.studentId) return 0
  const [r] = await db.select({ n: sql<number>`coalesce(max(${chatReads.lastId}), 0)::int` }).from(chatReads).innerJoin(users, eq(users.id, chatReads.userId))
    .where(and(eq(chatReads.chatId, chat.id), staff ? eq(chatReads.userId, chat.studentId) : ne(chatReads.userId, chat.studentId)))
  return r.n
}

export async function markRead(db: Tx, user: User, room: Pick<Room, 'chat' | 'staff'>, lastId: number) {
  await db.insert(chatReads).values({ chatId: room.chat.id, userId: user.id, lastId })
    .onConflictDoUpdate({ target: [chatReads.chatId, chatReads.userId], set: { lastId: sql`greatest(${chatReads.lastId}, excluded.last_id)` } })
  await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, user.id), eq(notifications.href, chatHref(room.staff ? 'ustoz' : 'kabinet', room.chat.id)), isNull(notifications.readAt)))
}

/** Suhbat haqidagi oldingi xabarnoma o'qilmagan bo'lsa, yangisi yuborilmaydi: har gapga bittadan jiringlamasin. */
async function ring(db: Tx, ids: number[], title: string, body: string, href: string) {
  if (!ids.length) return
  const busy = new Set((await db.select({ id: notifications.userId }).from(notifications).where(and(inArray(notifications.userId, ids), eq(notifications.href, href), isNull(notifications.readAt)))).map(n => n.id))
  const to = ids.filter(id => !busy.has(id))
  if (to.length) await db.insert(notifications).values(to.map(userId => ({ userId, title, body: body.slice(0, 200), href })))
}

export async function sendMessage(db: Db, user: User, chatId: number, input: { text?: unknown; files?: unknown; replyId?: unknown }) {
  const room = await roomOf(db, user, chatId)
  if (!room) throw new UserError('Suhbat topilmadi.')
  if (!room.mayWrite) throw new UserError(room.chat.studentId ? 'Maktab yozishmalarni yopib qoʻygan.' : 'Bu suhbatda faqat ustozlar yozadi.')
  const text = String(input.text ?? '').trim().slice(0, 4000)
  const ids = (Array.isArray(input.files) ? input.files : []).filter((x): x is string => typeof x === 'string' && /^[0-9a-f-]{36}$/.test(x)).slice(0, MAX_CHAT_FILES)
  if (!text && !ids.length) throw new UserError('Xabar yozing yoki fayl qoʻshing.')
  await limit(db, `chat:${user.id}`, 40, 1)
  return db.transaction(async tx => {
    const own = ids.length ? await tx.select({ id: files.id, name: files.name, mime: files.mime, size: files.size }).from(files).where(and(inArray(files.id, ids), eq(files.ownerId, user.id), eq(files.access, 'chat'), eq(files.chatId, chatId))) : []
    if (own.length !== new Set(ids).size) throw new UserError('Faylni qayta yuklang.')
    const wanted = Number(input.replyId) || 0
    const [quoted] = wanted ? await tx.select({ id: messages.id, authorId: messages.authorId }).from(messages).where(and(eq(messages.id, wanted), eq(messages.chatId, chatId), isNull(messages.deletedAt))) : []
    const [m] = await tx.insert(messages).values({ chatId, authorId: user.id, text, files: ids.map(id => own.find(f => f.id === id)!), replyId: quoted?.id }).returning()
    await tx.update(chats).set({ lastAt: m.createdAt }).where(eq(chats.id, chatId))
    await markRead(tx, user, room, m.id)
    const body = brief(text, m.files), staff = await staffOf(tx, room.chat.schoolId)
    if (room.chat.studentId) {
      if (room.staff) await ring(tx, [room.chat.studentId], `${room.school.name}: yangi xabar`, body, chatHref('kabinet', chatId))
      else await ring(tx, staff, `${user.name} yozdi`, body, chatHref('ustoz', chatId))
    } else {
      const name = room.group ?? room.course!
      if (room.staff) await ring(tx, (await tx.select({ id: enrollments.studentId }).from(enrollments).where(inRoom(room.chat))).map(e => e.id).filter(id => id !== user.id), name, `${user.name}: ${body}`, chatHref('kabinet', chatId))
      else if (quoted && quoted.authorId !== user.id) await ring(tx, [quoted.authorId], `${name}: sizga javob`, `${user.name}: ${body}`, chatHref(staff.includes(quoted.authorId) ? 'ustoz' : 'kabinet', chatId))
    }
    return m.id
  })
}

/** O'z xabarini har kim, umumiy suhbatda ustoz hammanikini o'chiradi. */
export async function dropMessage(db: Db, user: User, id: number) {
  const [m] = await db.select().from(messages).where(and(eq(messages.id, id), isNull(messages.deletedAt)))
  const room = m && await roomOf(db, user, m.chatId)
  if (!room || (m.authorId !== user.id && !(room.staff && !room.chat.studentId))) throw new UserError('Bu xabarni oʻchira olmaysiz.')
  await db.update(messages).set({ deletedAt: new Date() }).where(eq(messages.id, id))
}

/** Xabar matnidan qidirish, faqat shu odam ko'radigan suhbatlarda. */
export async function findMessages(db: Tx, user: User, schoolId: number | null, q: string) {
  const rooms = await chatList(db, user, schoolId)
  if (!rooms.length || q.trim().length < 2) return []
  const rows = await db.select({ id: messages.id, chatId: messages.chatId, text: messages.text, author: users.name, at: messages.createdAt }).from(messages).innerJoin(users, eq(users.id, messages.authorId))
    .where(and(inArray(messages.chatId, rooms.map(r => r.id)), isNull(messages.deletedAt), ilike(messages.text, `%${q.trim().replace(/[\\%_]/g, '\\$&')}%`))).orderBy(desc(messages.id)).limit(20)
  return rows.map(r => ({ id: r.id, chatId: r.chatId, chat: rooms.find(x => x.id === r.chatId)!.title, author: r.author, text: r.text.slice(0, 160), at: r.at.toISOString() }))
}
