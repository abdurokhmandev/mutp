import { mkdirSync } from 'node:fs'
import { drizzle as pgDrizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import * as schema from './schema.ts'

export type Db = NodePgDatabase<typeof schema>

/** DATABASE_URL bo'lsa PostgreSQL, bo'lmasa lokal ish uchun papkadagi PGlite. */
async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL
  if (url) return pgDrizzle(url, { schema })
  if (process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL sozlanmagan')
  const { drizzle } = await import('drizzle-orm/pglite')
  const dir = process.env.PGLITE_DIR ?? '.data/pg'
  mkdirSync(dir, { recursive: true })
  return drizzle(dir, { schema }) as unknown as Db
}

const store = globalThis as unknown as { ustozxonaDb?: Promise<Db> }
export const getDb = () => (store.ustozxonaDb ??= connect())
