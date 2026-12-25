import { botEnabled, currentUser } from '@/lib/auth'
import { limit, startCheck } from '@/lib/core/account'
import { getDb } from '@/lib/db'
import { UserError } from '@/lib/errors'

const go = (to: string) => new Response(null, { status: 303, headers: { Location: to, 'Cache-Control': 'no-store' } })

/** Botni yangi oynada ochadi: sayt ochiq qoladi va odam tasdiqlagach o'zi davom etadi. */
export async function GET() {
  const user = await currentUser()
  if (!user) return go('/kirish')
  if (!botEnabled()) return go('/hisob')
  const db = await getDb()
  try { await limit(db, `verify:${user.id}`, 10, 60) } catch (e) {
    if (e instanceof UserError) return new Response(e.message, { status: 429, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
    throw e
  }
  return go(`https://t.me/${process.env.TELEGRAM_BOT_NAME}?start=${await startCheck(db, user.id, 'verify')}`)
}
