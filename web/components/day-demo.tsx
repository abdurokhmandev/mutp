'use client'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Icon, type IconName } from './icons'

const Say = ({ me, who, at, children }: { me?: boolean; who?: string; at: string; children: ReactNode }) => <p className={me ? 'dd-say me' : 'dd-say'}>{who && <b>{who}</b>}{children}<small>{at}</small></p>

// Kun tartibi bilan: har soatda maktabda bo'ladigan bitta ish. Ismlar va summalar namuna.
const DAY: { at: string; title: string; text: string; icon: IconName; view: ReactNode }[] = [
  { at: '09:10', title: 'Oʻquvchi yozdi', icon: 'chat', text: 'Yakka va guruh suhbati maktab ichida. Fayl va ovozli xabar ham ketadi, shaxsiy Telegramingiz tinch turadi.',
    view: <div className="dd-chat"><header><span className="face room"><Icon name="people" /></span><span><b>Grammatika asoslari</b><small>Kurs suhbati</small></span></header>
      <div><Say who="Yulduz" at="09:10">Bugungi darsga qaysi mavzuni takrorlab kelamiz?</Say><Say who="Jasur" at="09:12">Present Perfect boʻlsa kerak</Say><Say me at="09:15">Ha, Present Perfect. Uchtadan gap tuzib keling, darsda tekshiramiz.</Say></div></div> },
  { at: '12:40', title: 'Ikkinchi toʻlov keldi', icon: 'wallet', text: 'Narxni 2–12 qismga boʻlasiz. Muddat yaqinlashsa eslatma oʻzi boradi, toʻlov kechiksa darslar yopilib turadi.',
    view: <div className="dd-pay"><header><span className="grow"><b>Madina, Grammatika asoslari</b><small>3 qismga boʻlib toʻlayapti</small></span><b className="dd-sum">150 000 soʻm</b></header>
      <ol className="schedule"><li className="done"><span>24-noyabr</span><strong>Toʻlangan</strong></li><li className="now"><span>Bugun</span><strong>Chek keldi</strong></li><li><span>23-yanvar</span><strong>150 000 soʻm</strong></li></ol><p className="dd-ok"><Icon name="check" size={18} />Tasdiqlandi, kurs yana 30 kunga ochildi</p></div> },
  { at: '15:00', title: 'Yangi ariza tushdi', icon: 'funnel', text: 'Kurs sahifasida savol qoldirganlar va toʻlovni yarmida tashlab ketganlar bitta taxtada. Hech kim unutilmaydi.',
    view: <div className="dd-leads">{([['Yangi', [['Shahzoda', 'Noldan boshlasam boʻladimi?'], ['Otabek', 'Toʻlov sahifasini ochgan, chek yubormagan']]], ['Gaplashilmoqda', [['Sanjar', 'IELTS uchun ham yordam beradimi?']]], ['Kursga yozildi', [['Anvar', 'Bugun boshladi']]]] as const).map(([t, l]) => <section key={t}><b>{t}</b>{l.map(([n, q]) => <p key={n}><strong>{n}</strong>{q}</p>)}</section>)}</div> },
  { at: '19:00', title: 'Jonli dars', icon: 'live', text: 'Zoom, Google Meet yoki Telegram havolasini bir marta qoʻyasiz. Eslatma, kirish tugmasi va davomat maktabda.',
    view: <div className="dd-live"><header><span className="live-date"><b>19:00</b><span>bugun</span></span><span className="grow"><small>Grammatika asoslari</small><b>Speaking club</b></span></header>
      <p className="live-on">Hozir ketmoqda</p><ul>{['Yulduz', 'Jasur', 'Madina', 'Xurshid', 'Vasila', 'Zafar'].map((n, i) => <li key={n} className={i < 5 ? 'in' : ''}><span>{n}</span>{i < 5 ? <Icon name="check" size={16} /> : <small>hali kirmadi</small>}</li>)}</ul></div> },
  { at: '21:30', title: 'Hisobni koʻrasiz', icon: 'chart', text: 'Qaysi havola sotuv olib kelgani, kim qaysi darsda toʻxtagani. Kechasi bir marta qarash yetadi.',
    view: <div className="dd-sum-up"><dl><div><dt>Bugungi tushum</dt><dd>550 000 soʻm</dd></div><div><dt>Yangi oʻquvchi</dt><dd>2</dd></div></dl><h3>Shu oy sotuv qayerdan keldi</h3><ul>{([['Telegram kanal', 14], ['Instagram', 8], ['Katalog', 3]] as const).map(([n, k]) => <li key={n}><span>{n}</span><i style={{ width: `${k / 14 * 100}%` }} /><b>{k}</b></li>)}</ul><p><b>3 kishi</b> 4-darsda toʻxtab qolgan. Ularga xabar yozing.</p></div> },
]

/** Ustozning bir kuni. Ko'rinib turganda o'zi yuradi, tegilsa to'xtaydi. */
export function DayDemo() {
  const [at, setAt] = useState(0), [run, setRun] = useState(false), box = useRef<HTMLDivElement>(null), touched = useRef(false)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const o = new IntersectionObserver(e => setRun(e[0].isIntersecting && !touched.current), { threshold: .45 })
    o.observe(box.current!); return () => o.disconnect()
  }, [])
  useEffect(() => { if (!run) return; const t = setTimeout(() => setAt(i => (i + 1) % DAY.length), 5200); return () => clearTimeout(t) }, [run, at])
  const pick = (i: number) => { touched.current = true; setRun(false); setAt(i) }
  const keys = (e: KeyboardEvent) => { const d = ['ArrowDown', 'ArrowRight'].includes(e.key) ? 1 : ['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 : 0; if (!d) return; e.preventDefault(); const i = (at + d + DAY.length) % DAY.length; pick(i); document.getElementById(`kun-${i}`)?.focus() }
  return <div className={`daydemo${run ? ' run' : ''}`} ref={box}>
    <div className="dd-hours" role="tablist" aria-label="Kun soatlari" aria-orientation="vertical" onKeyDown={keys}>{DAY.map((d, i) => <button key={d.at} id={`kun-${i}`} type="button" role="tab" aria-selected={i === at} aria-controls="kun" tabIndex={i === at ? 0 : -1} onClick={() => pick(i)}><time>{d.at}</time><span>{d.title}</span></button>)}</div>
    <div className="dd-stage" id="kun" role="tabpanel" aria-labelledby={`kun-${at}`}><div key={at} className="dd-view">{DAY[at].view}</div><p>{DAY[at].text} <small>Ismlar va summalar namuna.</small></p></div>
  </div>
}
