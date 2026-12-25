import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { joinLive, LIVE_HREF } from '@/lib/core/lives'
import { getDb } from '@/lib/db'
import { UserError } from '@/lib/errors'

/** Darsga kirish: vaqtini tekshiradi, davomatga yozadi va dars havolasiga o'tkazadi. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id) || 0, user = await requireUser(`/jonli/${id}`)
  let to: string
  try { to = await joinLive(await getDb(), user, id) } catch (e) { if (!(e instanceof UserError)) throw e; to = `${LIVE_HREF}?xato=${encodeURIComponent(e.message)}` }
  redirect(to)
}
