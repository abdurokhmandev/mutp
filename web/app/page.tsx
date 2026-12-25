import Link from 'next/link'
import { headers } from 'next/headers'
import { Closing, PlanDemo, SchoolMaker } from '@/components/landing'
import { DayDemo } from '@/components/day-demo'
import { CourseCard, Footer, Header } from '@/components/ui'
import { catalog } from '@/lib/queries'

// Har qator saytda hozir ishlaydigan narsa
const INSIDE: [string, string][] = [
  ['Dars', 'Video, konspekt, fayl, kartochka va jadval. Oʻquvchi videoni toʻxtagan joyidan davom ettiradi.'],
  ['Test', 'Olti xil savol. Oʻtish foizi va urinishlar sonini siz belgilaysiz.'],
  ['Uy vazifasi', 'Matn, fayl yoki ovoz. Mezonlar boʻyicha baholaysiz, qayta topshirish ham bor.'],
  ['Jonli dars', 'Sana va havolani qoʻyasiz, eslatma va davomat oʻzi yuradi. Yozuvi kurs ichida qoladi.'],
  ['Suhbat', 'Yakka va guruh yozishmasi, fayl va ovozli xabar bilan.'],
  ['Toʻlov', 'Oʻquvchi kartangizga oʻtkazadi va chekini yuboradi. Toʻliq yoki 2–12 qismga boʻlib.'],
  ['Arizalar', 'Savol qoldirgan va toʻlovni tashlab ketganlar taxtasi, qoʻngʻiroq sanasi bilan.'],
  ['Sayt', 'Boʻlimlarni almashtirib, oʻz rasmingiz va rangingiz bilan yigʻasiz.'],
  ['Oʻquvchilar', 'Kim oʻqiyapti, kim toʻxtab qolgan: roʻyxatdan koʻrinadi, xabar ham shu yerdan ketadi.'],
  ['Jamoa', 'Yordamchi ustozga faqat tekshirishni, menejerga faqat sotuvni ochasiz.'],
  ['Sertifikat', 'Kurs tugaganda oʻzi beriladi, havolasi orqali haqiqiyligi tekshiriladi.'],
]

export default async function Home() {
  const [courses, host] = [await catalog({ limit: 6, sort: 'mashhur' }), (await headers()).get('host') ?? '']
  return <>
    <Header over />
    <main className="home">
      <SchoolMaker host={host} />

      <section className="page h-sec"><div className="h-head"><h2>Mavzuni ayting, AI dasturini yozadi</h2><p className="lead mute">Modul va darslar roʻyxati, keyin har darsning konspekti, testi va uy vazifasi. Hammasi qoralama: siz tuzatasiz, keyin oʻquvchiga chiqadi.</p></div><PlanDemo /></section>

      <section className="page h-sec red"><div className="h-head"><h2>Uy vazifasini qizil ruchka bilan tekshirasiz</h2><p className="lead mute">Matnning kerakli joyini belgilab, izoh yozasiz. Baho siz qoʻygan mezonlardan yigʻiladi. Oʻquvchi tuzatib qayta yuborsa, ikkala nusxa ham saqlanadi.</p></div>
        <div className="marked"><div><p className="written">Yesterday I <mark data-n="1">go</mark> to the market with my mother. We bought apples and <mark data-n="2">a bread</mark>. <mark className="yaxshi" data-n="3">The seller gave us one apple for free because it was my birthday.</mark></p></div>
          <div className="stack"><ol className="mnotes"><li><span>Kecha boʻlgan ish: <b>went</b></span></li><li><span>Bread sanalmaydi, “some bread” deng</span></li><li className="yaxshi"><span>Zoʻr, sababini ham aytibsiz</span></li></ol><p className="pts num"><b>17</b> / 20</p></div></div></section>

      <section className="h-dark"><div className="page h-sec"><div className="h-head"><h2>Ustozning bir kuni, bitta joyda</h2><p className="lead">Suhbat, toʻlov, jonli dars va hisob uchun beshta dastur ochib yurmaysiz.</p></div><DayDemo /></div></section>

      <section className="page h-sec"><div className="h-head"><h2>Maktab ichida nima bor</h2></div><dl className="inside">{INSIDE.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl></section>

      {courses.length > 0 && <section className="page h-sec"><div className="h-head row between"><h2>Hozir sotuvda</h2><Link href="/kurslar" className="link">Hamma kurslar</Link></div><div className="courses books">{courses.map(c => <CourseCard key={c.id} c={c} />)}</div></section>}

      <section className="page h-sec split"><h2>Koʻp soʻraladi</h2>
        <div className="faq">
          <details><summary>Toʻlov oʻtganini kim tekshiradi?</summary><p>Siz. Chek rasmi dalil emas, shuning uchun tasdiqlashdan oldin bank ilovangizda pul tushganini koʻring. Pul kelmagan boʻlsa, chekni sababi bilan rad etasiz.</p></details>
          <details><summary>Boʻlib toʻlagan oʻquvchi keyingisini bermasa-chi?</summary><p>Muddat tugagan kuni darslar oʻzi yopiladi, natijalari saqlanib turadi. Uch kun oldin eslatma boradi, siz ham bir tugma bilan eslatasiz.</p></details>
          <details><summary>Karta raqamimni hamma koʻradimi?</summary><p>Yoʻq. Uni faqat hisobiga kirgan va kursni olmoqchi boʻlgan oʻquvchi toʻlov sahifasida koʻradi.</p></details>
          <details><summary>AI yozganini oʻquvchi koʻradimi?</summary><p>Siz darsni ochib, saqlamaguningizcha kursni sotuvga chiqarib boʻlmaydi. Oʻquvchiga faqat koʻrib chiqqaningiz boradi.</p></details>
          <details><summary>Videolarimni qayerga joylayman?</summary><p>Faylni toʻgʻridan-toʻgʻri darsga yuklang (500 MB gacha) yoki YouTube va Vimeo havolasini qoʻying. Yuklangan video faqat kursga yozilganlarga ochiladi.</p></details>
          <details><summary>Oldingi oʻquvchilarimni koʻchirsam boʻladimi?</summary><p>Ha. Exceldagi telefon va ismlarni nusxalab, kabinetga qoʻying. Hisobi borlarga kurs darhol, qolganlarga shu raqam bilan roʻyxatdan oʻtganda ochiladi.</p></details>
        </div></section>
      <Closing />
    </main>
    <Footer />
  </>
}
