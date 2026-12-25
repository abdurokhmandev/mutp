import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { and, eq, gt, isNotNull, isNull, lt, sql } from 'drizzle-orm'
import type { Db } from '../db.ts'
import { UserError } from '../errors.ts'
import { isHandle, parsePhone, slugify } from '../format.ts'
import { notifications, phoneChecks, schools, sessions, throttle, users } from '../schema.ts'

const scrypt = promisify<string, Buffer, number, { N: number }, Buffer>(scryptCb)
const COST = { N: 16384 }
export const SESSION_DAYS = 30

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return `${salt.toString('base64')}.${(await scrypt(password, salt, 32, COST)).toString('base64')}`
}
export async function checkPassword(password: string, stored: string) {
  const [salt, hash] = stored.split('.').map(p => Buffer.from(p, 'base64'))
  return timingSafeEqual(await scrypt(password, salt, 32, COST), hash)
}
const DUMMY = hashPassword(randomBytes(8).toString('hex'))

/** Oynada `max` martadan ko'p bo'lsa xato. Hisob bazada: server bir nechta bo'lsa ham ishlaydi. */
export async function limit(db: Db, key: string, max: number, minutes: number) {
  const resetAt = new Date(Date.now() + minutes * 60_000)
  const [row] = await db.insert(throttle).values({ key, hits: 1, resetAt }).onConflictDoUpdate({
    target: throttle.key,
    set: {
      hits: sql`case when ${throttle.resetAt} < now() then 1 else ${throttle.hits} + 1 end`,
      resetAt: sql`case when ${throttle.resetAt} < now() then excluded.reset_at else ${throttle.resetAt} end`,
    },
  }).returning()
  if (row.hits > max) throw new UserError('Urinishlar koʻp boʻldi. Birozdan keyin qayta urining.')
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex')

export async function openSession(db: Db, userId: number) {
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000)
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()))
  await db.insert(sessions).values({ tokenHash: sha(token), userId, expiresAt })
  return { token, expiresAt }
}
export async function sessionUser(db: Db, token: string) {
  const [row] = await db.select({ user: users }).from(sessions).innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, sha(token)), gt(sessions.expiresAt, new Date())))
  return row?.user ?? null
}
export const closeSession = (db: Db, token: string) => db.delete(sessions).where(eq(sessions.tokenHash, sha(token)))

export function requirePassword(password: string) {
  if (password.length < 8 || password.length > 200) throw new UserError('Parol kamida 8 ta belgidan iborat boʻlsin.')
  return password
}

export async function register(db: Db, input: { name: string; phone: string; password: string; school?: string }) {
  const name = input.name.trim().replace(/\s+/g, ' ').slice(0, 80)
  const phone = parsePhone(input.phone)
  if (name.length < 2) throw new UserError('Ismingizni yozing.')
  if (!phone) throw new UserError('Telefon raqamini toʻliq yozing: 90 123 45 67.')
  requirePassword(input.password)
  const school = input.school?.trim().slice(0, 60)
  if (input.school !== undefined && (school?.length ?? 0) < 2) throw new UserError('Maktabingizga nom bering.')
  const passwordHash = await hashPassword(input.password)
  return db.transaction(async tx => {
    const [user] = await tx.insert(users).values({ name, phone, passwordHash, role: school ? 'teacher' : 'student' })
      .onConflictDoNothing().returning()
    if (!user) throw new UserError('Bu raqam roʻyxatdan oʻtgan. Hisobingizga kiring.')
    if (school) await tx.insert(schools).values({ ownerId: user.id, name: school, handle: await freeHandle(tx as unknown as Db, school) })
    return user
  })
}

export async function freeHandle(db: Db, name: string) {
  const base = slugify(name).slice(0, 24).replace(/-+$/, '')
  const root = isHandle(base) ? base : 'maktab'
  for (let n = 1; ; n++) {
    const handle = n === 1 && root !== 'maktab' ? root : `${root}-${n}`
    if (!(await db.select().from(schools).where(eq(schools.handle, handle))).length) return handle
  }
}

export async function login(db: Db, rawPhone: string, password: string, ip: string) {
  const phone = parsePhone(rawPhone)
  if (!phone) throw new UserError('Telefon raqamini toʻliq yozing: 90 123 45 67.')
  await limit(db, `login:${ip}`, 30, 15)
  await limit(db, `login:${phone}`, 8, 15)
  const [user] = await db.select().from(users).where(eq(users.phone, phone))
  const ok = await checkPassword(password.slice(0, 200), user?.passwordHash ?? (await DUMMY))
  if (!user || !ok) throw new UserError('Telefon raqami yoki parol notoʻgʻri.')
  await db.delete(throttle).where(eq(throttle.key, `login:${phone}`))
  return user
}

