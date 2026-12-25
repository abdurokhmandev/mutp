import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { ChatRows, Talk } from './chat'
import { Icon } from './icons'
import { chatList, chatMessages, roomOf, seenTo, type Room, type Side } from '@/lib/core/chat'
import { getDb } from '@/lib/db'
import type { User } from '@/lib/schema'

/** Ikki ustun: chapda ro'yxat, o'ngda ochiq suhbat. Telefonda bittadan ko'rinadi. */
export async function ChatPage({ side, user, schoolId, id, start, about, empty }: {
  side: Side; user: User; schoolId: number | null; id?: number; start: ReactNode; about?: (r: Room) => Promise<{ title: string; hint: ReactNode; tools?: ReactNode }>; empty: ReactNode
}) {
  const db = await getDb(), [rows, room] = await Promise.all([chatList(db, user, schoolId), id ? roomOf(db, user, id) : null])
  if (id && (!room || room.staff !== (side === 'ustoz') || (schoolId && room.chat.schoolId !== schoolId))) notFound()
  const [page, seen, head] = room ? await Promise.all([chatMessages(db, room), seenTo(db, room), about!(room)]) : [null, 0, null]
  return <div className={`chat${room ? ' open' : ''}${rows.length ? '' : ' none'}`}>
    <section className="chat-side" aria-label="Suhbatlar"><header><h1>Suhbat</h1><div className="row">{start}</div></header>{rows.length ? <ChatRows rows={rows} side={side} at={room?.chat.id} /> : <div className="chat-hint">{empty}</div>}</section>
    <section className="chat-main" aria-label={head?.title ?? 'Suhbat tanlanmagan'}>{room && page && head ? <>
      <header><Link href={`/${side}/suhbat`} className="icon chat-back" aria-label="Suhbatlar roʻyxati"><Icon name="left" /></Link><div className="grow"><h2>{head.title}</h2><div className="small mute">{head.hint}</div></div>{head.tools}</header>
      <Talk key={room.chat.id} chatId={room.chat.id} side={side} me={user.id} direct={!!room.chat.studentId} mayWrite={room.mayWrite} staff={room.staff} first={page.list} more={page.more} seen={seen}
        locked={room.chat.studentId ? 'Maktab yozishmalarni yopib qoʻygan. Eski xabarlar saqlanadi.' : 'Bu suhbatda faqat ustozlar yozadi.'} /></>
      : <div className="chat-pick"><Icon name="chat" size={40} /><p>{rows.length ? 'Chapdan suhbatni tanlang' : 'Yozishmalar shu yerda ochiladi'}</p></div>}</section>
  </div>
}
