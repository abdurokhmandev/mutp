'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { guard, requireDesk, type FormState } from '@/lib/auth'
import { cancelLive, createLives, dropLive, editLive, markVisit, saveRecording } from '@/lib/core/lives'
import { getDb } from '@/lib/db'

const read = (d: FormData) => ({ courseId: d.get('course'), groupId: d.get('group'), title: d.get('title'), note: d.get('note'), url: d.get('url'), date: d.get('date'), time: d.get('time'), minutes: d.get('minutes'), weeks: d.get('weeks') ?? undefined, days: d.getAll('days') })
const desk = async () => ({ db: await getDb(), id: (await requireDesk('works')).school.id })
const refresh = () => revalidatePath('/ustoz', 'layout')

export async function addLive(_: FormState, d: FormData) {
  return guard(async () => { const { db, id } = await desk(), r = await createLives(db, id, read(d)); refresh(); return { ok: `${r.made > 1 ? `${r.made} ta dars` : 'Dars'} belgilandi, ${r.people} oʻquvchiga xabar ketdi` } })
}
export async function changeLive(live: number, _: FormState, d: FormData) {
  return guard(async () => { const { db, id } = await desk(); await editLive(db, id, live, read(d)); refresh() })
}
export async function switchLive(live: number, cancelled: boolean, _: FormState) {
  return guard(async () => { const { db, id } = await desk(); await cancelLive(db, id, live, cancelled); refresh(); return { ok: cancelled ? 'Bekor qilindi, oʻquvchilarga xabar ketdi' : 'Dars qayta tiklandi' } })
}
export async function removeLive(live: number, _: FormState) {
  return guard(async () => { const { db, id } = await desk(); await dropLive(db, id, live); refresh(); redirect('/ustoz/jonli') })
}
export async function addRecording(live: number, _: FormState, d: FormData) {
  return guard(async () => { const { db, id } = await desk(); await saveRecording(db, id, live, String(d.get('recording') ?? '')); refresh() })
}
export async function markAttendance(live: number, enrollment: number, came: boolean): Promise<{ error?: string }> {
  return (await guard(async () => { const { db, id } = await desk(); await markVisit(db, id, live, enrollment, came) })) ?? {}
}
