'use client'
import { useEffect, useRef, useState } from 'react'
import { clock } from '@/lib/blocks'
import { isAudio, MAX_FILES, type Attach } from '@/lib/task'
import { uploadFile } from './form'
import { Icon } from './icons'

const isImage = (f: Attach) => /^image\/(jpeg|png|webp|gif)$/.test(f.mime)
const size = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

/** Ilovalar shu sahifaning o'zida ochiladi: rasm kattalashadi, ovoz va video ijro etiladi, PDF ichida ko'rinadi. */
export function FileList({ files, onRemove, seed }: { files: Attach[]; onRemove?: (id: string) => void; seed?: string }) {
  const [shown, setShown] = useState<string | null>(null)
  const images = files.filter(isImage)
  const drop = (f: Attach) => onRemove && <button type="button" className="icon" onClick={() => onRemove(f.id)} aria-label={`${f.name}: olib tashlash`} title="Olib tashlash"><Icon name="cross" size={18} /></button>
  if (!files.length) return null
  return <div className="files" data-seed={seed}>
    {images.length > 0 && <ul className="shots">{images.map(f => <li key={f.id}><button type="button" onClick={() => setShown(f.id)} aria-label={`${f.name}: kattalashtirish`}><img src={`/f/${f.id}`} alt={f.name} loading="lazy" /></button>{drop(f)}</li>)}</ul>}
    {files.filter(f => !isImage(f)).map(f => <Attachment key={f.id} f={f}>{drop(f)}</Attachment>)}
    {shown && <Lightbox images={images} at={shown} onClose={() => setShown(null)} />}
  </div>
}

