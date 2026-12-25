import 'server-only'
import { and, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { requireDesk } from './auth'
import { getDb } from './db'
import { courses } from './schema'

export const origin = async () => { const h = await headers(); return `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}` }

/** Shu maktabning kursi; begona yoki yo'q kursga 404. */
export const deskCourse = cache(async (raw: string) => {
  const desk = await requireDesk('content')
  const [course] = await (await getDb()).select().from(courses).where(and(eq(courses.id, /^\d{1,9}$/.test(raw) ? Number(raw) : 0), eq(courses.schoolId, desk.school.id)))
  if (!course) notFound()
  return { ...desk, course }
})

export type Search = Record<string, string | string[] | undefined>
export const param = (sp: Search, k: string) => (typeof sp[k] === 'string' ? sp[k].trim().slice(0, 80) : '')
export const idParam = (sp: Search, k: string) => (/^\d{1,9}$/.test(param(sp, k)) ? Number(param(sp, k)) : undefined)
export const query = (sp: Search, patch: Record<string, string>) => {
  const q = new URLSearchParams()
  for (const k of Object.keys({ ...sp, ...patch })) { const v = patch[k] ?? param(sp, k); if (v) q.set(k, v) }
  return q.size ? `?${q}` : ''
}
/** 30 kun standart; boshqa qiymat kelsa ham shu. */
export const RANGES = [[7, '7 kun'], [30, '30 kun'], [90, '90 kun'], [365, 'Yil']] as const
export const rangeOf = (sp: Search) => RANGES.find(([n]) => String(n) === param(sp, 'kun'))?.[0] ?? 30
export const orderFilter = (sp: Search) => {
  const status = param(sp, 'holat')
  return { q: param(sp, 'q'), courseId: idParam(sp, 'kurs'), status: status === 'pending' || status === 'approved' || status === 'rejected' ? status : undefined } as const
}
