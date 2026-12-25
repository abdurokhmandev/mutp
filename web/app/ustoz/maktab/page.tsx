import type { Metadata } from 'next'
import { saveSchool } from '../actions'
import { FileDrop, Form } from '@/components/form'
import { Section } from '@/components/teacher'
import { requireDesk } from '@/lib/auth'

export const metadata: Metadata = { title: 'Maktab maʼlumotlari' }

export default async function SchoolSettings() {
  const { school: s } = await requireDesk('school')
  return <Form action={saveSchool} submit="Saqlash" className="editor">
    <Section title="Nomi va manzili">
      <label className="field"><span>Nomi</span><input className="in" name="name" defaultValue={s.name} required maxLength={60} /></label>
      <label className="field"><span>Sahifa manzili</span><span className="row" style={{ flexWrap: 'nowrap', gap: 6, fontWeight: 400 }}><span className="mute">/u/</span><input className="in" name="handle" defaultValue={s.handle} required maxLength={30} autoCapitalize="off" spellCheck={false} /></span><small className="small">Oʻzgartirsangiz, eski havola ishlamay qoladi</small></label>
      <label className="field" style={{ maxWidth: 320 }}><span>Telegram</span><input className="in" name="telegram" defaultValue={s.telegram ? `@${s.telegram}` : ''} placeholder="@kanal_nomi" autoCapitalize="off" /></label>
    </Section>
    <Section title="Logotip" hint="Boʻsh qoldirsangiz, maktab nomidan toʻqilgan adras turadi.">
      <div><FileDrop name="logo" access="public" accept="image/jpeg,image/png,image/webp" initial={s.logoId} label="Rasm tanlang" hint="Kvadrat rasm yaxshi koʻrinadi" /></div>
    </Section>
    <Section title="Maktab haqida" hint="Yangi sayt andozasi shu matnlardan boshlanadi.">
      <label className="field"><span>Bir gapda</span><input className="in" name="headline" defaultValue={s.headline} maxLength={160} placeholder="Kimga, nimani oʻrgatasiz" /></label>
      <label className="field"><span>Batafsil</span><textarea className="in" name="about" defaultValue={s.about} maxLength={3000} placeholder="Tajribangiz, dars berish usulingiz" /></label>
    </Section>
  </Form>
}
