import Link from 'next/link'
import type { Task, TaskState } from '@/lib/core/cabinet'
import { day } from '@/lib/format'
import { Icon } from './icons'

export const TASK_STATES: Record<TaskState, [string, string]> = { retry: ['warn', 'Qayta urining'], todo: ['brand', 'Kutmoqda'], waiting: ['', 'Ustoz tekshirmoqda'], failed: ['bad', 'Urinish tugagan'], done: ['ok', 'Topshirilgan'] }
export const TaskRow = ({ t }: { t: Task }) => <li>
  <span className={`job ${t.state}`} aria-hidden><Icon name={t.state === 'done' ? 'check' : t.state === 'waiting' ? 'clock' : t.state === 'retry' ? 'undo' : t.kind === 'work' ? 'pen' : 'quiz'} size={20} /></span>
  <div className="grow stack tight"><Link href={`/oqish/${t.slug}/${t.lessonId}${t.kind === 'work' ? '#vazifa' : ''}`} className="main-link">{t.title}</Link>
    <p className="mute small">{t.kind === 'work' ? 'Uy vazifasi' : 'Test'}, {t.course}{t.points ? `. ${t.points[1]} balldan ${t.points[0]}` : t.score !== null && `. Eng yaxshi natija ${t.score}%`}{t.due && t.state === 'todo' && `. Muddati ${day(t.due)}`}{t.left !== null && t.state !== 'done' && t.state !== 'failed' && `. ${t.left} ta urinish qoldi`}</p>
    {t.comment && t.state !== 'done' && <p className="quote small">{t.comment}</p>}</div>
  <TaskTag t={t} /></li>
const WORK: Partial<Record<TaskState, string>> = { retry: 'Tuzatish kerak', done: 'Qabul qilingan', failed: 'Muddati oʻtgan' }
export const TaskTag = ({ t }: { t: Task }) => <span className={`tag ${t.late ? 'bad' : TASK_STATES[t.state][0]}`}>{t.late && t.state === 'todo' ? 'Kechikyapti' : t.kind === 'work' && WORK[t.state] || (t.draft && t.state === 'todo' ? 'Qoralama bor' : TASK_STATES[t.state][1])}</span>
