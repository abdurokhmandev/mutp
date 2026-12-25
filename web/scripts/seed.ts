// Lokal ko'rish uchun namuna ma'lumot. Haqiqiy bazada ishlamaydi.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { deflateSync } from 'node:zlib'
import { and, eq } from 'drizzle-orm'
import { hashPassword } from '../lib/core/account.ts'
import { placeOrder, reviewOrder, saveTariffs } from '../lib/core/commerce.ts'
import { completeLesson } from '../lib/core/learning.ts'
import { getDb } from '../lib/db.ts'
import type { Block } from '../lib/blocks.ts'
import { cleanQuestions } from '../lib/quiz.ts'
import { cleanTask } from '../lib/task.ts'
import * as t from '../lib/schema.ts'
import { history } from './seed-history.ts'
import { live } from './seed-live.ts'
import { demoSite } from './seed-site.ts'

if (process.env.DATABASE_URL || process.env.NODE_ENV === 'production') { console.error('Namuna faqat lokal bazaga yoziladi.'); process.exit(1) }

/** Hamma namuna hisoblar paroli */
const PASSWORD = 'namuna-2026'
const db = await getDb()
const passwordHash = await hashPassword(PASSWORD)
if ((await db.select().from(t.users).limit(1)).length) {
  // Eski namuna bazaga faqat yetishmayotgan tarix qo'shiladi, qolganiga tegilmaydi
  const [old] = await db.select({ course: t.courses }).from(t.courses).innerJoin(t.schools, eq(t.schools.id, t.courses.schoolId)).where(and(eq(t.schools.handle, 'dilnoza-english'), eq(t.courses.slug, 'grammatika-asoslari')))
  if (!old) { console.error('Baza boʻsh emas, namuna qoʻshilmadi.'); process.exit(1) }
  if (!(await db.select().from(t.promos).where(eq(t.promos.schoolId, old.course.schoolId))).length) { await history(db, old.course, passwordHash); console.log('Sotuv tarixi qoʻshildi.') }
  if (!(await db.select().from(t.chats).where(eq(t.chats.schoolId, old.course.schoolId))).length) { await live(db, old.course); console.log('Suhbat, jonli dars, boʻlib toʻlash va arizalar qoʻshildi.') }
  process.exit(0)
}
const person = async (phone: string, name: string, role: 'student' | 'teacher' | 'admin' = 'student') =>
  (await db.insert(t.users).values({ phone: `998${phone}`, name, role, passwordHash, phoneVerified: true }).returning())[0]

await person('900000000', 'Administrator', 'admin')
const dilnoza = await person('900000001', 'Dilnoza Rahimova', 'teacher')
const sardor = await person('900000002', 'Sardor Yoʻldoshev', 'teacher')
const nilufar = await person('900000003', 'Nilufar Asqarova', 'teacher')
const madina = await person('900000011', 'Madina Karimova')
const jasur = await person('900000012', 'Jasur Toshmatov')
const zilola = await person('900000013', 'Zilola Ergasheva')

const school = async (v: typeof t.schools.$inferInsert) => (await db.insert(t.schools).values({ approved: true, cardNumber: '8600000000000000', cardHolder: 'NAMUNA KARTA', ...v }).returning())[0]
const english = await school({ ownerId: dilnoza.id, handle: 'dilnoza-english', name: 'Dilnoza English', palette: 'anor', headline: 'Ingliz tilini noldan gapirishgacha, oʻzbekcha tushuntirish bilan', about: 'Darslarda avval qoida misolda koʻrsatiladi, keyin oʻzingiz gap tuzasiz.\n\nHar bir modul oxirida yozma ish bor, uni oʻzim oʻqib, izoh yozaman.', telegram: 'dilnoza_english', site: demoSite })
const math = await school({ ownerId: sardor.id, handle: 'sardor-matematika', name: 'Sardor Matematika', palette: 'nil', headline: 'Abituriyentlar uchun algebra va geometriya' })
const sewing = await school({ ownerId: nilufar.id, handle: 'nilufar-tikuv', name: 'Nilufar tikuv maktabi', palette: 'firuza', headline: 'Bichishdan tayyor koʻylakkacha' })

