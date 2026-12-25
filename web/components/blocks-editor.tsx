'use client'
import { useRef, useState } from 'react'
import { BLOCKS, embedUrl, parseChapters, TONES, type Block, type Pair, type Tone } from '@/lib/blocks'
import { newId } from '@/lib/quiz'
import { uploadFile } from './form'
import { Icon, type IconName } from './icons'
import { Menu } from './overlay'
import { Remove } from './teacher'

type Type = Block['type']
export type Keyed = Block & { key: string }
export const keyed = (blocks: Block[]): Keyed[] => blocks.map(b => ({ ...b, key: newId() }))
export const bare = (blocks: Keyed[]) => blocks.map(({ key, ...b }) => b as Block)
export const swap = <T,>(list: T[], i: number, by: number) => { const next = [...list];[next[i], next[i + by]] = [next[i + by], next[i]]; return next }

/** Umumiy ro'yxatning bir turdagi qismini tahrirlaydi, qolgan bloklar o'z o'rnida qoladi. */
export function onlyTypes(all: Keyed[], types: Type[], f: (b: Keyed[]) => Keyed[]): Keyed[] {
  const mine = (b: Keyed) => types.includes(b.type), next = f(all.filter(mine)), out: Keyed[] = []
  const last = all.findLastIndex(mine)
  all.forEach((b, i) => { if (!mine(b)) out.push(b); else if (next.length) out.push(next.shift()!); if (i === last) out.push(...next.splice(0)) })
  // Video birinchi qo'shilsa, dars boshida tursin
  return next.length ? types.includes('video') ? [...next, ...out] : [...out, ...next] : out
}

const ICONS: Record<Type, IconName> = { heading: 'heading', text: 'text', video: 'play', audio: 'sound', image: 'image', file: 'file', button: 'link', note: 'bulb', fold: 'fold', cards: 'cards', table: 'table' }
const FRESH: Record<Type, () => Block> = {
  heading: () => ({ type: 'heading', text: '' }), text: () => ({ type: 'text', text: '' }), video: () => ({ type: 'video', url: '' }), audio: () => ({ type: 'audio', url: '' }), image: () => ({ type: 'image', url: '' }),
  file: () => ({ type: 'file', url: '', text: '' }), button: () => ({ type: 'button', url: '', text: '' }), note: () => ({ type: 'note', tone: 'muhim', text: '' }), fold: () => ({ type: 'fold', text: '', body: '' }),
  cards: () => ({ type: 'cards', rows: [{ a: '', b: '' }, { a: '', b: '' }] }), table: () => ({ type: 'table', rows: [['', ''], ['', '']] }),
}
const ACCEPT: Partial<Record<Type, string>> = {
  video: 'video/mp4,video/webm', audio: 'audio/*', image: 'image/jpeg,image/png,image/webp,image/gif',
  file: '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.txt,.jpg,.png',
}

