'use client'
import Link from 'next/link'
import { useRef, useState } from 'react'
import { extendWork, remindWork } from '@/app/ustoz/actions'
import type { Cell, Journal } from '@/lib/core/works'
import { Avatar } from './avatar'
import { Form } from './form'
import { Icon } from './icons'
import { CELLS } from './journal-states'

const face = (c: Cell) => c.score !== null ? (c.max === 100 ? `${c.score}%` : `${c.score}/${c.max}`) : c.state === 'late' ? 'Oʻtgan' : c.state === 'sent' || c.state === 'pending' ? 'Yangi' : c.state === 'returned' ? 'Qaytgan' : c.state === 'accepted' ? '✓' : c.state === 'shut' ? '' : '–'

type Ask = { kind: 'due'; row: Journal['rows'][number]; col: Journal['columns'][number] } | { kind: 'remind'; col: Journal['columns'][number]; n: number }
export function JournalTable({ columns, rows }: Journal) {
  const [ask, setAsk] = useState<Ask | null>(null)
  const box = useRef<HTMLDialogElement>(null)
  const show = (a: Ask) => { setAsk(a); requestAnimationFrame(() => box.current?.showModal()) }
  const close = () => box.current?.close()
  const owing = (i: number) => rows.filter(r => ['todo', 'late', 'returned'].includes(r.cells[i].state)).length
  return <><div className="scroll"><table className="jour"><thead><tr><th scope="col">Oʻquvchi</th>{columns.map((c, i) => <th key={`${c.id}${c.kind}`} scope="col"><span className="jh"><Icon name={c.kind === 'test' ? 'quiz' : 'pen'} size={16} /><span className="cut" title={`${c.module}: ${c.title}`}>{c.title}</span></span>
    <span className="mute small">{c.kind === 'test' ? 'Test' : `${c.max} ball`}{c.kind === 'work' && owing(i) > 0 && <> · <button type="button" className="link" onClick={() => show({ kind: 'remind', col: c, n: owing(i) })}>Eslatish</button></>}</span></th>)}<th scope="col">Oʻrtacha</th></tr></thead>
    <tbody>{rows.map(r => <tr key={r.id}><th scope="row"><Link href={`/ustoz/oquvchilar/${r.id}`} className="person main-link"><Avatar name={r.name} /><span className="cut">{r.name}</span></Link></th>
      {r.cells.map((c, i) => { const col = columns[i], label = `${r.name}, ${col.title}: ${CELLS[c.state][1]}`, cls = `cell ${CELLS[c.state][0]}`
        return <td key={i}>{c.workId ? <Link className={cls} href={`/ustoz/tekshirish/${c.workId}`} aria-label={label} title={label}>{face(c)}</Link>
          : c.state === 'pending' ? <Link className={cls} href="/ustoz/tekshirish?tur=ishlar" aria-label={label} title={label}>{face(c)}</Link>
            : col.kind === 'work' && (c.state === 'todo' || c.state === 'late') ? <button type="button" className={cls} aria-label={`${label}. Muddat berish`} title={label} onClick={() => show({ kind: 'due', row: r, col })}>{face(c)}</button>
              : <span className={cls} title={label}>{face(c)}<span className="sr">{CELLS[c.state][1]}</span></span>}</td> })}
      <td><strong className="num">{r.avg === null ? '' : `${r.avg}%`}</strong></td></tr>)}</tbody></table></div>
    {ask && <dialog ref={box} onClose={() => setAsk(null)} onClick={e => { if (e.target === e.currentTarget) close() }} aria-label={ask.kind === 'due' ? 'Yangi muddat' : 'Eslatma'}><div className="modal">
      <header><div className="stack tight"><h2>{ask.kind === 'due' ? 'Yangi muddat berish' : 'Eslatma yuborish'}</h2><p className="mute small">{ask.kind === 'due' ? `${ask.row.name}, “${ask.col.title}”` : `“${ask.col.title}” vazifasini topshirmaganlar: ${ask.n} kishi`}</p></div><button type="button" className="icon" onClick={close} aria-label="Yopish"><Icon name="cross" /></button></header>
      {ask.kind === 'due' ? <Form action={extendWork.bind(null, ask.row.id, ask.col.id)} submit="Muddatni berish" onDone={close}><label className="field"><span>Topshirish kuni</span><input className="in" type="date" name="due" required min={new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10)} /><small className="small">Shu kuni 23:59 gacha. Oʻquvchiga xabar boradi.</small></label></Form>
        : <Form action={remindWork.bind(null, ask.col.id)} submit="Eslatma yuborish" onDone={close}><p>Darsi ochiq oʻquvchilarga saytda va ulangan boʻlsa Telegramda xabar boradi. Bitta oʻquvchiga kuniga bir marta yuboriladi.</p></Form>}</div></dialog>}</>
}
