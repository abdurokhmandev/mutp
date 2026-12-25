import { embedUrl } from './blocks.ts'
import { UserError } from './errors.ts'
import { slugify } from './format.ts'

/** Ustoz o'zi yig'adigan maktab sayti: mavzu, sahifalar va ulardagi bo'limlar. */
export type Item = { title: string; text: string; image?: string }
export type Section = { id: string; kind: Kind; hidden?: boolean } & Record<string, unknown>
export type Page = { slug: string; title: string; sections: Section[] }
export type Theme = { font: keyof typeof FONTS; shape: keyof typeof SHAPES; tone: keyof typeof TONES }
export type Site = { theme: Theme; pages: Page[] }

export const FONTS = { geologica: 'Geologica', golos: 'Golos', unbounded: 'Unbounded', literata: 'Literata' } as const
export const SHAPES = { sharp: 'Tekis', soft: 'Yumshoq', round: 'Dumaloq' } as const
export const TONES = { light: 'Oq', tint: 'Rangdor', dark: 'Tungi' } as const

type Field =
  | { key: string; label: string; type: 'text' | 'long' | 'url' | 'video'; max: number; hint?: string }
  | { key: string; label: string; type: 'image' | 'images' | 'courses'; hint?: string }
  | { key: string; label: string; type: 'choice'; options: Record<string, string> }
  | { key: string; label: string; type: 'items'; names: [string, string]; image?: boolean; max: number }
type Def = { name: string; about: string; fields: Field[]; fresh: Record<string, unknown> }

const title = (hint?: string): Field => ({ key: 'title', label: 'Sarlavha', type: 'text', max: 120, hint })
/** Har bir bo'limning maydonlari. Tahrirlagich ham, tekshiruv ham shu ro'yxatdan ishlaydi. */
export const KINDS = {
  hero: { name: 'Muqova', about: 'Sahifa boshi: nom, bir gap va tugma', fresh: { title: 'Maktabimizga xush kelibsiz', text: '', button: 'Kurslarni koʻrish', link: '', media: 'silk', align: 'left' }, fields: [
    title(), { key: 'text', label: 'Matn', type: 'long', max: 300 }, { key: 'button', label: 'Tugma yozuvi', type: 'text', max: 40, hint: 'Boʻsh qoldirsangiz, tugma chiqmaydi' },
    { key: 'link', label: 'Tugma havolasi', type: 'url', max: 300, hint: 'Boʻsh boʻlsa, kurslar boʻlimiga tushadi' },
    { key: 'media', label: 'Orqa fon', type: 'choice', options: { silk: '3D mato', image: 'Rasm', plain: 'Sokin rang' } }, { key: 'image', label: 'Rasm', type: 'image' },
    { key: 'align', label: 'Joylashuvi', type: 'choice', options: { left: 'Chapda', center: 'Oʻrtada' } }] },
  courses: { name: 'Kurslar', about: 'Kurslaringiz, tartibini oʻzingiz belgilaysiz', fresh: { title: 'Kurslar', layout: 'cards', ids: [] }, fields: [
    title(), { key: 'layout', label: 'Koʻrinishi', type: 'choice', options: { cards: 'Kartochka', big: 'Katta', list: 'Roʻyxat' } }, { key: 'ids', label: 'Qaysi kurslar', type: 'courses' }] },
  text: { name: 'Matn va rasm', about: 'Oʻzingiz yoki usulingiz haqida', fresh: { title: 'Biz haqimizda', text: 'Bu yerga matn yozing.', image: '', side: 'right' }, fields: [
    title(), { key: 'text', label: 'Matn', type: 'long', max: 4000 }, { key: 'image', label: 'Rasm', type: 'image' }, { key: 'side', label: 'Rasm tomoni', type: 'choice', options: { left: 'Chapda', right: 'Oʻngda' } }] },
  points: { name: 'Afzalliklar', about: 'Nega aynan siz: qisqa bandlar', fresh: { title: 'Nega biz bilan', items: [{ title: 'Birinchi sabab', text: 'Qisqa tushuntirish' }, { title: 'Ikkinchi sabab', text: 'Qisqa tushuntirish' }, { title: 'Uchinchi sabab', text: 'Qisqa tushuntirish' }] }, fields: [
    title(), { key: 'items', label: 'Bandlar', type: 'items', names: ['Nomi', 'Izoh'], max: 12 }] },
  numbers: { name: 'Raqamlar', about: 'Tajriba, bitiruvchilar, natijalar', fresh: { title: '', items: [{ title: '5 yil', text: 'dars beraman' }, { title: '120', text: 'bitiruvchi' }] }, fields: [
    title('Ixtiyoriy'), { key: 'items', label: 'Raqamlar', type: 'items', names: ['Raqam', 'Nimaligi'], max: 6 }] },
  people: { name: 'Ustozlar', about: 'Jamoa aʼzolari rasmi bilan', fresh: { title: 'Ustozlar', items: [{ title: 'Ism familiya', text: 'Fani va tajribasi', image: '' }] }, fields: [
    title(), { key: 'items', label: 'Ustozlar', type: 'items', names: ['Ism', 'Tanishtiruv'], image: true, max: 20 }] },
  gallery: { name: 'Rasmlar', about: 'Darslar, natijalar, sertifikatlar', fresh: { title: 'Darslarimizdan', images: [] }, fields: [title(), { key: 'images', label: 'Rasmlar', type: 'images' }] },
  video: { name: 'Video', about: 'YouTube yoki Vimeo havolasi', fresh: { title: 'Tanishuv videosi', url: '' }, fields: [title(), { key: 'url', label: 'Video havolasi', type: 'video', max: 300, hint: 'YouTube yoki Vimeo' }] },
  reviews: { name: 'Sharhlar', about: 'Oʻquvchilar yozgan haqiqiy sharhlar', fresh: { title: 'Oʻquvchilar fikri' }, fields: [title()] },
  faq: { name: 'Savol-javob', about: 'Koʻp soʻraladigan savollar', fresh: { title: 'Koʻp soʻraladigan savollar', items: [{ title: 'Savol?', text: 'Javob.' }] }, fields: [title(), { key: 'items', label: 'Savollar', type: 'items', names: ['Savol', 'Javob'], max: 20 }] },
  banner: { name: 'Chaqiriq', about: 'Rangli maydonda bitta tugma', fresh: { title: 'Bugun boshlang', text: '', button: 'Kurslarni koʻrish', link: '' }, fields: [
    title(), { key: 'text', label: 'Matn', type: 'long', max: 300 }, { key: 'button', label: 'Tugma yozuvi', type: 'text', max: 40 }, { key: 'link', label: 'Tugma havolasi', type: 'url', max: 300, hint: 'Boʻsh boʻlsa, kurslar boʻlimiga tushadi' }] },
  contacts: { name: 'Aloqa', about: 'Telefon, manzil, ijtimoiy tarmoqlar', fresh: { title: 'Aloqa', phone: '', telegram: '', instagram: '', youtube: '', address: '', hours: '' }, fields: [
    title(), { key: 'phone', label: 'Telefon', type: 'text', max: 40 }, { key: 'telegram', label: 'Telegram', type: 'text', max: 60, hint: '@nom' }, { key: 'instagram', label: 'Instagram', type: 'text', max: 60, hint: '@nom' },
    { key: 'youtube', label: 'YouTube havolasi', type: 'url', max: 200 }, { key: 'address', label: 'Manzil', type: 'text', max: 200 }, { key: 'hours', label: 'Ish vaqti', type: 'text', max: 100 }] },
} satisfies Record<string, Def>
export type Kind = keyof typeof KINDS
export const defOf = (k: Kind): Def => KINDS[k]

