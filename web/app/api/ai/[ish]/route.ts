import { and, eq } from 'drizzle-orm'
import { currentUser, myDesk } from '@/lib/auth'
import { limit } from '@/lib/core/account'
import { aiReady, claude, lessonAsk, planAsk, seenNames, writeLesson, writePlan, type CourseFacts } from '@/lib/core/ai'
import { outline } from '@/lib/core/learning'
import { getDb } from '@/lib/db'
import { UserError } from '@/lib/errors'
import { can } from '@/lib/roles'
import { courses, lessons, modules } from '@/lib/schema'

export const maxDuration = 300
const DAILY = 80 // bitta maktabga bir kunda

/** Javob qatorma-qator keladi: {names} yozilayotgani, {done} tayyori, {error} sababi. */
export async function POST(req: Request, { params }: RouteContext<'/api/ai/[ish]'>) {
  const { ish } = await params
  const [user, desk] = [await currentUser(), await myDesk()]
  if (!user || !desk || !can(desk.role, 'content')) return Response.json({ error: 'Bu ishga ruxsatingiz yoʻq. Qayta kiring.' }, { status: 403 })
  let work: (o: { seen: (t: string) => void; signal: AbortSignal }) => Promise<unknown>
  try {
    if (!aiReady()) throw new UserError('AI hali ulanmagan. Sayt boshqaruvchisi server sozlamasiga ANTHROPIC_API_KEY kalitini qoʻyishi kerak.')
    const body = await req.json().catch(() => null) as Record<string, unknown> | null
    const id = Number(body?.id)
    if (!body || !Number.isInteger(id) || id < 1) return Response.json({ error: 'Soʻrov notoʻgʻri.' }, { status: 400 })
    const db = await getDb()
    const about = async (c: typeof courses.$inferSelect): Promise<CourseFacts> => ({ title: c.title, summary: c.summary, level: c.level, category: c.category, plan: (await outline(db, c.id)).map(m => ({ title: m.title, lessons: m.lessons.map(l => l.title) })) })
    if (ish === 'dastur') {
      const ask = planAsk(body)
      const [course] = await db.select().from(courses).where(and(eq(courses.id, id), eq(courses.schoolId, desk.school.id)))
      if (!course) throw new UserError('Kurs topilmadi.')
      const f = await about(course)
      work = o => writePlan(claude, f, ask, o)
    } else if (ish === 'dars') {
      const ask = lessonAsk(body)
      const [row] = await db.select({ lesson: lessons, module: modules.title, course: courses }).from(lessons).innerJoin(modules, eq(modules.id, lessons.moduleId))
        .innerJoin(courses, eq(courses.id, modules.courseId)).where(and(eq(lessons.id, id), eq(courses.schoolId, desk.school.id)))
      if (!row) throw new UserError('Dars topilmadi.')
      const f = { ...await about(row.course), module: row.module, lesson: String(body.title ?? '').trim().slice(0, 200) || row.lesson.title, now: row.lesson.blocks }
      work = o => writeLesson(claude, f, ask, o)
    } else return Response.json({ error: 'Topilmadi' }, { status: 404 })
    await limit(db, `ai:${desk.school.id}`, DAILY, 24 * 60).catch(e => { throw e instanceof UserError ? new UserError('Bugungi AI yozuvlari tugadi. Ertaga davom etasiz.') : e })
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: 400 })
    throw e
  }
  const stop = new AbortController()
  req.signal.addEventListener('abort', () => stop.abort())
  const enc = new TextEncoder()
  return new Response(new ReadableStream({
    async start(c) {
      const send = (row: unknown) => { try { c.enqueue(enc.encode(`${JSON.stringify(row)}\n`)) } catch { /* sahifa yopilgan */ } }
      // Uzoq o'ylayotganda aloqa uzilib qolmasin
      const beat = setInterval(() => send({ wait: true }), 10_000)
      let last = 0
      try {
        const done = await work({ signal: stop.signal, seen: t => { const names = seenNames(t); if (names.length > last) { last = names.length; send({ names: names.slice(-40) }) } } })
        send({ done })
      } catch (e) {
        if (!stop.signal.aborted) { if (!(e instanceof UserError)) console.error('AI:', e); send({ error: e instanceof UserError ? e.message : 'AI yozib bera olmadi. Qayta urining.' }) }
      }
      clearInterval(beat)
      try { c.close() } catch { /* yopilgan */ }
    },
    cancel() { stop.abort() },
  }), { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } })
}
