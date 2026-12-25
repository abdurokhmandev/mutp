import { createHash, timingSafeEqual } from 'node:crypto'
import { telegramUpdate } from '@/lib/core/account'
import { getDb } from '@/lib/db'

const sha = (s: string) => createHash('sha256').update(s).digest()

export async function POST(req: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET
  if (!secret || !timingSafeEqual(sha(req.headers.get('x-telegram-bot-api-secret-token') ?? ''), sha(secret)))
    return new Response(null, { status: 401 })
  const reply = await telegramUpdate(await getDb(), await req.json())
  if (!reply) return new Response()
  // Telegram javobni shu so'rovning o'zida qabul qiladi
  return Response.json({
    method: 'sendMessage', chat_id: reply.chatId, text: reply.text,
    reply_markup: reply.ask
      ? { keyboard: [[{ text: 'Raqamni tasdiqlash', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true }
      : { remove_keyboard: true },
  })
}
