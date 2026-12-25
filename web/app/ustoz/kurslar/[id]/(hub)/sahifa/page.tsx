import type { Metadata } from 'next'
import { saveCourse } from '../../../../actions'
import { FileDrop, Form } from '@/components/form'
import { Section } from '@/components/teacher'
import { deskCourse } from '@/lib/desk'

export const metadata: Metadata = { title: 'Kurs sahifasi' }
const CATEGORIES = ['Tillar', 'Matematika', 'Tabiiy fanlar', 'Dasturlash', 'Dizayn', 'Marketing', 'Biznes', 'Imtihonga tayyorlov', 'Hunar', 'Sanʼat va musiqa', 'Boshqa']
const LEVELS = ['Boshlangʻich', 'Oʻrta', 'Yuqori']

export default async function CourseText({ params }: PageProps<'/ustoz/kurslar/[id]/sahifa'>) {
  const { course: c } = await deskCourse((await params).id)
  return <Form action={saveCourse.bind(null, c.id)} submit="Saqlash" className="editor">
    <Section title="Asosiy">
      <label className="field"><span>Nomi</span><input className="in" name="title" defaultValue={c.title} required maxLength={120} /></label>
      <label className="field"><span>Qisqacha</span><textarea className="in" name="summary" defaultValue={c.summary} maxLength={300} style={{ minHeight: 70 }} placeholder="Kurs kim uchun va nima beradi, 1–2 gapda" /></label>
      <div className="grid2">
        <label className="field"><span>Yoʻnalish</span><select className="in" name="category" defaultValue={c.category}><option value="">Tanlanmagan</option>{CATEGORIES.map(x => <option key={x}>{x}</option>)}</select></label>
        <label className="field"><span>Daraja</span><select className="in" name="level" defaultValue={c.level}><option value="">Tanlanmagan</option>{LEVELS.map(x => <option key={x}>{x}</option>)}</select></label>
      </div>
    </Section>
    <Section title="Muqova" hint="Rasm qoʻymasangiz, kurs nomidan adras toʻqiladi."><FileDrop name="cover" access="public" accept="image/jpeg,image/png,image/webp" initial={c.coverId} label="Rasm tanlang" hint="JPG, PNG yoki WEBP, eni kamida 1200 piksel" /></Section>
    <Section title="Batafsil">
      <label className="field"><span>Oʻquvchi kurs oxirida nimani biladi</span><textarea className="in" name="outcomes" defaultValue={c.outcomes.join('\n')} placeholder="Har birini yangi qatordan yozing" /></label>
      <label className="field"><span>Kurs haqida</span><textarea className="in" name="description" defaultValue={c.description} maxLength={8000} style={{ minHeight: 160 }} /></label>
    </Section>
  </Form>
}
