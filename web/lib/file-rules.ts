import { UserError } from './errors.ts'

// HTML va SVG ataylab yo'q: ular sayt nomidan skript ishga tushirishi mumkin
const TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
  mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', wav: 'audio/wav',
  pdf: 'application/pdf', zip: 'application/zip', txt: 'text/plain; charset=utf-8',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}
// Telefon shunday yozadi. Brauzerlar hammasini ocholmaydi, shuning uchun darsga emas, faqat o'quvchi ishi va suhbatga.
const PHONE: Record<string, string> = {
  mov: 'video/quicktime', m4v: 'video/x-m4v', '3gp': 'video/3gpp', heic: 'image/heic', heif: 'image/heif',
  weba: 'audio/webm', aac: 'audio/aac', amr: 'audio/amr', opus: 'audio/ogg', oga: 'audio/ogg',
}
const MB = 1024 * 1024

export type Access = 'public' | 'course' | 'receipt' | 'work' | 'chat'
export function checkType(name: string, access: Access) {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  const known = access === 'work' || access === 'chat' ? { ...TYPES, ...PHONE } : TYPES
  const mime = Object.hasOwn(known, ext) ? known[ext] : undefined
  const image = mime?.startsWith('image/')
  if (!mime || (access === 'public' && !image) || (access === 'receipt' && !image && mime !== 'application/pdf'))
    throw new UserError(access === 'receipt' ? 'Chek JPG, PNG, WEBP yoki PDF boʻlsin.' : access === 'public' ? 'JPG, PNG yoki WEBP rasm tanlang.' : 'Bu turdagi faylni yuklab boʻlmaydi.')
  const max = access === 'receipt' ? 8 * MB : image ? 10 * MB : mime.startsWith('video/') ? (access === 'course' ? 500 : access === 'chat' ? 50 : 100) * MB : (access === 'chat' ? 25 : 50) * MB
  return { mime, max }
}
export const tooBig = (max: number) => new UserError(`Fayl ${Math.round(max / MB)} MB dan oshmasin.`)
