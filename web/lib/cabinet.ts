import 'server-only'
import { and, desc, eq, inArray, isNull } from 'drizzle-orm'
import { cache } from 'react'
import { PALETTES } from './adras.ts'
import { claimMine, requireUser } from './auth.ts'
import { overview } from './core/cabinet.ts'
import { getDb } from './db.ts'
import { comments, courses, lessons, modules, users } from './schema.ts'

/** Bir so'rovda bir marta hisoblanadi: qobiq ham, sahifa ham shundan oladi. */
export const myOverview = cache(async (back = '/kabinet') => {
  const user = await requireUser(back)
  await claimMine()
  return { user, ...(await overview(await getDb(), user)) }
})
/** Har kimning o'z matosi: rangi hisob raqamidan. */
export const myPalette = (userId: number) => { const keys = Object.keys(PALETTES); return keys[userId % keys.length] }

export async function myQuestions(userId: number) {
  const db = await getDb()
  const asked = await db.select({ id: comments.id, text: comments.text, at: comments.createdAt, lessonId: lessons.id, lesson: lessons.title, course: courses.title, slug: courses.slug }).from(comments)
    .innerJoin(lessons, eq(lessons.id, comments.lessonId)).innerJoin(modules, eq(modules.id, lessons.moduleId)).innerJoin(courses, eq(courses.id, modules.courseId))
    .where(and(eq(comments.authorId, userId), isNull(comments.parentId))).orderBy(desc(comments.id)).limit(100)
  const replies = asked.length ? await db.select({ id: comments.id, parentId: comments.parentId, text: comments.text, at: comments.createdAt, author: users.name }).from(comments).innerJoin(users, eq(users.id, comments.authorId))
    .where(inArray(comments.parentId, asked.map(q => q.id))).orderBy(comments.id) : []
  return asked.map(q => ({ ...q, replies: replies.filter(r => r.parentId === q.id) }))
}
