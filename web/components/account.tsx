import Link from 'next/link'
import { changePassword, logoutAction, readNotifications, saveAccount, unlinkTelegram } from '@/app/actions'
import { botEnabled } from '@/lib/auth'
import { showPhone } from '@/lib/format'
import { bellItems } from '@/lib/queries'
import type { User } from '@/lib/schema'
import { PasswordField } from './auth-shell'
import { Blank, Head } from './desk-ui'
import { Form } from './form'
import { Poll } from './poll'
import { Section } from './teacher'

/* Ustoz va o'quvchi kabinetida bir xil turadigan ikki sahifa */

export const AccountPage = ({ user, canOpen, children }: { user: User; canOpen: boolean; children?: React.ReactNode }) => <>
  <Head title="Hisob" hint={showPhone(user.phone)} />
  <div className="editor">
    <Section title="Ismingiz" hint="Sertifikatda va ustozning roʻyxatida shunday yoziladi.">
      <Form action={saveAccount} submit="Saqlash" showOk><label className="field"><span>Ism va familiya</span><input className="in" name="name" defaultValue={user.name} required maxLength={80} /></label></Form>
    </Section>
    {children}
    {botEnabled() && <Section title="Telegram xabarlari" hint={user.telegramChatId ? 'Ulangan. Saytdagi har bir xabar Telegramga ham boradi.' : 'Ulasangiz, saytdagi har bir xabar Telegramga ham boradi.'}>
      <div className="row"><a className={user.telegramChatId ? 'btn line' : 'btn'} href="/api/telegram/ochish" target="_blank" rel="noopener">{user.telegramChatId ? 'Boshqa akkauntga ulash' : 'Telegramni ulash'}</a>
        {user.telegramChatId && <Form action={unlinkTelegram} submit="Uzish" button="link bad" className="" />}</div><Poll onReturn />
    </Section>}
    <Section title="Parolni almashtirish">
      <Form action={changePassword} submit="Almashtirish" button="btn line" showOk>
        <label className="field"><span>Hozirgi parol</span><input className="in" type="password" name="old" autoComplete="current-password" required /></label>
        <PasswordField fresh label="Yangi parol" /></Form>
    </Section>
    <div className="row between">{canOpen ? <p>Oʻzingiz ham dars berasizmi? <Link className="link" href="/maktab-ochish">Maktab oching</Link></p> : <span />}<form action={logoutAction}><button className="link bad">Hisobdan chiqish</button></form></div>
  </div></>

export async function InboxPage({ userId }: { userId: number }) {
  const { items, unread } = await bellItems(userId, 100)
  return <>
    <Head title="Bildirishnomalar">{unread > 0 && <form action={readNotifications}><button className="btn line">Hammasi oʻqildi</button></form>}</Head>
    <section className="card">{items.length ? <ul className="todo">{items.map(n => <li key={n.id}><div className="grow stack tight"><p><Link href={n.href} className="main-link"><strong>{n.title}</strong></Link> {n.fresh && <span className="tag brand">Yangi</span>}</p>
      <p style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{n.body}</p><p className="mute small">{n.when}</p></div></li>)}</ul>
      : <Blank icon="bell" title="Hozircha xabar yoʻq">Dars ochilganda, ishingiz baholanganda yoki savolingizga javob kelganda shu yerda chiqadi.</Blank>}</section></>
}