export const newId = () => Math.random().toString(36).slice(2, 10)
export const fresh = (kind: Kind, over: Record<string, unknown> = {}): Section => ({ ...structuredClone(defOf(kind).fresh), ...over, id: newId(), kind })

type About = { name: string; headline: string; about: string; telegram: string }
export const PRESETS = {
  full: { name: 'Toʻliq maktab', about: 'Muqova, kurslar, siz haqingizda, sharhlar, savollar, aloqa' },
  sale: { name: 'Sotuv sahifasi', about: 'Bitta kursni sotishga: foyda, raqamlar, sharh, chaqiriq' },
  card: { name: 'Vizitka', about: 'Qisqa: muqova, kurslar va aloqa' },
} as const
export function preset(key: keyof typeof PRESETS, s: About): Section[] {
  // Barqaror id: server va brauzer bir xil chizadi
  let n = 0
  const add = (kind: Kind, over: Record<string, unknown> = {}): Section => ({ ...fresh(kind, over), id: `${key}${n++}` })
  const hero = add('hero', { title: s.name, text: s.headline })
  const about = s.about ? [add('text', { title: 'Maktab haqida', text: s.about })] : []
  const contacts = add('contacts', { telegram: s.telegram })
  if (key === 'card') return [hero, add('courses'), contacts]
  if (key === 'sale') return [{ ...hero, align: 'center' }, add('points'), add('numbers'), add('courses', { title: 'Kursni tanlang', layout: 'big' }), add('reviews'), add('faq'), add('banner')]
  return [hero, add('courses'), ...about, add('reviews'), ...(s.telegram ? [contacts] : [])]
}
export const DEFAULT_THEME: Theme = { font: 'geologica', shape: 'soft', tone: 'light' }
export const siteOf = (s: About & { site: Site | null }): Site => s.site ?? { theme: DEFAULT_THEME, pages: [{ slug: '', title: 'Bosh sahifa', sections: preset('full', s) }] }

