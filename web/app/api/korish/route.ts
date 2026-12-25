import { currentUser } from '@/lib/auth'
import { saveWatch } from '@/lib/core/works'
import { getDb } from '@/lib/db'
import { UserError } from '@/lib/errors'

/** Video joyi. Alohida manzil: sahifa yopilayotganda ham keepalive bilan yetib boradi. */
export async function POST(req: Request) {
  // Boshqa saytdan yuborib bo'lmaydi: json turi brauzerda ruxsat so'rovini talab qiladi
  if (!req.headers.get('content-type')?.startsWith('application/json')) return new Response(null, { status: 415 })
  const user = await currentUser()
  if (!user) return new Response(null, { status: 401 })
  const b = await req.json().catch(() => null) as { lesson?: number; url?: string; at?: number; total?: number } | null
  if (!b || typeof b.url !== 'string' || !Number.isInteger(b.lesson)) return new Response(null, { status: 400 })
  try { await saveWatch(await getDb(), user, b.lesson!, b.url, Number(b.at), Number(b.total)) } catch (e) { if (!(e instanceof UserError)) throw e }
  return new Response(null, { status: 204 })
}