/* Telegram orqali telefonni tasdiqlash */

export async function startCheck(db: Db, userId: number, purpose: 'verify' | 'reset') {
  const token = randomBytes(24).toString('base64url')
  await db.delete(phoneChecks).where(lt(phoneChecks.expiresAt, new Date()))
  await db.insert(phoneChecks).values({ token, userId, purpose, expiresAt: new Date(Date.now() + 15 * 60_000) })
  return token
}
export async function findCheck(db: Db, token: string, purpose: 'verify' | 'reset') {
  const [c] = await db.select().from(phoneChecks)
    .where(and(eq(phoneChecks.token, token), eq(phoneChecks.purpose, purpose), gt(phoneChecks.expiresAt, new Date())))
  return c ?? null
}

type Update = { message?: { chat: { id: number; type: string }; from?: { id: number }; text?: string; contact?: { phone_number: string; user_id?: number } } }

/** Bot xabariga javob matnini qaytaradi; `ask` bo'lsa raqam ulashish tugmasi ko'rsatiladi. */
export async function telegramUpdate(db: Db, { message: m }: Update): Promise<{ chatId: number; text: string; ask?: boolean } | null> {
  if (!m || m.chat.type !== 'private') return null
  const chatId = m.chat.id
  const start = m.text?.match(/^\/start(?: (\S+))?/)
  if (start) {
    const linked = start[1] ? await db.update(phoneChecks).set({ chatId: String(chatId) })
      .where(and(eq(phoneChecks.token, start[1]), gt(phoneChecks.expiresAt, new Date()))).returning() : []
    return linked.length
      ? {
        chatId, ask: true, text: linked[0].purpose === 'reset'
          ? 'Ustozxona hisobingiz parolini tiklash soʻralmoqda. Buni oʻzingiz soʻragan boʻlsangizgina pastdagi tugmani bosing.'
          : 'Raqamingizni tasdiqlash uchun pastdagi tugmani bosing.',
      }
      : { chatId, text: 'Havola eskirgan. Saytga qaytib, qaytadan boshlang.' }
  }
  if (!m.contact) return { chatId, text: 'Raqamni tasdiqlash saytdagi havoladan boshlanadi.' }
  // Birovning kontaktini yuborib tasdiqlab bo'lmaydi
  if (!m.from || m.contact.user_id !== m.from.id) return { chatId, text: 'Oʻzingizning raqamingizni tugma orqali yuboring.' }
  const phone = parsePhone(m.contact.phone_number)
  const [row] = await db.select({ check: phoneChecks, user: users }).from(phoneChecks)
    .innerJoin(users, eq(users.id, phoneChecks.userId))
    .where(and(eq(phoneChecks.chatId, String(chatId)), gt(phoneChecks.expiresAt, new Date()))).orderBy(sql`${phoneChecks.expiresAt} desc`).limit(1)
  if (!row) return { chatId, text: 'Havola eskirgan. Saytga qaytib, qaytadan boshlang.' }
  if (row.user.phone !== phone) return { chatId, text: 'Bu raqam saytda yozilgan raqamga mos kelmadi.' }
  await db.update(phoneChecks).set({ confirmedAt: new Date() }).where(eq(phoneChecks.token, row.check.token))
  await db.update(users).set({ phoneVerified: true, telegramChatId: String(chatId) }).where(eq(users.id, row.user.id))
  // Ulanishdan oldingilar saytda turibdi, ularni birdaniga Telegramga to'kmaymiz
  await db.update(notifications).set({ sentAt: new Date() }).where(and(eq(notifications.userId, row.user.id), isNull(notifications.sentAt)))
  return { chatId, text: 'Raqamingiz tasdiqlandi. Saytga qaytishingiz mumkin.' }
}

export async function resetPassword(db: Db, token: string, password: string) {
  const passwordHash = await hashPassword(requirePassword(password))
  return db.transaction(async tx => {
    const [check] = await tx.delete(phoneChecks).where(and(
      eq(phoneChecks.token, token), eq(phoneChecks.purpose, 'reset'), isNotNull(phoneChecks.confirmedAt), gt(phoneChecks.expiresAt, new Date()),
    )).returning()
    if (!check) throw new UserError('Havola eskirgan. Qaytadan boshlang.')
    await tx.update(users).set({ passwordHash }).where(eq(users.id, check.userId))
    await tx.delete(sessions).where(eq(sessions.userId, check.userId))
    return check.userId
  })
}
