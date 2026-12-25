'use client'
import { useState } from 'react'
import { som } from '@/lib/format'

const short = (n: number) => n >= 1e6 ? `${+(n / 1e6).toFixed(1)} mln`.replace('.', ',') : n >= 1000 ? `${+(n / 1000).toFixed(1)} ming`.replace('.', ',') : String(n)
function scale(max: number) {
  const raw = max / 4, p = 10 ** Math.floor(Math.log10(raw))
  const step = Math.max(1, [1, 2, 2.5, 5, 10].find(k => k * p >= raw)! * p)
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step)
}
const show = (n: number, money: boolean) => money ? (n ? som(n) : '0 soʻm') : String(n)

export type Bar = { label: string; value: number; note?: string }
/** Bitta qatorli ustunli diagramma. Klaviatura bilan ham yuriladi, ostida jadvali bor. */
export function Bars({ data, title, money = false }: { data: Bar[]; title: string; money?: boolean }) {
  const [at, setAt] = useState<number | null>(null)
  const max = Math.max(...data.map(d => d.value))
  if (!max) return <p className="chart-empty">Bu davrda hali sotuv boʻlmagan.</p>
  const ticks = scale(max), top = ticks.at(-1)!
  const every = Math.ceil(data.length / 6)
  const best = data.findIndex(d => d.value === max)
  return <figure className="chart">
    <div className="plot" tabIndex={0} role="group" aria-label={`${title}. Chap va oʻng tugmalar bilan yuring.`}
      onKeyDown={e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); setAt(i => Math.min(data.length - 1, Math.max(0, i === null ? (d > 0 ? 0 : data.length - 1) : i + d))) } }}
      onBlur={() => setAt(null)} onPointerLeave={() => setAt(null)}>
      {ticks.map(t => <span key={t} className="tick" style={{ bottom: `${(t / top) * 100}%` }}><i>{short(t)}</i></span>)}
      <div className="bars">{data.map((d, i) => <div key={i} className={i === at ? 'on' : ''} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}>
        <b style={{ height: `${(d.value / top) * 100}%` }} />{i === best && at === null && <em style={{ bottom: `calc(${(d.value / top) * 100}% + 4px)` }}>{short(d.value)}</em>}</div>)}</div>
      {at !== null && <div className="tip" role="status" style={{ left: `clamp(80px, ${((at + 0.5) / data.length) * 100}%, 100% - 80px)`, bottom: `calc(${(data[at].value / top) * 100}% + 10px)` }}>
        <strong>{show(data[at].value, money)}</strong><span>{data[at].label}{data[at].note && `, ${data[at].note}`}</span></div>}
    </div>
    <div className="xaxis" aria-hidden>{data.map((d, i) => <span key={i}>{i % every === 0 && <i className={(i / every) % 2 ? 'hide-s' : undefined}>{d.label}</i>}</span>)}</div>
    <details><summary>Jadval koʻrinishida</summary><table className="tbl"><tbody>{data.filter(d => d.value).map(d => <tr key={d.label}><td>{d.label}</td><td className="mute">{d.note}</td><td className="r num">{show(d.value, money)}</td></tr>)}</tbody></table></details>
  </figure>
}