type L = { title: string; blocks?: Block[]; questions?: unknown[]; freePreview?: boolean; passPercent?: number; minutes?: number; task?: unknown }
async function course(schoolId: number, v: Omit<typeof t.courses.$inferInsert, 'schoolId'>, tariffs: { name: string; price: number; oldPrice?: number; description?: string }[], mods: [string, L[]][]) {
  const [c] = await db.insert(t.courses).values({ schoolId, status: 'published', ...v }).returning()
  await saveTariffs(db, c.id, tariffs.map(x => ({ oldPrice: null, description: '', ...x })))
  const ids: number[] = []
  for (const [position, [title, ls]] of mods.entries()) {
    const [m] = await db.insert(t.modules).values({ courseId: c.id, title, position }).returning()
    for (const [k, l] of ls.entries()) ids.push((await db.insert(t.lessons).values({
      moduleId: m.id, position: k, title: l.title, blocks: l.blocks ?? [{ type: 'text', text: 'Bu namuna dars. Ustoz bu yerga video, matn yoki fayl joylaydi.' }],
      questions: cleanQuestions(l.questions ?? []), freePreview: l.freePreview ?? false, passPercent: l.passPercent ?? 70, minutes: l.minutes ?? 0, task: cleanTask(l.task),
    }).returning())[0].id)
  }
  return { c, ids, tariffs: await db.select().from(t.tariffs).where(eq(t.tariffs.courseId, c.id)).orderBy(t.tariffs.price) }
}

