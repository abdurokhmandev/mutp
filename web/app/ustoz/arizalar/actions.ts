'use server'
import { revalidatePath } from 'next/cache'
import { guard, requireDesk, type FormState } from '@/lib/auth'
import { dropLead, enrollLead, moveLead, noteLead } from '@/lib/core/leads'
import { getDb } from '@/lib/db'

const refresh = () => revalidatePath('/ustoz', 'layout')
export async function setStage(id: number, stage: string): Promise<{ error?: string }> {
  return (await guard(async () => { const { school } = await requireDesk('sales'); await moveLead(await getDb(), school.id, id, stage); refresh() })) ?? {}
}
export async function addNote(id: number, _: FormState, d: FormData) {
  return guard(async () => { const { school, user } = await requireDesk('sales'); await noteLead(await getDb(), school.id, id, user.name, { text: String(d.get('text') ?? ''), callAt: String(d.get('callAt') ?? '') }); refresh() })
}
export async function removeLead(id: number, _: FormState) {
  return guard(async () => { const { school } = await requireDesk('sales'); await dropLead(await getDb(), school.id, id); refresh(); return { ok: 'Ariza oʻchirildi' } })
}
export async function openCourse(id: number, _: FormState, d: FormData) {
  return guard(async () => { const { school } = await requireDesk('sales'), r = await enrollLead(await getDb(), school.id, id, d.get('days')); refresh(); return { ok: r.invited ? 'Roʻyxatdan oʻtishi bilan kurs ochiladi' : r.already ? 'Kurs unda allaqachon ochiq' : 'Kurs ochildi' } })
}
