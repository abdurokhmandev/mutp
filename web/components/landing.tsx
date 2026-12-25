'use client'
import Link from 'next/link'
import { useDeferredValue, useEffect, useRef, useState, type CSSProperties } from 'react'
import { palette as colorsOf, PALETTES } from '@/lib/adras'
import { coverUrl } from '@/lib/cover'
import { slugify } from '@/lib/format'
import { Door } from './door'
import { Icon } from './icons'

const vars = (key: string) => { const p = colorsOf(key); return { '--main': p.main, '--deep': p.deep } as CSSProperties }
const ROWS: [string, string][] = [['Noldan gapirishgacha', '24 ta dars'], ['Yozma ish sirlari', '16 ta dars'], ['Har kuni bir mashq', 'Bepul']]

/** Ism yozilgan sari eshik ochiladi, ichida shu nomdagi maktab turadi. */
export function SchoolMaker({ host }: { host: string }) {
  const [name, setName] = useState(''), [palette, setPalette] = useState('zafaron'), [wide, setWide] = useState(false)
  const shown = useDeferredValue(name.trim())
  const open = wide || shown ? Math.min(1, .88 + shown.length * .012) : .8
  return <section className="entrance">
    <div className="page">
      <div className="say">
        <h1>Oʻz maktabingiz eshigini oching</h1>
        <p className="lead">Kursingizni joylang, havolasini kanalingizga tashlang. Oʻquvchi pulni toʻgʻridan-toʻgʻri kartangizga oʻtkazadi.</p>
        <form className="ask" action="/maktab-ochish">
          <label htmlFor="nom">Maktabingiz nomi</label>
          <div className="join"><input id="nom" name="nom" value={name} onChange={e => setName(e.target.value)} onFocus={() => setWide(true)} onBlur={() => setWide(false)} maxLength={40} placeholder="Masalan: Dilnoza English" autoComplete="off" /><input type="hidden" name="rang" value={palette} /><button className="btn gold">Maktab ochish</button></div>
          <div className="dyes" role="group" aria-label="Maktab rangi"><span>Rangi</span>{Object.entries(PALETTES).map(([key, p]) => <button key={key} type="button" title={p.name} aria-label={p.name} aria-pressed={key === palette} onClick={() => setPalette(key)} style={{ background: p.main }} />)}
            <label className="add" title="Oʻz rangingiz"><input type="color" aria-label="Oʻz rangingiz" value={palette.startsWith('x-') ? `#${palette.slice(2)}` : '#2f9e5b'} onChange={e => setPalette(`x-${e.target.value.slice(1)}`)} /></label></div>
        </form>
      </div>
      <Door open={open}><div className="peek" style={vars(palette)} aria-hidden>
        <header><b>{shown || 'Sizning maktabingiz'}</b><span>{host}/u/{slugify(shown) || 'maktab'}</span></header>
        <ul>{ROWS.map(([t, n]) => <li key={t}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={coverUrl(palette, t)} alt="" /><div><strong>{t}</strong><span>{n}</span></div></li>)}</ul>
        <p>Kursga yozilish</p>
      </div></Door>
    </div>
  </section>
}

const PLANS: { ask: string; plan: [string, string[]][] }[] = [
  { ask: 'Ingliz tilida kundalik suhbat', plan: [['Tanishuv va oʻzi haqida', ['Salomlashish va ism soʻrash', 'Qayerdan ekaningizni aytish', 'Kasbingizni ikki gapda tushuntirish']], ['Shaharda', ['Yoʻl soʻrash va tushunish', 'Bozorda narx kelishish', 'Taksi va bekat']], ['Telefonda', ['Uchrashuv vaqtini kelishish', 'Eshitmay qolsangiz, nima deysiz']]] },
  { ask: 'Tikuvchilik: birinchi koʻylak', plan: [['Mashina va mato', ['Ipni oʻtkazish va choklash', 'Matoni toʻgʻri tanlash', 'Dazmollash tartibi']], ['Andaza', ['Oʻlchov olish', 'Andazani matoga tushirish', 'Zaxira bilan kesish']], ['Yigʻish', ['Yelka va yon chok', 'Yengni oʻtqazish', 'Etakni bukish']]] },
  { ask: '7-sinf: kasr va foiz', plan: [['Kasrni his qilish', ['Pitsa va choʻntak puli misolida', 'Kasrlarni solishtirish', 'Umumiy maxraj']], ['Amallar', ['Qoʻshish va ayirish', 'Koʻpaytirish nega oson']], ['Foiz', ['Chegirmani hisoblash', 'Foizdan butunni topish', 'Aralash masalalar']]] },
]
/** AI dastur tuzishi: yozilishi ko'rinib turadi. Misollar tayyor, buni sahifaning o'zi ham aytadi. */
export function PlanDemo() {
  const [at, setAt] = useState(0), [on, setOn] = useState(false), box = useRef<HTMLDivElement>(null)
  useEffect(() => { const o = new IntersectionObserver(e => { if (e[0].isIntersecting) { setOn(true); o.disconnect() } }, { threshold: .35 }); o.observe(box.current!); return () => o.disconnect() }, [])
  let n = 0
  return <div className="plandemo" ref={box}>
    <div className="asks" role="group" aria-label="Mavzuni tanlang">{PLANS.map((p, i) => <button key={p.ask} type="button" aria-pressed={i === at} onClick={() => { setAt(i); setOn(true) }}>{p.ask}<Icon name="right" size={20} /></button>)}
      <p className="small">Tayyor namunalar. Oʻz mavzuingizni maktab ochgandan keyin yozasiz.</p></div>
    <div className={`chalk${on ? ' on' : ''}`} key={at} aria-live="polite">{PLANS[at].plan.map(([m, lessons]) => <section key={m}><h3 style={{ '--i': n++ } as CSSProperties}>{m}</h3><ol>{lessons.map(l => <li key={l} style={{ '--i': n++ } as CSSProperties}>{l}</li>)}</ol></section>)}</div>
  </div>
}

export const Closing = () => <section className="lastcall"><div className="page"><h2>Birinchi darsni bugun yozing</h2><Link href="/maktab-ochish" className="btn gold big">Maktab ochish</Link></div></section>
