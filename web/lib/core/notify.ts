import { and, eq, gt, inArray, isNotNull, isNull } from 'drizzle-orm'
import type { Db } from '../db.ts'
import { staffFor, type Perm } from '../roles.ts'
import { members, notifications, schools, users } from '../schema.ts'

export type Tx = Pick<Db, 'select' | 'selectDistinct' | 'selectDistinctOn' | 'insert' | 'update' | 'delete' | 'execute'>

export const notify = (db: Tx, userId: number, title: string, body: string, href: string) =>
  db.insert(notifications).values({ userId, title, body: body.slice(0, 300), href })

/** Maktab egasi va shu ishga ruxsati bor jamoa a'zolariga. */
export async function notifyStaff(db: Tx, schoolId: number, perm: Perm, title: string, body: string, href: string) {
  const [school] = await db.select({ id: schools.ownerId }).from(schools).where(eq(schools.id, schoolId))
  const roles = staffFor(perm)
  const team = roles.length ? await db.select({ id: members.userId }).from(members).where(and(eq(members.schoolId, schoolId), inArray(members.role, roles))) : []
  await db.insert(notifications).values([school, ...team].map(u => ({ userId: u.id, title, body: body.slice(0, 300), href })))
}

/** Yangi bildirishnomalarni Telegramga chiqaradi. Bot sozlanmagan bo'lsa hech narsa qilmaydi. */
export async function deliver(db: Db, send: (chatId: string, text: string, href: string) => Promise<void>) {
  const fresh = await db.select({ id: notifications.id }).from(notifications).innerJoin(users, eq(users.id, notifications.userId))
    .where(and(isNull(notifications.sentAt), isNotNull(users.telegramChatId), gt(notifications.createdAt, new Date(Date.now() - 3600_000)))).limit(500)
  if (!fresh.length) return
  // Avval band qilinadi: ikki so'rov bir xabarni ikki marta yubormaydi
  const mine = await db.update(notifications).set({ sentAt: new Date() })
    .where(and(inArray(notifications.id, fresh.map(f => f.id)), isNull(notifications.sentAt))).returning()
  if (!mine.length) return
  const chats = new Map((await db.select({ id: users.id, chat: users.telegramChatId }).from(users).where(inArray(users.id, mine.map(n => n.userId)))).map(u => [u.id, u.chat]))
  for (let i = 0; i < mine.length; i += 25) {
    if (i) await new Promise(r => setTimeout(r, 1100)) // Telegram chegarasi: sekundiga 30 ta
    await Promise.allSettled(mine.slice(i, i + 25).map(n => send(chats.get(n.userId)!, `${n.title}\n${n.body}`, n.href)))
  }
}
