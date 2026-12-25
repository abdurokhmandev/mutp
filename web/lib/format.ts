export const som = (n: number) => (n === 0 ? 'Bepul' : `${n.toLocaleString('en-US').replaceAll(',', ' ')} soʻm`)

/** 90 123 45 67, +998901234567 va shunga o'xshashlar: 998901234567 yoki null */
export function parsePhone(input: string): string | null {
  const d = input.replace(/\D/g, '')
  const full = d.length === 9 ? `998${d}` : d
  return /^998\d{9}$/.test(full) ? full : null
}
export const showPhone = (p: string) => p.replace(/^998(\d{2})(\d{3})(\d{2})(\d{2})$/, '+998 $1 $2 $3 $4')
export const showCard = (c: string) => c.replace(/(\d{4})(?=\d)/g, '$1 ')

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr']
/** Server qayerda bo'lsa ham Toshkent vaqti (UTC+5, yozgi vaqt yo'q). */
export const tashkent = (d: Date) => new Date(d.getTime() + 5 * 3600_000)
export function day(d: Date) {
  const t = tashkent(d)
  return `${t.getUTCDate()}-${MONTHS[t.getUTCMonth()]}`
}
export const dayYear = (d: Date) => `${day(d)}, ${tashkent(d).getUTCFullYear()}`
/** Yaqin vaqt so'z bilan, eskisi sana bilan. */
export function ago(d: Date, now = new Date()) {
  const min = Math.floor((now.getTime() - d.getTime()) / 60_000)
  if (min < 1) return 'hozirgina'
  if (min < 60) return `${min} daqiqa oldin`
  const days = Math.round((Date.parse(tashkent(now).toISOString().slice(0, 10)) - Date.parse(tashkent(d).toISOString().slice(0, 10))) / 86400_000)
  return days === 0 ? `bugun ${time(d)}` : days === 1 ? `kecha ${time(d)}` : days < 7 ? `${days} kun oldin` : day(d)
}
export const time = (d: Date) => tashkent(d).toISOString().slice(11, 16)

const CYR: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
  п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 's', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu',
  я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h',
}
export const slugify = (s: string) =>
  s.toLowerCase().replace(/[а-яёўқғҳ]/g, c => CYR[c] ?? '').normalize('NFKD').replace(/[’‘ʻʼ'`\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '')

const RESERVED = new Set(['admin', 'api', 'ustoz', 'ustozxona', 'kirish', 'yordam', 'support', 'new'])
export const isHandle = (h: string) => /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/.test(h) && !/^\d+$/.test(h) && !RESERVED.has(h)
