import type { Metadata } from 'next'
import { Blank, Head } from '@/components/desk-ui'
import { TaskRow } from '@/components/task-row'
import { Tabs } from '@/components/desk'
import { myOverview } from '@/lib/cabinet'
import type { TaskState } from '@/lib/core/cabinet'
import { param } from '@/lib/desk'

export const metadata: Metadata = { title: 'Topshiriqlar' }
const PARTS: [string, string, TaskState[]][] = [['', 'Qilish kerak', ['todo', 'retry']], ['ustozda', 'Ustozda', ['waiting']], ['bajarilgan', 'Bajarilgan', ['done', 'failed']]]

export default async function Tasks({ searchParams }: PageProps<'/kabinet/topshiriqlar'>) {
  const { tasks } = await myOverview('/kabinet/topshiriqlar')
  const key = param(await searchParams, 'tur'), part = PARTS.find(p => p[0] === key) ?? PARTS[0]
  const list = tasks.filter(t => part[2].includes(t.state))
  return <>
    <Head title="Topshiriqlar" hint="Kurslaringizdagi ochiq testlar va uy vazifalari. Muddati yaqini tepada." />
    <Tabs label="Holati" current={part[0]} items={PARTS.map(([k, label, states]) => ({ href: `/kabinet/topshiriqlar${k && `?tur=${k}`}`, key: k, label, count: tasks.filter(t => states.includes(t.state)).length }))} />
    <section className="card">{list.length ? <ul className="todo">{list.map(t => <TaskRow key={`${t.kind}${t.lessonId}`} t={t} />)}</ul>
      : <Blank icon="check" title={part[0] === 'ustozda' ? 'Ustozda ishingiz yoʻq' : part[0] ? 'Hali topshirilgan ish yoʻq' : 'Hammasi bajarilgan'}>{part[0] ? 'Yozma ish yuborsangiz yoki test yechsangiz, shu yerda turadi.' : 'Yangi test yoki uy vazifasi ochilganda shu yerga tushadi.'}</Blank>}</section></>
}