const grammar = await course(english.id, {
  slug: 'grammatika-asoslari', title: 'Grammatika asoslari', category: 'Tillar', level: 'Boshlangʻich', sequential: true,
  summary: 'Ingliz tilida toʻgʻri gap tuzishni oʻrganmoqchi boʻlganlar uchun. Zamonlar, artikllar va soʻz tartibi, har biri mashqi bilan.',
  description: 'Har bir dars 10–15 daqiqa. Avval qoida, keyin misol, oxirida qisqa test.\n\nYozma ishlarni ustoz oʻzi tekshiradi.',
  outcomes: ['Oʻn ikki zamonni bir-biridan ajratasiz', 'Savol va inkor gapni oʻylamasdan tuzasiz', 'a, an va the ni toʻgʻri ishlatasiz', 'Oʻzingiz haqingizda bir sahifa matn yozasiz'],
}, [
  { name: 'Mustaqil', price: 250_000, description: 'Barcha darslar va avtomatik testlar' },
  { name: 'Ustoz bilan', price: 450_000, oldPrice: 520_000, description: 'Yozma ishlarni ustoz tekshiradi va izoh yozadi' },
], [
  ['Hozirgi zamon', [
    { title: 'Present Simple: har kungi ishlar', freePreview: true, minutes: 12, blocks: [
      { type: 'text', text: 'Present Simple **odat** va **oʻzgarmas haqiqat** haqida gapirganda ishlatiladi: ertalab nima ichasiz, qayerda ishlaysiz, quyosh qayerdan chiqadi.' },
      { type: 'heading', text: 'Qoida' },
      { type: 'text', text: 'Feʼl deyarli oʻzgarmaydi. Faqat *he, she, it* bilan oxiriga **-s** qoʻshiladi:' },
      { type: 'text', text: '- I drink tea.\n- She drink**s** tea.\n- It rain**s** in spring.' },
      { type: 'table', rows: [['Kim', 'Feʼl', 'Misol'], ['I, you, we, they', 'work', 'They work here.'], ['he, she, it', 'work**s**', 'She works here.']] },
      { type: 'note', tone: 'xato', text: 'Savol va inkorda **-s** feʼldan *does* ga oʻtadi. Shuning uchun “She doesn’t drinks” emas, “She doesn’t drink” deymiz.' },
      { type: 'heading', text: 'Soʻzlarni yodlang' },
      { type: 'cards', rows: [{ a: 'to wake up', b: 'uygʻonmoq' }, { a: 'to have breakfast', b: 'nonushta qilmoq' }, { a: 'to go to work', b: 'ishga bormoq' }, { a: 'to come home', b: 'uyga qaytmoq' }, { a: 'to go to bed', b: 'uxlashga yotmoq' }] },
      { type: 'fold', text: 'Qachon -es qoʻshiladi?', body: 'Feʼl *-s, -sh, -ch, -x, -o* bilan tugasa:\n\n- go → go**es**\n- watch → watch**es**\n- wash → wash**es**' },
    ] },
    { title: 'Mashq: -s qoʻshiladimi?', minutes: 5, questions: [
      { kind: 'blank', text: 'My brother ___ in Samarkand, but my parents ___ in Tashkent.', options: [{ text: 'lives' }, { text: 'live' }] },
      { kind: 'single', text: 'Qaysi gap toʻgʻri?', why: 'Inkorda -s feʼldan does ga oʻtgan: doesn’t dan keyin feʼl oʻzgarmaydi.', options: [{ text: 'She doesn’t likes coffee.' }, { text: 'She doesn’t like coffee.', correct: true }, { text: 'She don’t like coffee.' }] },
      { kind: 'match', text: 'Gapni maʼnosi bilan moslang', options: [{ text: 'He works here.', pair: 'U shu yerda ishlaydi.' }, { text: 'He is working.', pair: 'U hozir ishlayapti.' }] },
      { kind: 'order', text: 'Soʻzlardan gap tuzing', options: [{ text: 'Does' }, { text: 'your sister' }, { text: 'speak' }, { text: 'English?' }] },
    ] },
    { title: 'Yozma ish: mening kunim', minutes: 20, blocks: [{ type: 'text', text: 'Oʻtgan ikki darsdagi qoidani endi oʻz hayotingiz haqida yozib sinaysiz. Avval kuningizni besh qismga boʻlib oling: uygʻonish, nonushta, ish yoki dars, kechqurun, uyqu.' }, { type: 'note', tone: 'maslahat', text: 'Yozib boʻlgach, har bir *he, she, it* dan keyingi feʼlga qarang: **-s** bormi?' }],
      task: { brief: [{ type: 'text', text: 'Odatdagi kuningiz haqida **Present Simple** da 7–10 gap yozing.\n\n1. Kamida uchta gap oilangizdagi boshqa odam haqida boʻlsin.\n2. Bitta savol va bitta inkor gap qoʻshing.\n3. Yozganingizni ovoz chiqarib oʻqib, ovozingizni ham yuboring.' }],
        criteria: [{ text: 'Shart toʻliq bajarilgan', points: 5 }, { text: 'Feʼl shakllari toʻgʻri', points: 5 }, { text: 'Talaffuz', points: 5 }], ways: ['text', 'files', 'voice'], dueDays: 5, late: true, gate: 'sent',
        sample: [{ type: 'text', text: 'I wake up at half past six. My sister wakes up at seven. She doesn’t have breakfast at home. Do you have breakfast every day? I do.' }] } },
  ]],
  ['Oʻtgan zamon', [{ title: 'Past Simple va notoʻgʻri feʼllar' }, { title: 'Was va were' }, { title: 'Savol va inkor' }]],
  ['Artikllar', [{ title: 'a yoki an' }, { title: 'the qachon kerak' }]],
])
await course(english.id, { slug: 'ielts-writing-task-2', title: 'IELTS Writing: Task 2', category: 'Imtihonga tayyorlov', level: 'Yuqori', summary: 'Inshoning tuzilishi, dalil keltirish va vaqtni taqsimlash.' },
  [{ name: 'Asosiy', price: 600_000 }], [['Tuzilma', [{ title: 'Savol turlari', freePreview: true }, { title: 'Kirish qismi' }, { title: 'Asosiy abzaslar' }]], ['Mashq', [{ title: 'Namuna insho tahlili' }]]])
