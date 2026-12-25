import 'server-only'
import { asc, eq } from 'drizzle-orm'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { cache } from 'react'
import { closeSession, openSession, sessionUser } from './core/account.ts'
import { getDb } from './db.ts'
import { UserError } from './errors.ts'
import { deliver } from './core/notify.ts'
import { claimInvites } from './core/people.ts'
import { tick } from './core/tick.ts'
import { can, type Perm, type Role } from './roles.ts'
import { members, schools, type School } from './schema.ts'
import { sendTelegram } from './telegram.ts'

const COOKIE = 'sid'
export const botEnabled = () => !!process.env.TELEGRAM_BOT_TOKEN && !!process.env.TELEGRAM_BOT_NAME

export const currentUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value
  return token ? sessionUser(await getDb(), token) : null
})

export async function signIn(userId: number) {
  const { token, expiresAt } = await openSession(await getDb(), userId)
  ;(await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', expires: expiresAt,
  })
}
export async function signOut() {
  const jar = await cookies()
  const token = jar.get(COOKIE)?.value
  if (token) await closeSession(await getDb(), token)
  jar.delete(COOKIE)
}

/** Faqat sayt ichidagi yo'lga qaytaramiz. */
export const safePath = (p: unknown, fallback: string) =>
  typeof p === 'string' && /^\/(?![/\\])[^\s\\]*$/.test(p) ? p : fallback

export async function requireUser(back = '/') {
  const user = await currentUser()
  if (!user) redirect(`/kirish?keyin=${encodeURIComponent(back)}`)
  if (botEnabled() && !user.phoneVerified) redirect(`/tasdiq?keyin=${encodeURIComponent(back)}`)
  return user
}

/** O'z maktabi birinchi, keyin jamoasida bo'lgan maktablar. */
export const myDesks = cache(async (): Promise<{ school: School; role: Role }[]> => {
  const user = await currentUser()
  if (!user) return []
  const db = await getDb()
  const [own, team] = await Promise.all([
    db.select().from(schools).where(eq(schools.ownerId, user.id)),
    db.select({ school: schools, role: members.role }).from(members).innerJoin(schools, eq(schools.id, members.schoolId)).where(eq(members.userId, user.id)).orderBy(asc(schools.id))])
  return [...own.map(school => ({ school, role: 'owner' as const })), ...team]
})
export const DESK = 'maktab'
export const myDesk = cache(async () => {
  const desks = await myDesks()
  const chosen = Number((await cookies()).get(DESK)?.value)
  return desks.find(d => d.school.id === chosen) ?? desks[0] ?? null
})

export async function requireDesk(perm?: Perm) {
  const user = await requireUser('/ustoz')
  const desk = await myDesk()
  if (!desk) redirect('/maktab-ochish')
  if (perm && !can(desk.role, perm)) redirect('/ustoz')
  return { user, ...desk, can: (p: Perm) => can(desk.role, p) }
}

export async function clientIp() {
  return (await headers()).get('x-forwarded-for')?.split(',')[0].trim() || 'local'
}

/** Ustoz telefon raqami bilan qo'shgan kurslarni ochadi. Bot yoqilgan bo'lsa, raqam tasdiqlangan bo'lishi shart. */
export async function claimMine() {
  const user = await currentUser()
  if (user && (user.phoneVerified || !botEnabled())) await claimInvites(await getDb(), user)
}

export type FormState = { error?: string; ok?: string } | null

/** Yangi bildirishnomalarni javob qaytgandan keyin Telegramga yuboradi. */
/** Javob ketgandan keyin: vaqti kelgan eslatmalar va Telegram xabarlari. */
export const flush = async () => { const db = await getDb(); await tick(db); if (botEnabled()) await deliver(db, sendTelegram) }

/** Server action: UserError matnini formaga qaytaradi, qolgan xatolar loglarga tushadi. */
export async function guard(fn: () => Promise<FormState | void>): Promise<FormState> {
  try {
    const state = (await fn()) ?? { ok: 'Saqlandi' }
    after(flush)
    return state
  } catch (e) {
    if (e instanceof UserError) return { error: e.message }
    throw e
  }
}
