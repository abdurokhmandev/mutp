import { flush } from '@/lib/auth'
import { tick } from '@/lib/core/tick'
import { getDb } from '@/lib/db'

/** Hosting jadvali chaqiradi. Tashqi cron xizmati bilan tez-tez chaqirilsa, eslatmalar sayt bo'sh turganda ham o'z vaqtida ketadi. */
export async function GET(req: Request) {
  const key = process.env.CRON_SECRET
  if (!key || req.headers.get('authorization') !== `Bearer ${key}`) return new Response(null, { status: 404 })
  await tick(await getDb(), true)
  await flush()
  return Response.json({ ok: true })
}
