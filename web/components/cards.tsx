'use client'
import { useState } from 'react'
import type { Pair } from '@/lib/blocks'
import { Icon } from './icons'

/** Yodlash kartochkalari: bilmaganlari qayta aylanadi, hammasi bilinmaguncha tugamaydi. */
export function Cards({ rows }: { rows: Pair[] }) {
  const [queue, setQueue] = useState(() => rows.map((_, i) => i))
  const [open, setOpen] = useState(false)
  const [missed, setMissed] = useState<Set<number>>(new Set())
  const at = queue[0], left = queue.length, done = rows.length - new Set(queue).size
  const next = (known: boolean) => {
    if (!known) setMissed(m => new Set(m).add(at))
    setQueue(q => (known ? q.slice(1) : [...q.slice(1, 4), q[0], ...q.slice(4)])); setOpen(false)
  }
  const again = (list: number[]) => { setQueue([...list].sort(() => Math.random() - .5)); setMissed(new Set()); setOpen(false) }
  if (!left) return <div className="deck done"><h3>Hammasini bildingiz</h3><p className="mute">{missed.size ? `${missed.size} tasida adashdingiz.` : 'Birorta ham adashmadingiz.'}</p>
    <div className="row">{missed.size > 0 && <button type="button" className="btn sm" onClick={() => again([...missed])}>Adashganlarni takrorlash</button>}<button type="button" className="btn line sm" onClick={() => again(rows.map((_, i) => i))}>Boshidan</button></div></div>
  return <div className="deck">
    <button type="button" className={`flip${open ? ' open' : ''}`} onClick={() => setOpen(o => !o)} aria-label={open ? `${rows[at].b}. Oldiga qaytarish` : `${rows[at].a}. Javobini koʻrish`}>
      <span key={`${at}-${left}`} className="inner"><span className="face">{rows[at].a}<small>Bosing, javobi orqasida</small></span><span className="face back" aria-hidden={!open}>{rows[at].b}</span></span></button>
    <div className="row between"><span className="mute small num">{rows.length} tadan {done} tasi yodda</span>
      <div className="row"><button type="button" className="btn line sm" onClick={() => next(false)}><Icon name="undo" size={16} />Takrorlash</button><button type="button" className="btn sm" onClick={() => next(true)}><Icon name="check" size={16} />Bilaman</button></div></div>
  </div>
}