/** Bloklar ro'yxati: istalgan joyga qo'shiladi, nusxalanadi, ko'chiriladi. Dars, vazifa sharti va namuna uchun bitta. */
export function BlocksEditor({ blocks, onChange, courseId, types = Object.keys(BLOCKS) as Type[] }: { blocks: Keyed[]; onChange: (f: (b: Keyed[]) => Keyed[]) => void; courseId: number; types?: Type[] }) {
  const [gap, setGap] = useState<number | null>(null)
  const put = (at: number, b: Block) => { onChange(all => [...all.slice(0, at), { ...structuredClone(b), key: newId() }, ...all.slice(at)]); setGap(null) }
  const picker = (at: number) => <div className="adders">{types.map(t => <button key={t} type="button" className="btn line sm" onClick={() => put(at, FRESH[t]())}><Icon name={ICONS[t]} size={17} />{BLOCKS[t]}</button>)}</div>
  return <div>
    {blocks.map((b, i) => <div key={b.key}>
      {i > 0 && (gap === i ? <div className="gap-open">{picker(i)}<button type="button" className="link small" onClick={() => setGap(null)}>Bekor qilish</button></div>
        : <button type="button" className="gap-add" onClick={() => setGap(i)} aria-label={`${i}-blokdan keyin qoʻshish`}><Icon name="plus" size={16} /></button>)}
      <div className="block">
        <div className="stack"><span className="small mute row" style={{ gap: 7 }}><Icon name={ICONS[b.type]} size={16} />{BLOCKS[b.type]}</span>
          <BlockField b={b} courseId={courseId} set={p => onChange(all => all.map(x => (x.key === b.key ? { ...x, ...p } as Keyed : x)))} /></div>
        <div className="tools">
          <button type="button" className="icon" disabled={!i} aria-label="Blokni yuqoriga" onClick={() => onChange(all => swap(all, i, -1))}><Icon name="up" size={18} /></button>
          <button type="button" className="icon" disabled={i === blocks.length - 1} aria-label="Blokni pastga" onClick={() => onChange(all => swap(all, i, 1))}><Icon name="down" size={18} /></button>
          <Menu label="Blok amallari"><button type="button" onClick={() => { const { key, ...copy } = b; put(i + 1, copy as Block) }}><Icon name="copy" size={18} />Nusxalash</button></Menu>
          <Remove label="Blokni olib tashlash" onClick={() => onChange(all => all.filter(x => x.key !== b.key))} />
        </div>
      </div>
    </div>)}
    {picker(blocks.length)}
  </div>
}

/** Belgilarni qo'lda yozish shart emas: matnni belgilab, tugmani bosadi. */
export function RichField({ value, onChange, label, placeholder, rows = 4 }: { value: string; onChange: (v: string) => void; label: string; placeholder?: string; rows?: number }) {
  const el = useRef<HTMLTextAreaElement>(null)
  const apply = (make: (sel: string) => { text: string; from: number; to: number }, whole = false) => {
    const t = el.current!
    let [a, z] = [t.selectionStart, t.selectionEnd]
    if (whole) { a = value.lastIndexOf('\n', a - 1) + 1; const end = value.indexOf('\n', z); z = end < 0 ? value.length : end }
    const r = make(value.slice(a, z))
    onChange(value.slice(0, a) + r.text + value.slice(z))
    requestAnimationFrame(() => { t.focus(); t.setSelectionRange(a + r.from, a + r.to) })
  }
  const wrap = (m: string) => apply(s => ({ text: `${m}${s || 'matn'}${m}`, from: m.length, to: m.length + (s || 'matn').length }))
  const list = (mark: (i: number) => string) => apply(s => { const text = s.split('\n').map((l, i) => mark(i) + l.replace(/^(- |\d+[.)] )/, '')).join('\n'); return { text, from: text.length, to: text.length } }, true)
  const link = () => apply(s => { const name = /^https?:/.test(s) ? 'havola' : s || 'havola', url = /^https?:\S+$/.test(s) ? s : 'https://'; const text = `[${name}](${url})`; return { text, from: name.length + 3, to: text.length - 1 } })
  return <div className="rich">
    <div className="row" role="toolbar" aria-label="Matn koʻrinishi">
      <button type="button" className="icon" onClick={() => wrap('**')} aria-label="Qalin" title="Qalin"><b>Q</b></button>
      <button type="button" className="icon" onClick={() => wrap('*')} aria-label="Qiya" title="Qiya"><i>Q</i></button>
      <button type="button" className="icon" onClick={() => list(() => '- ')} aria-label="Roʻyxat" title="Roʻyxat"><Icon name="text" size={18} /></button>
      <button type="button" className="icon num" onClick={() => list(i => `${i + 1}. `)} aria-label="Raqamli roʻyxat" title="Raqamli roʻyxat">1.</button>
      <button type="button" className="icon" onClick={link} aria-label="Havola" title="Havola"><Icon name="link" size={18} /></button>
    </div>
    <textarea ref={el} className="in" rows={rows} value={value} onChange={e => onChange(e.target.value)} aria-label={label} placeholder={placeholder}
      onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && (e.key === 'b' || e.key === 'i')) { e.preventDefault(); wrap(e.key === 'b' ? '**' : '*') } }} />
  </div>
}

