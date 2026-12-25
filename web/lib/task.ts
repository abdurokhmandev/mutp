import { cleanBlocks, type Block } from './blocks.ts'
import { UserError } from './errors.ts'
import { newId } from './quiz.ts'

export const WAYS = { text: 'Matn', files: 'Fayl va rasm', voice: 'Ovoz yozish', link: 'Havola' } as const
export type Way = keyof typeof WAYS
/** Dars qachon tugagan hisoblanadi. */
export const GATES = { accepted: 'Ish qabul qilinganda', sent: 'Ish yuborilganda', none: 'Vazifa ixtiyoriy' } as const
export type Gate = keyof typeof GATES

export type Criterion = { id: string; text: string; points: number }
export type Attach = { id: string; name: string; mime: string; size: number }
/** Ustoz o'quvchi matnining bir bo'lagini belgilab yozgan izohi. */
export type Mark = { from: number; to: number; tone: 'xato' | 'yaxshi'; text: string }
export type Task = { brief: Block[]; criteria: Criterion[]; ways: Way[]; dueDays: number | null; late: boolean; gate: Gate; sample: Block[]
  /** Muddat birinchi marta qo'yilgan payt: undan oldin yozilgan o'quvchi darrov kechikkan bo'lib qolmaydi. */
  since?: string | null }
export type WorkInput = { text?: unknown; link?: unknown; files?: unknown }

export const MAX_FILES = 10
export const maxPoints = (c: Criterion[]) => c.reduce((n, x) => n + x.points, 0)
export const newTask = (): Task => ({ brief: [], criteria: [{ id: newId(), text: 'Umumiy baho', points: 10 }], ways: ['text', 'files', 'voice'], dueDays: null, late: true, gate: 'accepted', sample: [] })

const int = (v: unknown, lo: number, hi: number) => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : null)

export function cleanTask(input: unknown, before: Task | null = null, now = new Date()): Task | null {
  if (!input || typeof input !== 'object') return null
  const t = input as Record<string, unknown>
  const brief = cleanBlocks(t.brief ?? [])
  if (!brief.length) throw new UserError('Uy vazifasi shartini yozing yoki vazifani olib tashlang.')
  const used = new Set<string>()
  const criteria = (Array.isArray(t.criteria) ? t.criteria.slice(0, 12) : []).flatMap((c): Criterion[] => {
    const text = String(c?.text ?? '').trim().slice(0, 200)
    if (!text) return []
    const points = int(c?.points, 1, 100)
    if (!points) throw new UserError(`“${text}” mezoniga 1 dan 100 gacha ball qoʻying.`)
    const id = typeof c.id === 'string' && /^[a-z0-9]{8}$/.test(c.id) && !used.has(c.id) ? c.id : newId()
    used.add(id)
    return [{ id, text, points }]
  })
  if (!criteria.length) throw new UserError('Uy vazifasiga kamida bitta baholash mezonini yozing.')
  const ways = (Object.keys(WAYS) as Way[]).filter(w => Array.isArray(t.ways) && t.ways.includes(w))
  if (!ways.length) throw new UserError('Oʻquvchi ishni nima koʻrinishda topshirishini belgilang.')
  if (t.dueDays !== null && t.dueDays !== undefined && int(t.dueDays, 0, 365) === null) throw new UserError('Vazifa muddati 0 dan 365 kungacha boʻladi.')
  const dueDays = int(t.dueDays, 0, 365)
  return {
    brief, criteria, ways, dueDays, late: t.late !== false, since: dueDays === null ? null : before && before.dueDays !== null ? before.since ?? null : now.toISOString(),
    gate: Object.hasOwn(GATES, String(t.gate)) ? (t.gate as Gate) : 'accepted', sample: cleanBlocks(t.sample ?? []),
  }
}

/** Belgilar matn ichida, tartibli va ustma-ust tushmagan bo'lishi kerak. */
export function cleanMarks(input: unknown, length: number): Mark[] {
  if (!Array.isArray(input)) return []
  let end = 0
  return input.slice(0, 200)
    .map((m): Mark => ({ from: Number(m?.from), to: Number(m?.to), tone: m?.tone === 'yaxshi' ? 'yaxshi' : 'xato', text: String(m?.text ?? '').trim().slice(0, 500) }))
    .filter(m => Number.isInteger(m.from) && Number.isInteger(m.to) && m.from >= 0 && m.to > m.from && m.to <= length)
    .sort((a, b) => a.from - b.from)
    .filter(m => { if (m.from < end) return false; end = m.to; return true })
}

const DAY = 86400_000
/** Muddat Toshkent bo'yicha o'sha kunning oxirigacha. */
export function dueAt(task: Pick<Task, 'dueDays' | 'since'>, opened: Date | null, override: Date | null = null) {
  if (override) return override
  if (task.dueDays === null || !opened) return null
  const from = Math.max(opened.getTime(), task.since ? Date.parse(task.since) : 0)
  const at = new Date(from + task.dueDays * DAY + 5 * 3600_000)
  return endOfDay(at.toISOString().slice(0, 10))
}
export const endOfDay = (isoDay: string) => new Date(`${isoDay}T23:59:59+05:00`)

export const isAudio = (f: Pick<Attach, 'mime'>) => f.mime.startsWith('audio/')
export const wordsIn = (text: string) => text.trim().split(/\s+/).filter(Boolean).length