function Attachment({ f, children }: { f: Attach; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  if (isAudio(f)) return <div className="att"><span className="job"><Icon name={f.name.startsWith('ovoz-') ? 'mic' : 'sound'} /></span><audio src={`/f/${f.id}`} controls preload="metadata" aria-label={f.name} />{children}</div>
  if (/^video\/(mp4|webm)$/.test(f.mime)) return <div className="att tall"><video src={`/f/${f.id}`} controls preload="metadata" playsInline aria-label={f.name} />{children}</div>
  const pdf = f.mime === 'application/pdf'
  return <div className="att tall"><div className="row"><span className="job"><Icon name="file" /></span><div className="grow stack tight"><strong>{f.name}</strong><span className="mute small">{size(f.size)}</span></div>
    {pdf && <button type="button" className="link small only-l" onClick={() => setOpen(o => !o)} aria-expanded={open}>{open ? 'Yopish' : 'Shu yerda oʻqish'}</button>}
    <a className="link small" href={`/f/${f.id}`} target="_blank" rel="noopener">{pdf ? 'Alohida ochish' : 'Yuklab olish'}</a>{children}</div>
    {open && <iframe src={`/f/${f.id}`} title={f.name} />}</div>
}

/** Telefonda olingan rasm ko'pincha yonboshlab keladi, shuning uchun aylantirsa bo'ladi. */
function Lightbox({ images, at, onClose }: { images: Attach[]; at: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [i, setI] = useState(() => images.findIndex(f => f.id === at))
  const [turn, setTurn] = useState(0)
  const [big, setBig] = useState(false)
  useEffect(() => { ref.current?.showModal() }, [])
  const go = (by: number) => { setI(n => (n + by + images.length) % images.length); setTurn(0); setBig(false) }
  const f = images[i]
  return <dialog ref={ref} className="light" aria-label={f.name} onClose={onClose} onKeyDown={e => { if (images.length > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) go(e.key === 'ArrowLeft' ? -1 : 1) }}>
    <header><span>{f.name}{images.length > 1 && ` (${i + 1}/${images.length})`}</span><div className="row" style={{ gap: 2 }}>
      {images.length > 1 && <><button type="button" className="icon" onClick={() => go(-1)} aria-label="Oldingi rasm"><Icon name="left" /></button><button type="button" className="icon" onClick={() => go(1)} aria-label="Keyingi rasm"><Icon name="right" /></button></>}
      <button type="button" className="icon" onClick={() => setTurn(t => t + 90)} aria-label="Aylantirish" title="Aylantirish"><Icon name="redo" /></button>
      <button type="button" className="icon" onClick={() => ref.current?.close()} aria-label="Yopish"><Icon name="cross" /></button></div></header>
    <div className={`view${big ? ' big' : ''}`} onClick={() => setBig(b => !b)}><img src={`/f/${f.id}`} alt={f.name} style={{ rotate: `${turn}deg` }} /></div>
  </dialog>
}

type Going = { key: string; name: string; part: number }
export const WORK_ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.txt,image/*,audio/*,video/*'

/** Bir nechta faylni birdan yuklash va mikrofondan yozish. */
export function Attacher({ lessonId, files, onChange, allowFiles = true, allowVoice = true }: { lessonId: number; files: Attach[]; onChange: (change: (f: Attach[]) => Attach[]) => void; allowFiles?: boolean; allowVoice?: boolean }) {
  const [going, setGoing] = useState<Going[]>([])
  const [error, setError] = useState('')
  const [over, setOver] = useState(false)
  async function take(list: File[]) {
    setError('')
    const free = MAX_FILES - files.length - going.length
    if (list.length > free) setError(`Koʻpi bilan ${MAX_FILES} ta fayl qoʻshiladi.`)
    await Promise.all(list.slice(0, Math.max(0, free)).map(async f => {
      const key = crypto.randomUUID()
      setGoing(g => [...g, { key, name: f.name, part: 0 }])
      try {
        const { id, name, mime, size } = await uploadFile(f, { access: 'work', lesson: String(lessonId) }, p => setGoing(g => g.map(x => (x.key === key ? { ...x, part: p } : x))))
        onChange(all => [...all, { id, name, mime, size }])
      } catch (e) { setError(`${f.name}: ${(e as Error).message}`) }
      setGoing(g => g.filter(x => x.key !== key))
    }))
  }
  return <div className="stack" style={{ gap: 12 }}>
    <FileList files={files} onRemove={id => onChange(all => all.filter(f => f.id !== id))} />
    {going.map(g => <div key={g.key} className="att tall"><span className="small">{g.name}</span><span className="meter" role="progressbar" aria-valuenow={Math.round(g.part * 100)} aria-label={`${g.name} yuklanmoqda`}><i style={{ width: `${g.part * 100}%` }} /></span></div>)}
    {files.length + going.length < MAX_FILES && <div className={`attach${over ? ' over' : ''}`} onDragOver={e => { if (allowFiles) { e.preventDefault(); setOver(true) } }} onDragLeave={() => setOver(false)} onDrop={e => { if (!allowFiles) return; e.preventDefault(); setOver(false); take([...e.dataTransfer.files]) }}>
      {allowFiles && <label className="btn line sm"><Icon name="file" size={18} />Fayl yoki rasm<input type="file" multiple className="sr" accept={WORK_ACCEPT} onChange={e => { take([...(e.target.files ?? [])]); e.target.value = '' }} /></label>}
      {allowVoice && <Recorder onDone={f => take([f])} />}
      {allowFiles && <span className="mute small only-l">yoki fayllarni shu yerga tashlang</span>}
    </div>}
    {error && <p className="note bad" role="alert">{error}</p>}
  </div>
}

// Avval iPhone ham ocha oladigan tur; brauzer uni yozolmasa, o'zinikiga o'tadi
const KINDS: [string, string][] = [['audio/mp4;codecs=mp4a.40.2', 'm4a'], ['audio/mp4', 'm4a'], ['audio/webm', 'weba'], ['audio/ogg', 'ogg']]
const LONGEST = 600

export function Recorder({ onDone, bare }: { onDone: (f: File) => void; bare?: boolean }) {
  const [sec, setSec] = useState<number | null>(null)
  const [error, setError] = useState('')
  const rec = useRef<{ r: MediaRecorder; keep: boolean } | null>(null)
  useEffect(() => {
    if (sec === null) return
    if (sec >= LONGEST) { rec.current?.r.stop(); return }
    const t = setTimeout(() => setSec(s => (s === null ? null : s + 1)), 1000)
    return () => clearTimeout(t)
  }, [sec])
  useEffect(() => () => { if (rec.current) { rec.current.keep = false; rec.current.r.stop() } }, [])
  async function start() {
    setError('')
    if (!navigator.mediaDevices || typeof MediaRecorder === 'undefined') { setError('Bu brauzer ovoz yozolmaydi. Telefonda yozib, fayl qilib yuklang.'); return }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch((e: DOMException) => {
      setError(e.name === 'NotFoundError' ? 'Mikrofon topilmadi.' : 'Mikrofonga ruxsat berilmagan. Brauzerning manzil qatoridan yoqing.'); return null
    })
    if (!stream) return
    const [type, ext] = KINDS.find(([k]) => MediaRecorder.isTypeSupported(k)) ?? ['', 'weba']
    const r = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 64_000 } : undefined), parts: Blob[] = [], own = { r, keep: true }
    r.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
    r.onstop = () => {
      stream.getTracks().forEach(t => t.stop()); rec.current = null; setSec(null)
      if (own.keep && parts.length) onDone(new File(parts, `ovoz-${new Date().toTimeString().slice(0, 5).replace(':', '-')}.${ext}`, { type: r.mimeType }))
    }
    rec.current = own; r.start(1000); setSec(0)
  }
  if (sec === null) return <><button type="button" className={bare ? 'icon' : 'btn line sm'} onClick={start} aria-label="Ovoz yozish" title="Ovoz yozish"><Icon name="mic" size={bare ? 20 : 18} />{!bare && 'Ovoz yozish'}</button>{error && <span className="small verdict bad" role="alert">{error}</span>}</>
  return <span className="rec" role="status"><i aria-hidden /><span className="num">{clock(sec)}</span>
    <button type="button" className="btn sm" onClick={() => rec.current?.r.stop()}>{bare ? 'Yuborish' : 'Tugatish'}</button>
    <button type="button" className="link small" onClick={() => { if (rec.current) { rec.current.keep = false; rec.current.r.stop() } }}>Bekor qilish</button></span>
}
