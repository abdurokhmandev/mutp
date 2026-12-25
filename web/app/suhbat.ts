'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { guard, requireDesk, requireUser, type FormState } from '@/lib/auth'
import { chatHref, closeRoom, directChat, dropMessage, openRoom, sendMessage } from '@/lib/core/chat'
import { getDb } from '@/lib/db'

export async function sendChat(chatId: number, input: { text: string; files: string[]; replyId?: number }): Promise<{ error?: string }> {
  const user = await requireUser('/kabinet/suhbat')
  return (await guard(async () => { await sendMessage(await getDb(), user, chatId, input) })) ?? {}
}
export async function deleteChatMessage(id: number): Promise<{ error?: string }> {
  const user = await requireUser('/kabinet/suhbat')
  return (await guard(async () => dropMessage(await getDb(), user, id))) ?? {}
}
/** O'quvchi maktabga yozadi. */
export async function writeToSchool(schoolId: number, _: FormState) {
  return guard(async () => { const user = await requireUser('/kabinet/suhbat'); redirect(chatHref('kabinet', await directChat(await getDb(), schoolId, user.id))) })
}
/** Ustoz o'quvchiga yozadi. */
export async function writeToStudent(studentId: number, _: FormState) {
  return guard(async () => { const { school } = await requireDesk('students'); redirect(chatHref('ustoz', await directChat(await getDb(), school.id, studentId))) })
}
export async function saveRoom(_: FormState, d: FormData) {
  return guard(async () => {
    const { school } = await requireDesk('works'), [course, group] = String(d.get('kim') ?? '').split('-').map(Number)
    const id = await openRoom(await getDb(), school.id, course || 0, group || null, d.has('readOnly'))
    revalidatePath('/ustoz/suhbat', 'layout')
    redirect(chatHref('ustoz', id))
  })
}
export async function dropRoom(id: number, _: FormState) {
  return guard(async () => { const { school } = await requireDesk('content'); await closeRoom(await getDb(), school.id, id); redirect('/ustoz/suhbat') })
}
