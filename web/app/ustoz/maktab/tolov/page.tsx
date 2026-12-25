import type { Metadata } from 'next'
import { saveCard } from '../../actions'
import { Form } from '@/components/form'
import { Section } from '@/components/teacher'
import { requireDesk } from '@/lib/auth'
import { showCard } from '@/lib/format'

export const metadata: Metadata = { title: 'Toʻlov kartasi' }

export default async function Card() {
  const { school: s } = await requireDesk('school')
  return <Form action={saveCard} submit="Saqlash" className="editor">
    <Section title="Toʻlov kartasi" hint="Oʻquvchi pulni shu kartaga oʻtkazadi. Raqamni faqat hisobiga kirgan xaridor toʻlov sahifasida koʻradi.">
      <div className="grid2">
        <label className="field"><span>Karta raqami</span><input className="in num" name="card" inputMode="numeric" autoComplete="off" defaultValue={showCard(s.cardNumber)} placeholder="8600 0000 0000 0000" /></label>
        <label className="field"><span>Karta egasi</span><input className="in" name="holder" autoComplete="off" defaultValue={s.cardHolder} maxLength={60} placeholder="ISM FAMILIYA" /></label>
      </div>
    </Section>
  </Form>
}
