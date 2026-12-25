import { currentUser, flush, myDesk } from '@/lib/auth'
import { after } from 'next/server'
import { chatList, chatMessages, findMessages, markRead, recentlyGone, roomOf, seenTo } from '@/lib/core/chat'
import { getDb } from '@/lib/db'

/** Ochiq suhbat ekrani shu yerdan yangilarini so'rab turadi. Alohida soket serveri yo'q. */
export async function GET(req: Request) {
  const user = await currentUser(), q = new URL(req.url).searchParams, num = (k: string) => Number(q.get(k)) || 0
  if (!user) return new Response(null, { status: 401 })
  const desk = q.get('tomon') === 'ustoz' ? await myDesk() : null
  if (q.get('tomon') === 'ustoz' && !desk) return new Response(null, { status: 404 })
  const db = await getDb(), rows = () => chatList(db, user, desk?.school.id ?? null)
  if (q.has('q')) return Response.json({ found: await findMessages(db, user, desk?.school.id ?? null, q.get('q')!.slice(0, 80)) })
  if (!q.has('id')) return Response.json({ rows: await rows() })
  const room = await roomOf(db, user, num('id'))
  if (!room || room.staff !== !!desk) return new Response(null, { status: 404 })
  if (q.has('gacha')) return Response.json(await chatMessages(db, room, { before: num('gacha') }))
  const { list } = await chatMessages(db, room, { after: num('dan') })
  const last = list.at(-1)?.id ?? num('dan')
  if (list.length || q.has('royxat')) await markRead(db, user, room, last)
  after(flush)
  return Response.json({ list, gone: await recentlyGone(db, room.chat.id), seen: await seenTo(db, room), rows: q.has('royxat') ? await rows() : undefined })
}
