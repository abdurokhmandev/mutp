import { cleanSite, fresh } from '../lib/site.ts'

/** Namuna maktabning muharrirda yig'ilgan sayti. */
export const demoSite = cleanSite({
  theme: { font: 'geologica', shape: 'round', tone: 'tint' },
  pages: [
    { slug: '', title: 'Bosh sahifa', sections: [
      fresh('hero', { title: 'Inglizcha gapirishdan qoʻrqmang', text: 'Qoida oʻzbekcha tushuntiriladi, keyin darrov oʻzingiz gap tuzasiz.' }),
      fresh('points', { title: 'Darslar qanday oʻtadi', items: [
        { title: 'Avval misol', text: 'Qoida quruq yodlanmaydi: uni jonli gaplarda koʻrasiz.' }, { title: 'Keyin mashq', text: 'Har darsdan soʻng qisqa test bor, xatoingiz oʻsha zahoti koʻrinadi.' }, { title: 'Yozma ish', text: 'Matningizni ustoz oʻqib, izoh yozib qaytaradi.' }] }),
      fresh('courses', { title: 'Kurslar' }), fresh('reviews'),
      fresh('faq', { items: [{ title: 'Darslarni qachon koʻraman?', text: 'Istalgan vaqtda. Darslar yozib olingan, toʻxtagan joyingizdan davom etasiz.' }, { title: 'Umuman bilmasam ham boʻladimi?', text: 'Ha. “Grammatika asoslari” noldan boshlanadi.' }, { title: 'Pulni qanday toʻlayman?', text: 'Kursni tanlab, kartaga oʻtkazasiz va chekni yuklaysiz. Ustoz tasdiqlagach, kurs ochiladi.' }] }),
      fresh('banner', { title: 'Birinchi darsni bepul koʻring', text: 'Yoqsa, davom etasiz.', button: 'Kursni ochish', link: '/k/grammatika-asoslari' }),
    ] },
    { slug: 'ustoz-haqida', title: 'Ustoz haqida', sections: [
      fresh('hero', { title: 'Dilnoza Rahimova', text: 'Ingliz tili ustozi', media: 'plain', button: '' }),
      fresh('text', { title: 'Usulim', text: 'Darslarda avval qoida misolda koʻrsatiladi, keyin oʻzingiz gap tuzasiz.\n\nHar bir modul oxirida yozma ish bor, uni oʻzim oʻqib, izoh yozaman.' }),
      fresh('contacts', { telegram: 'dilnoza_english' }),
    ] },
  ],
})