const UUID = /^[0-9a-f-]{36}$/
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const pick = <T extends object>(o: T, v: unknown, or: keyof T) => (typeof v === 'string' && Object.hasOwn(o, v) ? v : or) as keyof T
const image = (v: unknown) => (typeof v === 'string' && UUID.test(v) ? v : '')
/** Sayt ichidagi yo'l, sahifadagi bo'lim yoki https havola. Boshqasi (masalan javascript:) o'tmaydi. */
export function safeLink(v: unknown, max = 300) {
  const url = str(v, max)
  if (!url || /^#[\w-]{1,40}$/.test(url) || /^\/(?![/\\])[^\s\\]*$/.test(url)) return url
  if (URL.canParse(url) && new URL(url).protocol === 'https:') return url
  throw new UserError(`“${url.slice(0, 40)}” havolasi https:// bilan boshlansin.`)
}

function cleanSection(raw: unknown): Section {
  const s = (raw ?? {}) as Record<string, unknown>
  if (typeof s.kind !== 'string' || !Object.hasOwn(KINDS, s.kind)) throw new UserError('Nomaʼlum boʻlim turi.')
  const kind = s.kind as Kind, out: Section = { id: /^\w{1,16}$/.test(String(s.id)) ? String(s.id) : newId(), kind }
  if (s.hidden === true) out.hidden = true
  for (const f of defOf(kind).fields) {
    const v = s[f.key]
    if (f.type === 'text' || f.type === 'long') out[f.key] = str(v, f.max)
    else if (f.type === 'url') out[f.key] = safeLink(v, f.max)
    else if (f.type === 'video') {
      out[f.key] = str(v, f.max)
      if (out[f.key] && !embedUrl(out[f.key] as string)) throw new UserError('Video uchun YouTube yoki Vimeo havolasini qoʻying.')
    } else if (f.type === 'image') out[f.key] = image(v)
    else if (f.type === 'images') out[f.key] = (Array.isArray(v) ? v : []).map(image).filter(Boolean).slice(0, 24)
    else if (f.type === 'courses') out[f.key] = [...new Set((Array.isArray(v) ? v : []).filter(Number.isInteger))].slice(0, 100)
    else if (f.type === 'choice') out[f.key] = pick(f.options, v, defOf(kind).fresh[f.key] as string)
    else if (f.type === 'items') out[f.key] = (Array.isArray(v) ? v : []).slice(0, f.max).map(x => ({ title: str(x?.title, 160), text: str(x?.text, 1500), ...(f.image ? { image: image(x?.image) } : {}) })).filter(x => x.title || x.text)
  }
  return out
}
export function cleanSite(raw: unknown): Site {
  const r = (raw ?? {}) as { theme?: Record<string, unknown>; pages?: unknown }
  if (!Array.isArray(r.pages) || !r.pages.length || r.pages.length > 8) throw new UserError('Saytda 1 tadan 8 tagacha sahifa boʻladi.')
  const seen = new Set<string>()
  const pages = r.pages.map((p, i): Page => {
    const name = str(p?.title, 40)
    if (!name) throw new UserError('Har bir sahifaga nom bering.')
    let slug = i ? slugify(str(p?.slug, 40) || name) || `sahifa-${i + 1}` : ''
    while (seen.has(slug)) slug = `${slug.slice(0, 36)}-${i + 1}`
    seen.add(slug)
    if (!Array.isArray(p?.sections) || p.sections.length > 30) throw new UserError('Bitta sahifada 30 tagacha boʻlim boʻladi.')
    return { slug, title: name, sections: p.sections.map(cleanSection) }
  })
  return { theme: { font: pick(FONTS, r.theme?.font, 'geologica'), shape: pick(SHAPES, r.theme?.shape, 'soft'), tone: pick(TONES, r.theme?.tone, 'light') }, pages }
}

/** Maktab qoidalari: nimasi yoqiq, sertifikat matni, yangi o'quvchiga salom. */
export type Rules = { catalog: boolean; questions: boolean; reviews: boolean; chat: boolean; leads: boolean; welcome: string; certText: string; certSigner: string; certRole: string }
export const DEFAULT_RULES: Rules = { catalog: true, questions: true, reviews: true, chat: true, leads: true, welcome: '', certText: '', certSigner: '', certRole: '' }
export const rulesOf = (s: { rules: Partial<Rules> }): Rules => ({ ...DEFAULT_RULES, ...s.rules })
