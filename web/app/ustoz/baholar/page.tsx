import type { Metadata } from 'next'
import Link from 'next/link'
import { Filters, Pick } from '@/components/desk'
import { Blank, Head } from '@/components/desk-ui'
import { Icon } from '@/components/icons'
import { JournalTable } from '@/components/journal'
import { CELLS } from '@/components/journal-states'
import { requireDesk } from '@/lib/auth'
import { busiestCourse, journal } from '@/lib/core/works'
import { getDb } from '@/lib/db'
import { idParam, param } from '@/lib/desk'
import { courseGroups, schoolCourses } from '@/lib/queries'

export const metadata: Metadata = { title: 'Baholar jurnali' }

export default async function Grades({ searchParams }: PageProps<'/ustoz/baholar'>) {
  const { school, can } = await requireDesk('works')
  const sp = await searchParams, [courses, busiest] = await Promise.all([schoolCourses(school.id, true), busiestCourse(await getDb(), school.id)])
  const course = courses.find(c => c.id === idParam(sp, 'kurs')) ?? courses.find(c => c.id === busiest) ?? courses[0]
  if (!course) return <><Head title="Baholar jurnali" /><div className="card"><Blank icon="award" title="Hali kurs yoʻq">Kurs ochilib, oʻquvchi qoʻshilganda baholar shu yerda yigʻiladi.</Blank></div></>
  const groups = await courseGroups(course.id), group = groups.find(g => g.id === idParam(sp, 'guruh'))
  const data = await journal(await getDb(), course.id, group?.id), q = param(sp, 'q').toLowerCase()
  const rows = data.rows.filter(r => r.name.toLowerCase().includes(q))
  return <>
    <Head title="Baholar jurnali" hint="Katakni bossangiz, ish ochiladi. Topshirmaganga yangi muddat berasiz.">{rows.length > 0 && data.columns.length > 0 && <a className="btn line sm" href={`/api/export/baholar?kurs=${course.id}${group ? `&guruh=${group.id}` : ''}`} download><Icon name="download" size={18} />Excel uchun</a>}</Head>
    <Filters action="/ustoz/baholar">
      <select className="in" name="kurs" key={course.id} defaultValue={course.id} aria-label="Kurs">{courses.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
      {groups.length > 0 && <Pick name="guruh" value={group ? String(group.id) : ''} all="Hamma guruhlar" options={groups.map(g => [g.id, g.name])} />}
      <input className="in" type="search" name="q" defaultValue={param(sp, 'q')} placeholder="Ism" aria-label="Ism" />
    </Filters>
    {!data.columns.length ? <div className="card"><Blank icon="quiz" title="Bu kursda baholanadigan ish yoʻq" action={can('content') ? <Link href={`/ustoz/kurslar/${course.id}`} className="btn">Darslarni ochish</Link> : undefined}>Darsga test yoki uy vazifasi qoʻshing.</Blank></div>
      : !rows.length ? <div className="card"><Blank icon="people" title={q ? 'Mos oʻquvchi topilmadi' : 'Hali oʻquvchi yoʻq'} /></div>
        : <><div className="card flush"><JournalTable columns={data.columns} rows={rows} /></div>
          <ul className="legend2">{(['accepted', 'sent', 'late', 'todo', 'shut'] as const).map(s => <li key={s}><i className={`cell ${CELLS[s][0]}`} />{CELLS[s][1]}</li>)}</ul></>}
  </>
}
