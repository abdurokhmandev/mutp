import { UserError } from './errors.ts'
import type { LongAnswer } from './schema.ts'

export const KINDS = {
  single: 'Bitta javob',
  multiple: 'Bir nechta javob',
  short: 'Qisqa javob',
  order: 'Tartiblash',
  match: 'Moslashtirish',
  blank: 'Boʻshliqni toʻldirish',
  long: 'Batafsil javob',
  file: 'Fayl topshirish',
} as const

export type Kind = keyof typeof KINDS
export type Option = { id: string; text: string; correct?: boolean; pair?: string }
export type Question = { id: string; kind: Kind; text: string; options: Option[]; why?: string }
/** Tizim tekshirmaydi, ustoz baholaydi. */
export const byTeacher = (k: Kind) => k === 'long' || k === 'file'
/** match: {variantId: juft}, order va multiple: id'lar, blank: matnlar, qolgani: matn yoki id */
export type Answer = string | string[] | Record<string, string>
export type Answers = Record<string, Answer>
export type PublicQuestion = { id: string; kind: Kind; text: string; options: { id: string; text: string }[]; pairs: string[]; blanks: number }

const ID = /^[a-z0-9]{8}$/
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => (b % 36).toString(36)).join('')

/** Katta-kichik harf, ortiqcha bo'shliq va turli apostroflar farq qilmaydi. */
export const norm = (value: unknown) =>
  String(value ?? '').toLowerCase().replace(/[’‘ʻʼ`´]/g, "'").replace(/\s+/g, ' ').trim()

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const blanksIn = (text: string) => text.match(/_{3,}/g)?.length ?? 0

export function cleanQuestions(input: unknown): Question[] {
  if (!Array.isArray(input) || input.length > 50) throw new UserError('Savollar koʻpi bilan 50 ta boʻladi.')
  const used = new Set<string>()
  const id = (v: unknown) => {
    const out = typeof v === 'string' && ID.test(v) && !used.has(v) ? v : newId()
    used.add(out)
    return out
  }
  return input.map((row, i) => {
    const n = i + 1
    const kind = row?.kind as Kind
    const text = str(row?.text, 4000)
    if (!Object.hasOwn(KINDS, kind) || !text) throw new UserError(`${n}-savol matnini yozing.`)
    const options: Option[] = kind === 'long' || kind === 'file' ? [] : (Array.isArray(row.options) ? row.options.slice(0, 12) : [])
      .map((o: any) => ({ id: id(o?.id), text: str(o?.text, 300), correct: o?.correct === true, pair: str(o?.pair, 300) }))
      .filter((o: Option) => o.text)
    const right = options.filter(o => o.correct).length
    if ((kind === 'single' || kind === 'multiple') && (options.length < 2 || !right))
      throw new UserError(`${n}-savolga kamida 2 ta variant yozing va toʻgʻrisini belgilang.`)
    if (kind === 'single' && right !== 1) throw new UserError(`${n}-savolda bitta toʻgʻri javob boʻlishi kerak.`)
    if (kind === 'short' && !options.length) throw new UserError(`${n}-savolga toʻgʻri javobni yozing.`)
    if (kind === 'order' && options.length < 2) throw new UserError(`${n}-savolga kamida 2 ta qator yozing.`)
    if (kind === 'match' && (options.length < 2 || options.some(o => !o.pair)))
      throw new UserError(`${n}-savolga kamida 2 ta toʻliq juft yozing.`)
    if (kind === 'blank' && (!options.length || blanksIn(text) !== options.length))
      throw new UserError(`${n}-savolda har bir ___ uchun bittadan javob yozing.`)
    const why = byTeacher(kind) ? '' : str(row.why, 1000)
    return {
      id: id(row.id), kind, text, ...(why ? { why } : {}),
      options: options.map(o => ({
        id: o.id, text: o.text,
        ...(kind === 'single' || kind === 'multiple' ? { correct: o.correct } : {}),
        ...(kind === 'match' ? { pair: o.pair } : {}),
      })),
    }
  })
}

/** Brauzerga to'g'ri javoblarsiz yuboriladi; id'lar tasodifiy, tartib ularga qarab aralashadi. */
export function publicQuestion(q: Question): PublicQuestion {
  const hidden = q.kind === 'short' || q.kind === 'blank' || q.kind === 'long' || q.kind === 'file'
  const rows = q.kind === 'order' || q.kind === 'match' ? q.options.toSorted((a, b) => (a.id < b.id ? -1 : 1)) : q.options
  return {
    id: q.id, kind: q.kind, text: q.text,
    options: hidden ? [] : rows.map(({ id, text }) => ({ id, text })),
    pairs: q.kind === 'match' ? q.options.map(o => o.pair!).toSorted((a, b) => a.localeCompare(b)) : [],
    blanks: q.kind === 'blank' ? q.options.length : 0,
  }
}

/** Javob yuborilgandan keyin ko'rsatiladigan tushuntirishlar. */
export const reasons = (questions: Question[]) => Object.fromEntries(questions.flatMap(q => (q.why ? [[q.id, q.why]] : [])))

function isCorrect(q: Question, a: Answer | undefined): boolean {
  if (a === undefined) return false
  const list = Array.isArray(a) ? a : null
  switch (q.kind) {
    case 'single':
      return q.options.some(o => o.correct && o.id === a)
    case 'multiple': {
      const right = q.options.filter(o => o.correct).map(o => o.id)
      return !!list && new Set(list).size === right.length && right.every(id => list.includes(id))
    }
    case 'short':
      return typeof a === 'string' && q.options.some(o => norm(o.text) === norm(a))
    case 'order':
      return !!list && list.length === q.options.length && q.options.every((o, i) => o.id === list[i])
    case 'match':
      return typeof a === 'object' && !list && q.options.every(o => norm((a as Record<string, string>)[o.id]) === norm(o.pair))
    case 'blank':
      return !!list && list.length === q.options.length &&
        q.options.every((o, i) => o.text.split('|').some(v => v.trim() && norm(v) === norm(list[i])))
    case 'long': case 'file':
      return false
  }
}

export function grade(questions: Question[], answers: Answers) {
  const results: Record<string, boolean | null> = {}
  const long: LongAnswer[] = []
  for (const q of questions) {
    if (q.kind === 'long') {
      const answer = str(answers[q.id], 10_000)
      if (!answer) throw new UserError('Batafsil javobni yozib, keyin yuboring.')
      long.push({ id: q.id, question: q.text, answer })
      results[q.id] = null
    } else if (q.kind === 'file') {
      const file = str(answers[q.id], 36)
      if (!/^[0-9a-f-]{36}$/.test(file)) throw new UserError('Ishingizni fayl qilib yuklang, keyin yuboring.')
      long.push({ id: q.id, question: q.text, answer: '', file: { id: file, name: '' } })
      results[q.id] = null
    } else results[q.id] = isCorrect(q, answers[q.id])
  }
  return { results, long, correct: Object.values(results).filter(r => r === true).length, total: questions.length }
}
