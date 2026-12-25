'use server'
import { revalidatePath } from 'next/cache'
import { guard, requireUser, type FormState } from '@/lib/auth'
import { findLessons, myNotes, saveNote, setGoal } from '@/lib/core/cabinet'
import { getDb } from '@/lib/db'
import { UserError } from '@/lib/errors'
import type { Hit } from '@/components/desk'

export async function saveGoal(_: FormState, d: FormData) {
  return guard(async () => {
    await setGoal(await getDb(), (await requireUser('/kabinet')).id, Number(d.get('days')))
    revalidatePath('/kabinet', 'layout')
    return { ok: 'Maqsad saqlandi' }
  })
}
export async function writeNote(lessonId: number, text: string): Promise<{ error?: string }> {
  try {
    await saveNote(await getDb(), await requireUser(), Number(lessonId), text)
    return {}
  } catch (e) {
    if (e instanceof UserError) return { error: e.message }
    throw e
  }
}
export async function searchMine(raw: string): Promise<Hit[]> {
  const user = await requireUser(), q = String(raw).trim().slice(0, 80)
  if (q.length < 2) return []
  const db = await getDb()
  const [found, notes] = await Promise.all([findLessons(db, user.id, q), myNotes(db, user.id, q)])
  return [...found.map(l => ({ href: `/oqish/${l.slug}/${l.id}`, title: l.title, hint: l.course, icon: 'play' as const })),
    ...notes.slice(0, 5).map(n => ({ href: `/oqish/${n.slug}/${n.lessonId}#konspekt`, title: n.lesson, hint: 'Konspekt', icon: 'text' as const }))]
}