function BlockField({ b, courseId, set }: { b: Block; courseId: number; set: (p: object) => void }) {
  switch (b.type) {
    case 'heading': return <input className="in" style={{ fontWeight: 600 }} value={b.text} onChange={e => set({ text: e.target.value })} aria-label="Sarlavha" placeholder="Sarlavha" />
    case 'text': return <RichField value={b.text} onChange={text => set({ text })} label="Matn" placeholder="Matnni yozing" />
    case 'note': return <><select className="in" style={{ width: 'auto', justifySelf: 'start' }} value={b.tone} onChange={e => set({ tone: e.target.value as Tone })} aria-label="Eslatma turi">{Object.entries(TONES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      <RichField value={b.text} onChange={text => set({ text })} label="Eslatma matni" rows={3} placeholder="Oʻquvchi eʼtibor beradigan gap" /></>
    case 'fold': return <><input className="in" value={b.text} maxLength={200} onChange={e => set({ text: e.target.value })} aria-label="Koʻrinib turadigan qator" placeholder="Koʻrinib turadigan qator, masalan: Yechimini koʻrish" />
      <RichField value={b.body} onChange={body => set({ body })} label="Ichidagi matn" placeholder="Bosilganda ochiladigan matn" /></>
    case 'cards': return <CardRows rows={b.rows} set={rows => set({ rows })} />
    case 'table': return <TableRows rows={b.rows} set={rows => set({ rows })} />
    default: return <Media b={b} courseId={courseId} set={set} />
  }
}

function CardRows({ rows, set }: { rows: Pair[]; set: (r: Pair[]) => void }) {
  const [paste, setPaste] = useState<string | null>(null)
  const edit = (i: number, p: Partial<Pair>) => set(rows.map((r, k) => (k === i ? { ...r, ...p } : r)))
  if (paste !== null) return <><textarea className="in" rows={6} value={paste} onChange={e => setPaste(e.target.value)} aria-label="Kartochkalar roʻyxati" placeholder={'apple – olma\nbook – kitob'} autoFocus />
    <div className="row"><button type="button" className="btn sm" onClick={() => {
      const got = paste.split('\n').flatMap(l => { const m = l.match(/^(.+?)(?:\t|\s+[–—=-]\s+|;)\s*(.+)$/); return m ? [{ a: m[1].trim(), b: m[2].trim() }] : [] })
      set([...rows.filter(r => r.a || r.b), ...got].slice(0, 100)); setPaste(null)
    }}>Qoʻshish</button><button type="button" className="link small" onClick={() => setPaste(null)}>Bekor qilish</button></div></>
  return <><p className="small mute">Old tomonida savol yoki soʻz, orqasida javobi.</p>
    {rows.map((r, i) => <div key={i} className="opt"><input className="in" value={r.a} maxLength={300} onChange={e => edit(i, { a: e.target.value })} aria-label={`${i + 1}-kartochka oldi`} placeholder="Oldi" />
      <input className="in" value={r.b} maxLength={300} onChange={e => edit(i, { b: e.target.value })} aria-label={`${i + 1}-kartochka orqasi`} placeholder="Orqasi" /><Remove label={`${i + 1}-kartochkani olib tashlash`} onClick={() => set(rows.filter((_, k) => k !== i))} /></div>)}
    <div className="row" style={{ gap: 18 }}>{rows.length < 100 && <button type="button" className="link small" onClick={() => set([...rows, { a: '', b: '' }])}>Kartochka qoʻshish</button>}<button type="button" className="link small" onClick={() => setPaste('')}>Roʻyxatdan joylash</button></div></>
}

function TableRows({ rows, set }: { rows: string[][]; set: (r: string[][]) => void }) {
  const width = rows[0]?.length ?? 0
  return <><div className="scroll"><table className="tbl-edit"><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k}><input className="in" style={i ? undefined : { fontWeight: 600 }} value={c} maxLength={300} aria-label={`${i + 1}-qator, ${k + 1}-ustun`} placeholder={i ? '' : 'Sarlavha'}
    onChange={e => set(rows.map((x, n) => (n === i ? x.map((y, m) => (m === k ? e.target.value : y)) : x)))} /></td>)}
    <td>{rows.length > 1 && <Remove label={`${i + 1}-qatorni olib tashlash`} onClick={() => set(rows.filter((_, n) => n !== i))} />}</td></tr>)}</tbody></table></div>
    <div className="row" style={{ gap: 18 }}>{rows.length < 60 && <button type="button" className="link small" onClick={() => set([...rows, Array(width).fill('')])}>Qator qoʻshish</button>}
      {width < 8 && <button type="button" className="link small" onClick={() => set(rows.map(r => [...r, '']))}>Ustun qoʻshish</button>}{width > 1 && <button type="button" className="link small" onClick={() => set(rows.map(r => r.slice(0, -1)))}>Oxirgi ustunni olib tashlash</button>}</div></>
}

