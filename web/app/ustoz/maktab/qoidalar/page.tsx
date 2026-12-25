import type { Metadata } from 'next'
import { saveRules } from '../../actions'
import { Form } from '@/components/form'
import { Section } from '@/components/teacher'
import { requireDesk } from '@/lib/auth'
import { rulesOf } from '@/lib/site'

export const metadata: Metadata = { title: 'Qoidalar va sertifikat' }

export default async function RulesPage() {
  const { school } = await requireDesk('school')
  const r = rulesOf(school)
  const toggle = (name: 'catalog' | 'questions' | 'reviews' | 'chat' | 'leads', title: string, text: string) => <label className="check"><input type="checkbox" name={name} defaultChecked={r[name]} /><span className="stack tight"><strong>{title}</strong><span className="mute small">{text}</span></span></label>
  return <Form action={saveRules} submit="Saqlash" className="editor">
    <Section title="Nima yoqilgan boʻlsin">
      {toggle('catalog', 'Umumiy katalogda chiqish', 'Oʻchirsangiz, kurslaringiz faqat maktab saytingizda va havola orqali ochiladi')}
      {toggle('questions', 'Dars ostida savollar', 'Oʻquvchi savol yozadi, jamoangiz “Tekshirish” boʻlimida javob beradi')}
      {toggle('chat', 'Oʻquvchi maktabga yozishi', 'Kabinetidagi “Suhbat”dan yozadi. Oʻchirsangiz, faqat siz yoza olasiz')}
      {toggle('leads', 'Kurs sahifasida savol qoldirish', 'Ism va telefon “Arizalar” boʻlimiga tushadi, qoʻngʻiroq qilasiz')}
      {toggle('reviews', 'Sharh va baholar', 'Oʻchirsangiz, sharhlar yashiriladi va yangisi qabul qilinmaydi')}
    </Section>
    <Section title="Yangi oʻquvchiga salom" hint="Kurs ochilganda oʻquvchining kabinetiga keladi. Telegramini ulagan boʻlsa, oʻsha yerga ham.">
      <label className="field"><span>Xabar matni</span><textarea className="in" name="welcome" defaultValue={r.welcome} maxLength={280} placeholder="Xush kelibsiz! Avval 1-darsni koʻring, savol boʻlsa dars ostiga yozing." /><small className="small">Boʻsh qoldirsangiz, xabar yuborilmaydi</small></label>
    </Section>
    <Section title="Sertifikat" hint="Kursni tugatgan oʻquvchiga oʻzi yoziladi.">
      <label className="field"><span>Matni</span><input className="in" name="certText" defaultValue={r.certText} maxLength={200} placeholder="kursini toʻliq oʻtib, barcha testlarini topshirdi" /><small className="small">Kurs nomidan keyin keladi</small></label>
      <div className="grid2"><label className="field"><span>Kim imzolaydi</span><input className="in" name="certSigner" defaultValue={r.certSigner} maxLength={80} placeholder="Ism familiya" /></label>
        <label className="field"><span>Lavozimi</span><input className="in" name="certRole" defaultValue={r.certRole} maxLength={80} placeholder="Maktab asoschisi" /></label></div>
    </Section>
  </Form>
}
