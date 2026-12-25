import type { Metadata } from 'next'
import { asc, desc, eq, sql } from 'drizzle-orm'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { setApproved } from '@/app/ustoz/actions'
import { Form } from '@/components/form'
import { Header } from '@/components/ui'
import { requireUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { day, showPhone } from '@/lib/format'
import { courses, schools, users } from '@/lib/schema'

export const metadata: Metadata = { title: 'Boshqaruv', robots: 'noindex' }

export default async function Admin() {
  const user = await requireUser('/admin')
  if (user.role !== 'admin') notFound()
  const rows = await (await getDb()).select({ s: schools, owner: users, courses: sql<number>`(select count(*) from ${courses} where ${courses.schoolId} = ${schools.id})::int` })
    .from(schools).innerJoin(users, eq(users.id, schools.ownerId)).orderBy(asc(schools.approved), desc(schools.id)).limit(300)
  return <><Header /><main className="page stack loose" style={{ paddingTop: 48, paddingBottom: 80, alignContent: 'start' }}><h1>Maktablar</h1>
    <ul className="list">{rows.map(({ s, owner, courses }) => <li key={s.id} className="row between">
      <div className="stack tight"><Link href={`/u/${s.handle}`}><strong>{s.name}</strong></Link><span className="small mute">{owner.name}, {showPhone(owner.phone)}{owner.phoneVerified ? ' (tasdiqlangan)' : ''}. {day(s.createdAt)}. {courses} ta kurs</span></div>
      {s.approved ? <Form action={setApproved.bind(null, s.id, false)} submit="Toʻxtatish" button="link bad" className="" confirm={`“${s.name}” toʻxtatilsinmi? Kurslari sotuvdan yoʻqoladi.`} /> : <Form action={setApproved.bind(null, s.id, true)} submit="Tasdiqlash" button="btn sm" className="" />}</li>)}</ul>
  </main></>
}
