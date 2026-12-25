import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import type { Db } from '../lib/db.ts'
import { register } from '../lib/core/account.ts'
import { saveTariffs } from '../lib/core/commerce.ts'
import * as schema from '../lib/schema.ts'

// Bitta faylda bitta baza: keyingi testDb() oldingisini bo'shatadi, shuning uchun ikkitasi bir vaqtda ishlatilmaydi
let ready: Promise<PGlite> | undefined
async function build() {
  const pg = new PGlite()
  await migrate(drizzle(pg, { schema }), { migrationsFolder: 'drizzle' })
  return pg
}
export async function testDb() {
  const pg = await (ready ??= build())
  const { rows } = await pg.query<{ t: string }>("select quote_ident(tablename) t from pg_tables where schemaname = 'public'")
  await pg.exec(`truncate ${rows.map(r => r.t).join(', ')} restart identity cascade`)
  return drizzle(pg, { schema }) as unknown as Db
}

let n = 0
export const person = (db: Db, name: string, school?: string) =>
  register(db, { name, school, phone: `90${String(++n).padStart(7, '0')}`, password: 'test-parol-1' })

export async function sellingCourse(db: Db, teacherId: number, price = 200_000, over: Partial<typeof schema.courses.$inferInsert> = {}) {
  const [school] = await db.update(schema.schools).set({ approved: true, cardNumber: '8600000000000000' })
    .where((await import('drizzle-orm')).eq(schema.schools.ownerId, teacherId)).returning()
  const [course] = await db.insert(schema.courses)
    .values({ schoolId: school.id, slug: `kurs-${++n}`, title: 'Kurs', status: 'published', ...over }).returning()
  await saveTariffs(db, course.id, [{ name: 'Asosiy', price, oldPrice: null, description: '' }])
  const [tariff] = await db.query.tariffs.findMany({ where: (t, { eq }) => eq(t.courseId, course.id) })
  const [mod] = await db.insert(schema.modules).values({ courseId: course.id, title: '1-modul', position: 0 }).returning()
  return { school, course, tariff, mod }
}

export const receipt = async (db: Db, ownerId: number) =>
  (await db.insert(schema.files).values({ ownerId, access: 'receipt', name: 'chek.png', mime: 'image/png', size: 1 }).returning())[0].id