await course(english.id, { slug: 'talaffuz-7-kunda', title: 'Talaffuz: 7 kunlik mashq', category: 'Tillar', level: 'Boshlangʻich', summary: 'Kuniga 10 daqiqa: th, w, v va urgʻu.' },
  [{ name: 'Bepul', price: 0 }], [['Bir hafta', [{ title: '1-kun: th tovushi', freePreview: true }, { title: '2-kun: w va v' }, { title: '3-kun: urgʻu' }]]])
await course(math.id, { slug: 'kvadrat-tenglamalar', title: 'Kvadrat tenglamalar', category: 'Matematika', level: 'Oʻrta', summary: 'Diskriminantdan Viyet teoremasigacha, DTM masalalari bilan.' },
  [{ name: 'Asosiy', price: 180_000 }], [['Nazariya', [{ title: 'Diskriminant', freePreview: true }, { title: 'Viyet teoremasi' }]], ['Masalalar', [{ title: 'DTM: 20 ta masala' }]]])
await course(math.id, { slug: 'planimetriya', title: 'Planimetriya noldan', category: 'Matematika', level: 'Boshlangʻich', summary: 'Uchburchak, toʻrtburchak va aylana.' },
  [{ name: 'Asosiy', price: 220_000 }], [['Uchburchak', [{ title: 'Burchaklar', freePreview: true }, { title: 'Oʻxshashlik' }]]])
await course(sewing.id, { slug: 'birinchi-koylak', title: 'Birinchi koʻylak: oʻlchovdan tikuvgacha', category: 'Hunar', level: 'Boshlangʻich', summary: 'Bitta koʻylakni boshidan oxirigacha birga tikamiz.' },
  [{ name: 'Asosiy', price: 350_000 }], [['Bichish', [{ title: 'Oʻlchov olish', freePreview: true }, { title: 'Andaza chizish' }]], ['Tikish', [{ title: 'Yelka va yon choklar' }, { title: 'Yeng oʻtqazish' }]]])

// Namuna chek: oddiy PNG
function png(w: number, h: number) {
  const crc = (b: Buffer) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 } return ~c >>> 0 }
  const chunk = (type: string, data: Buffer) => { const body = Buffer.concat([Buffer.from(type), data]); const out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4); return out }
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head.set([8, 2], 8)
  const px = Buffer.alloc(h * (1 + w * 3), 255)
  for (let y = 0; y < h; y++) { px[y * (1 + w * 3)] = 0; if (y < h / 5) px.fill(120, y * (1 + w * 3) + 1, (y + 1) * (1 + w * 3)); else if (y % 26 < 7) px.fill(205, y * (1 + w * 3) + 1 + Math.floor(w * 0.12) * 3, y * (1 + w * 3) + 1 + Math.floor(w * (0.5 + (y % 5) * 0.08)) * 3) }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(px)), chunk('IEND', Buffer.alloc(0))])
}
const dir = path.resolve(process.env.UPLOAD_DIR ?? '.data/files')
mkdirSync(dir, { recursive: true })
async function buy(user: t.User, item: typeof grammar, tariff = 0) {
  const img = png(240, 320)
  const [f] = await db.insert(t.files).values({ ownerId: user.id, access: 'receipt', name: 'chek.png', mime: 'image/png', size: img.length }).returning()
  writeFileSync(path.join(dir, f.id), img)
  await placeOrder(db, user, { courseId: item.c.id, tariffId: item.tariffs[tariff].id, receiptId: f.id })
}
await buy(jasur, grammar, 0)
const [first] = await db.select().from(t.orders)
await reviewOrder(db, english.id, first.id, true)
await completeLesson(db, jasur, grammar.ids[0])
await buy(madina, grammar, 1)
await buy(zilola, grammar, 0)
await history(db, grammar.c, passwordHash)
await live(db, grammar.c)
await db.delete(t.notifications)
console.log('Namuna tayyor. Ustoz: 90 000 00 01, oʻquvchi: 90 000 00 12, admin: 90 000 00 00. Parol: scripts/seed.ts ichida.')
process.exit(0)
