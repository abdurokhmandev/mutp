import type { Metadata } from 'next'
import Link from 'next/link'
import { saveAccess } from '../../../../actions'
import { Form } from '@/components/form'
import { Section, TariffEditor } from '@/components/teacher'
import { deskCourse } from '@/lib/desk'
import { courseTariffs } from '@/lib/queries'

export const metadata: Metadata = { title: 'Narx va kirish' }

export default async function Pricing({ params }: PageProps<'/ustoz/kurslar/[id]/narx'>) {
  const { course: c } = await deskCourse((await params).id)
  const tariffs = await courseTariffs(c.id)
  return <Form action={saveAccess.bind(null, c.id)} submit="Saqlash" className="editor">
    <Section title="Tariflar" hint={<>Bitta narx boʻlsa, bitta tarif yetarli. Chegirma uchun <Link href="/ustoz/promokodlar">promokod</Link> oching.</>}><TariffEditor key={tariffs.map(t => `${t.id}-${t.price}`).join()} initial={tariffs} /></Section>
    <Section title="Kirish qoidalari">
      <label className="check"><input type="checkbox" name="sequential" defaultChecked={c.sequential} /><span>Darslar ketma-ket ochilsin<br /><span className="small mute">Oldingi dars tugamaguncha keyingisi yopiq turadi</span></span></label>
      <label className="check"><input type="checkbox" name="unlisted" defaultChecked={c.unlisted} /><span>Faqat havola orqali<br /><span className="small mute">Kurs katalogda va maktab sahifasida koʻrinmaydi</span></span></label>
      <label className="check"><input type="checkbox" name="watermark" defaultChecked={c.watermark} /><span>Video ustida oʻquvchi raqami koʻrinsin<br /><span className="small mute">Ekranni yozib olib tarqatsa, kimligi bilinadi</span></span></label>
      <label className="field" style={{ maxWidth: 260 }}><span>Oʻrinlar soni</span><input className="in num" name="seatLimit" inputMode="numeric" defaultValue={c.seatLimit ?? ''} placeholder="Cheklanmagan" /></label>
    </Section>
  </Form>
}
