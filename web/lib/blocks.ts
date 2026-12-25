import { UserError } from './errors.ts'

export type Block =
  | { type: 'heading'; text: string }
  | { type: 'text'; text: string }
  | { type: 'video'; url: string; chapters?: string }
  | { type: 'audio' | 'image'; url: string }
  | { type: 'file' | 'button'; url: string; text: string }
  | { type: 'note'; tone: Tone; text: string }
  | { type: 'fold'; text: string; body: string }
  | { type: 'cards'; rows: Pair[] }
  | { type: 'table'; rows: string[][] }
export type Tone = 'muhim' | 'maslahat' | 'xato'
export type Pair = { a: string; b: string }
export const TONES: Record<Tone, string> = { muhim: 'Muhim', maslahat: 'Maslahat', xato: 'Koʻp uchraydigan xato' }

export const BLOCKS: Record<Block['type'], string> = {
  heading: 'Sarlavha', text: 'Matn', video: 'Video', audio: 'Audio', image: 'Rasm', file: 'Fayl', button: 'Tugma',
  note: 'Eslatma', fold: 'Ochiladigan', cards: 'Kartochkalar', table: 'Jadval',
}

export const FILE_URL = /^\/f\/([0-9a-f-]{36})$/

function link(value: unknown) {
  const url = typeof value === 'string' ? value.trim().slice(0, 500) : ''
  if (FILE_URL.test(url)) return url
  if (URL.canParse(url) && new URL(url).protocol === 'https:') return url
  throw new UserError('Blokka fayl yuklang yoki https:// bilan boshlanadigan havola qoʻying.')
}

const cell = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 300) : '')

/** "12:30 Mavzu" yoki "1:02:03 Mavzu" qatorlaridan bo'limlar. Boshqa qatorlar tashlab ketiladi. */
export function parseChapters(text: string): { at: number; text: string }[] {
  return text.split('\n').flatMap(line => {
    const m = line.trim().match(/^(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)\s+[–—-]?\s*(.+)$/)
    return m ? [{ at: Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]), text: m[4].slice(0, 120) }] : []
  }).sort((a, b) => a.at - b.at)
}
export const clock = (sec: number) => {
  const s = Math.max(0, Math.floor(sec)), h = Math.floor(s / 3600), two = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`
}

export function cleanBlocks(input: unknown): Block[] {
  if (!Array.isArray(input) || input.length > 80) throw new UserError('Darsda koʻpi bilan 80 ta blok boʻladi.')
  return input.flatMap((b): Block[] => {
    const text = typeof b?.text === 'string' ? b.text.trim() : ''
    switch (b?.type) {
      case 'heading': return text ? [{ type: 'heading', text: text.slice(0, 200) }] : []
      case 'text': return text ? [{ type: 'text', text: text.slice(0, 20_000) }] : []
      case 'video': {
        const chapters = String(b.chapters ?? '').trim().slice(0, 4000)
        return [{ type: 'video', url: link(b.url), ...(parseChapters(chapters).length ? { chapters } : {}) }]
      }
      case 'audio': case 'image': return [{ type: b.type, url: link(b.url) }]
      case 'note': return text ? [{ type: 'note', tone: Object.hasOwn(TONES, b.tone) ? b.tone : 'muhim', text: text.slice(0, 5000) }] : []
      case 'fold': {
        const body = typeof b.body === 'string' ? b.body.trim().slice(0, 10_000) : ''
        return text && body ? [{ type: 'fold', text: text.slice(0, 200), body }] : []
      }
      case 'cards': {
        const rows = (Array.isArray(b.rows) ? b.rows.slice(0, 100) : []).map((r: any) => ({ a: cell(r?.a), b: cell(r?.b) })).filter((r: Pair) => r.a && r.b)
        return rows.length ? [{ type: 'cards', rows }] : []
      }
      case 'table': {
        const raw = (Array.isArray(b.rows) ? b.rows.slice(0, 60) : []).filter(Array.isArray) as unknown[][]
        const width = Math.min(8, Math.max(0, ...raw.map(r => r.length)))
        const rows = raw.map(r => Array.from({ length: width }, (_, i) => cell(r[i]))).filter(r => r.some(Boolean))
        return rows.length ? [{ type: 'table', rows }] : []
      }
      case 'file': case 'button': return [{ type: b.type, url: link(b.url), text: text.slice(0, 100) || 'Ochish' }]
      default: throw new UserError('Nomaʼlum blok turi.')
    }
  })
}

/** YouTube va Vimeo havolasi uchun pleyer manzili; boshqa havolalar uchun null. */
export function embedUrl(url: string): string | null {
  if (!URL.canParse(url)) return null
  const u = new URL(url)
  const host = u.hostname.replace(/^(www|m)\./, '')
  let id: string | null | undefined
  if (host === 'youtu.be') id = u.pathname.slice(1)
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com')
    id = u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1]
  else if (host === 'vimeo.com') {
    const v = u.pathname.match(/^\/(\d+)/)?.[1]
    return v ? `https://player.vimeo.com/video/${v}` : null
  }
  return id && /^[\w-]{11}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}?rel=0&enablejsapi=1` : null
}