function Media({ b, courseId, set }: { b: Extract<Block, { url: string }>; courseId: number; set: (p: object) => void }) {
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  const own = b.url.startsWith('/f/'), named = b.type === 'file' || b.type === 'button'
  return <>
    {named && <input className="in" value={b.text} onChange={e => set({ text: e.target.value })} aria-label="Yozuv" placeholder={b.type === 'file' ? 'Fayl nomi' : 'Tugma yozuvi'} maxLength={100} />}
    {b.type === 'image' && b.url && <img src={b.url} alt="" style={{ maxHeight: 220, width: 'auto', borderRadius: 4 }} />}
    {own ? <p className="row"><span className="tag ok">Fayl yuklangan</span><button type="button" className="link small" onClick={() => set({ url: '' })}>Almashtirish</button></p> : <>
      <input className="in" type="url" value={b.url} onChange={e => set({ url: e.target.value })} aria-label="Havola" placeholder={b.type === 'video' ? 'YouTube yoki Vimeo havolasi' : 'https://'} />
      {b.type === 'video' && b.url && !embedUrl(b.url) && !/\.(mp4|webm)(\?|$)/i.test(b.url) && <p className="small verdict bad">Bu havola YouTube yoki Vimeo videosiga oʻxshamaydi.</p>}
      {ACCEPT[b.type] && <label className="btn line sm" style={{ justifySelf: 'start' }}>{progress === null ? 'Yoki fayl yuklash' : `Yuklanmoqda: ${Math.round(progress * 100)}%`}
        <input type="file" className="sr" accept={ACCEPT[b.type]} disabled={progress !== null} onChange={async e => {
          const f = e.target.files?.[0]
          if (!f) return
          setError(''); setProgress(0)
          try { const r = await uploadFile(f, { access: 'course', course: String(courseId) }, setProgress); set({ url: r.url, ...(named && !b.text ? { text: f.name } : {}) }) } catch (x) { setError((x as Error).message) }
          setProgress(null)
        }} /></label>}
    </>}
    {b.type === 'video' && <details className="chap-edit"><summary className="link small">Video boʻlimlari{parseChapters(b.chapters ?? '').length > 0 && ` (${parseChapters(b.chapters ?? '').length})`}</summary>
      <textarea className="in" rows={4} value={b.chapters ?? ''} onChange={e => set({ chapters: e.target.value })} aria-label="Video boʻlimlari" placeholder={'0:00 Kirish\n2:15 Qoida\n7:40 Misollar'} />
      <p className="small mute">Har qatorda vaqti va nomi. Oʻquvchi bosganda video shu joyga oʻtadi.</p></details>}
    {error && <p className="note bad" role="alert">{error}</p>}
  </>
}
