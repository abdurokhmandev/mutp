import 'server-only'
import { del, get, head } from '@vercel/blob'
import { generateClientTokenFromReadWriteToken } from '@vercel/blob/client'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, open, rm } from 'node:fs/promises'
import path from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { UserError } from './errors.ts'
import { tooBig } from './file-rules.ts'

const dir = () => path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR ?? '.data/files')
const pathOf = (id: string) => path.join(/*turbopackIgnore: true*/ dir(), id)

const starts = (b: Buffer, at: number, s: string) => b.subarray(at, at + s.length).toString('latin1') === s
function looksRight(b: Buffer, mime: string) {
  switch (mime) {
    case 'image/jpeg': return b[0] === 0xff && b[1] === 0xd8
    case 'image/png': return starts(b, 1, 'PNG')
    case 'image/gif': return starts(b, 0, 'GIF8')
    case 'image/webp': return starts(b, 0, 'RIFF') && starts(b, 8, 'WEBP')
    case 'application/pdf': return starts(b, 0, '%PDF-')
    default: return true
  }
}

/** Faylni oqim bilan diskka yozadi, hajm chegarasidan oshsa to'xtatadi. */
export async function saveFile(id: string, body: ReadableStream, mime: string, max: number) {
  await mkdir(dir(), { recursive: true })
  let size = 0
  const meter = new Transform({
    transform(chunk, _, done) {
      size += chunk.length
      done(size > max ? tooBig(max) : null, chunk)
    },
  })
  try {
    await pipeline(Readable.fromWeb(body as never), meter, createWriteStream(pathOf(id), { flags: 'wx' }))
    const f = await open(pathOf(id))
    const head = Buffer.alloc(16)
    await f.read(head, 0, 16, 0).finally(() => f.close())
    if (!size || !looksRight(head, mime)) throw new UserError('Fayl buzilgan yoki turi boshqa.')
  } catch (e) {
    await rm(pathOf(id), { force: true })
    throw e
  }
  return size
}

type Range = { start: number; end: number }

/** Doimiy disk yo'q hostingda (Vercel) fayllar yopiq Blob omborida turadi. */
export const cloud = () => !!process.env.BLOB_READ_WRITE_TOKEN
const key = (id: string) => `f/${id}`

async function cloudRead(id: string, range?: Range) {
  const got = await get(key(id), { access: 'private', token: process.env.BLOB_READ_WRITE_TOKEN, headers: range && { Range: `bytes=${range.start}-${range.end}` } })
  if (!got?.stream) return null
  if (range && !got.headers.get('content-range')) throw new Error('Ombor faylning bir qismini bermadi')
  return got
}

/** Brauzer katta faylni server orqali emas, shu bir martalik ruxsat bilan to'g'ri omborga yuboradi. */
export const uploadToken = (id: string, mime: string, max: number) =>
  generateClientTokenFromReadWriteToken({
    token: process.env.BLOB_READ_WRITE_TOKEN, pathname: key(id), allowedContentTypes: [mime.split(';')[0]], maximumSizeInBytes: max, validUntil: Date.now() + 2 * 3600_000,
  })

/** Omborga tushgan faylni tekshiradi: brauzer aytganiga ishonmaymiz. Yaramasa o'chiradi. */
export async function checkUpload(id: string, mime: string, max: number) {
  const token = process.env.BLOB_READ_WRITE_TOKEN
  const { size } = await head(key(id), { token }).catch(() => { throw new UserError('Fayl yuklanmadi. Qayta urining.') })
  const first = size && size <= max ? await cloudRead(id, { start: 0, end: Math.min(size, 16) - 1 }) : null
  if (first && looksRight(Buffer.from(await new Response(first.stream).arrayBuffer()), mime)) return size
  await del(key(id), { token })
  throw size > max ? tooBig(max) : new UserError('Fayl buzilgan yoki turi boshqa.')
}

export async function readFile(id: string, range?: Range): Promise<ReadableStream | null> {
  if (cloud()) return (await cloudRead(id, range))?.stream ?? null
  return Readable.toWeb(createReadStream(pathOf(id), range)) as ReadableStream
}
