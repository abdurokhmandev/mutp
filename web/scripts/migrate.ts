import { getDb } from '../lib/db.ts'

const db = await getDb()
const { migrate } = process.env.DATABASE_URL
  ? await import('drizzle-orm/node-postgres/migrator')
  : await import('drizzle-orm/pglite/migrator')
await migrate(db as never, { migrationsFolder: 'drizzle' })
console.log('Baza yangilandi')
process.exit(0)
