import type { Live } from './schema.ts'

const MIN = 60_000
/** Havola dars boshlanishidan shuncha daqiqa oldin ochiladi. */
export const EARLY = 15
/** Dars biroz cho'zilishi mumkin: tugash vaqtidan keyin ham shuncha daqiqa kirsa bo'ladi. */
export const LATE = 30
export type LiveState = 'soon' | 'open' | 'over' | 'cancelled'
export function liveState(l: Pick<Live, 'startsAt' | 'minutes' | 'cancelled'>, now = new Date()): LiveState {
  if (l.cancelled) return 'cancelled'
  if (now.getTime() > l.startsAt.getTime() + (l.minutes + LATE) * MIN) return 'over'
  return now.getTime() >= l.startsAt.getTime() - EARLY * MIN ? 'open' : 'soon'
}
const HOSTS: [RegExp, string][] = [[/(^|\.)zoom\.(us|com)$/, 'Zoom'], [/^meet\.google\.com$/, 'Google Meet'], [/(^|\.)(t\.me|telegram\.me)$/, 'Telegram'], [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'], [/(^|\.)teams\.(microsoft|live)\.com$/, 'Teams']]
export const liveHost = (url: string) => { const h = URL.parse(url)?.hostname ?? ''; return HOSTS.find(([re]) => re.test(h))?.[1] ?? h.replace(/^www\./, '') }
export const lasts = (m: number) => (m < 60 ? `${m} daqiqa` : m % 60 ? `${Math.floor(m / 60)} soat ${m % 60} daqiqa` : `${m / 60} soat`)
/** "2 kun 4 soat", "35 daqiqa", "40 soniya". */
export function until(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60)
  return d ? `${d} kun${h ? ` ${h} soat` : ''}` : h ? `${h} soat${m ? ` ${m} daqiqa` : ''}` : m ? `${m} daqiqa` : `${s} soniya`
}
