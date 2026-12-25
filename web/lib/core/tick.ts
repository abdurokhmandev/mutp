import type { Db } from '../db.ts'
import { remindParts } from './commerce.ts'
import { remindLives } from './lives.ts'

let last = 0
/** Vaqti kelgan eslatmalar. Alohida navbat serveri yo'q: sayt ishlatilganda o'zi yuradi, kuniga bir marta cron ham chaqiradi. */
export async function tick(db: Db, force = false) {
  if (!force && Date.now() - last < 60_000) return
  last = Date.now()
  await remindLives(db)
  await remindParts(db)
}
