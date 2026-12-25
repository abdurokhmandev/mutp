import type { Metadata } from 'next'
import { asc, eq } from 'drizzle-orm'
import { addMemberAction, removeMember } from '../actions'
import { PhoneField } from '@/components/auth-shell'
import { Avatar, Head } from '@/components/desk-ui'
import { Form } from '@/components/form'
import { Modal } from '@/components/overlay'
import { requireDesk } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { showPhone } from '@/lib/format'
import { ROLES } from '@/lib/roles'
import { members, users } from '@/lib/schema'

export const metadata: Metadata = { title: 'Jamoa' }

export default async function Team() {
  const { user, school } = await requireDesk('school')
  const rows = await (await getDb()).select({ m: members, name: users.name, phone: users.phone }).from(members).innerJoin(users, eq(users.id, members.userId)).where(eq(members.schoolId, school.id)).orderBy(asc(members.createdAt))
  return <><Head title="Jamoa" hint="Yordamchilaringiz oʻz hisobi bilan kiradi, parolingizni berish shart emas">
    <Modal label="Odam qoʻshish" icon="plus" title="Jamoaga qoʻshish" hint="U avval saytda oʻz raqami bilan roʻyxatdan oʻtgan boʻlishi kerak."><Form action={addMemberAction} submit="Qoʻshish"><PhoneField />
      <fieldset className="stack"><legend className="label" style={{ marginBottom: 10 }}>Vazifasi</legend>
        <label className="check"><input type="radio" name="role" value="curator" defaultChecked /><span>Kurator<br /><span className="small mute">Topshiriqlarni baholaydi, savollarga javob beradi, oʻquvchilarni kuzatadi</span></span></label>
        <label className="check"><input type="radio" name="role" value="manager" /><span>Menejer<br /><span className="small mute">Bundan tashqari kurslar, cheklar, sotuv, promokod va xabarlar bilan ishlaydi</span></span></label></fieldset></Form></Modal></Head>
    <div className="card flush"><div className="scroll"><table className="tbl"><thead><tr><th>Ism</th><th className="hide-s">Telefon</th><th>Vazifasi</th><th /></tr></thead><tbody>
      <tr><td><span className="person"><Avatar name={user.name} /><strong>{user.name}</strong></span></td><td className="num nw hide-s">{showPhone(user.phone)}</td><td>{ROLES.owner}</td><td /></tr>
      {rows.map(({ m, name, phone }) => <tr key={m.userId}><td><span className="person"><Avatar name={name} /><strong>{name}</strong></span></td><td className="num nw hide-s">{showPhone(phone)}</td><td>{ROLES[m.role]}</td>
        <td className="r"><Form action={removeMember.bind(null, m.userId)} submit="Chiqarish" button="link small bad" className="" confirm={`${name} jamoadan chiqarilsinmi? Maktab kabinetiga kira olmay qoladi.`} /></td></tr>)}</tbody></table></div></div>
    <p className="mute small">Toʻlov kartasi, jamoa va maktab sozlamalarini faqat siz oʻzgartira olasiz.</p></>
}
