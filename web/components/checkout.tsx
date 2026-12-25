'use client'
import { useState } from 'react'
import { buy, checkPromo } from '@/app/actions'
import { day, showCard, som } from '@/lib/format'
import { sumParts } from '@/lib/parts'
import { Copy, FileDrop, Form } from './form'

const Steps = ({ amount, card, holder }: { amount: number; card: string; holder: string }) => <ol className="steps">
  <li><div className="stack">
    <h3>Bank ilovangizdan aynan {som(amount)} oʻtkazing</h3>
    <div className="panel stack"><p className="card-no">{showCard(card)}</p><div className="row between"><span className="mute">{holder}</span><Copy text={card}>Raqamni nusxalash</Copy></div></div>
  </div></li>
  <li><div className="stack">
    <h3>Chekni yuklang</h3>
    <FileDrop name="receipt" access="receipt" accept="image/jpeg,image/png,image/webp,application/pdf" label="Chek rasmini tanlang" hint="JPG, PNG, WEBP yoki PDF, 8 MB gacha" />
    <p className="small mute">Chekda summa, sana va karta oxirgi raqamlari koʻrinsin. Uni faqat ustoz jamoasi koʻradi.</p>
  </div></li>
</ol>
const Way = ({ on, set, title, text, price }: { on: boolean; set: () => void; title: string; text: string; price: string }) => <label className="tariff"><input type="radio" name="usul" checked={on} onChange={set} /><span className="stack tight"><span className="row between"><strong>{title}</strong><span className="price">{price}</span></span><span className="mute small">{text}</span></span></label>

/** Promokod va bo'lib to'lash summani shu yerda o'zgartiradi; yakuniy hisobni baribir server qiladi. */
export function Checkout({ courseId, tariff, card, holder, source, today }: { courseId: number; tariff: { id: number; price: number; parts: number; partDays: number }; card: string; holder: string; source: string; today: string }) {
  const [typed, setTyped] = useState(''), [promo, setPromo] = useState<{ code: string; percent: number; amount: number } | null>(null)
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [split, setSplit] = useState(false)
  const total = promo?.amount ?? tariff.price, amount = split ? sumParts(total, tariff.parts, 0, 1) : total
  const apply = async () => {
    if (!typed.trim()) return
    setBusy(true); setError('')
    try { const r = await checkPromo(courseId, tariff.id, typed); if ('error' in r) setError(r.error); else setPromo(r) } catch { setError('Tekshirib boʻlmadi. Internetni tekshiring.') }
    setBusy(false)
  }
  return <div className="stack loose">
    {tariff.parts > 1 && <fieldset className="ways"><legend>Qanday toʻlaysiz?</legend>
      <Way on={!split} set={() => setSplit(false)} title="Toʻliq" text="Bir marta toʻlaysiz" price={som(total)} />
      <Way on={split} set={() => setSplit(true)} title={`${tariff.parts} qismga boʻlib`} text={`Har ${tariff.partDays} kunda bittadan, ustama yoʻq`} price={`${som(sumParts(total, tariff.parts, 0, 1))}dan`} /></fieldset>}
    <div className="panel stack">
      <div className="row between"><span>{split ? 'Hozir toʻlanadi' : 'Toʻlanadigan summa'}</span><span className="row" style={{ alignItems: 'baseline' }}>{promo && !split && <span className="old num">{som(tariff.price)}</span>}<span className="price big">{som(amount)}</span></span></div>
      {split && <ol className="schedule">{Array.from({ length: tariff.parts }, (_, i) => <li key={i} className={i ? undefined : 'now'}><span>{i ? day(new Date(Date.parse(today) + i * tariff.partDays * 86400_000)) : 'Bugun'}</span><strong className="num">{som(sumParts(total, tariff.parts, i, i + 1))}</strong></li>)}</ol>}
      {promo ? <p className="row between"><span className="tag ok">{promo.code}: −{promo.percent}%</span><button type="button" className="link small" onClick={() => { setPromo(null); setTyped('') }}>Olib tashlash</button></p>
        : <details className="fold" open={error ? true : undefined}><summary>Promokodim bor</summary><div className="row" style={{ marginTop: 12, flexWrap: 'nowrap' }}>
          <input className="in" value={typed} onChange={e => setTyped(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); apply() } }} aria-label="Promokod" autoComplete="off" autoCapitalize="characters" maxLength={20} style={{ textTransform: 'uppercase' }} />
          <button type="button" className="btn line" disabled={busy} onClick={apply}>Qoʻllash</button></div>
          {error && <p className="note bad" role="alert" style={{ marginTop: 10 }}>{error}</p>}</details>}
    </div>
    <Form action={buy.bind(null, courseId, tariff.id)} submit="Chekni yuborish" button="btn big">
      <input type="hidden" name="promo" value={promo?.code ?? ''} /><input type="hidden" name="source" value={source} />{split && <input type="hidden" name="split" value="1" />}
      <Steps amount={amount} card={card} holder={holder} />
    </Form>
  </div>
}

/** Rejadagi navbatdagi qism yoki qolganini birdan. */
export function NextPart({ courseId, plan, card, holder }: { courseId: number; plan: { paid: number; parts: number; next: number; left: number }; card: string; holder: string }) {
  const last = plan.paid + 1 === plan.parts, [rest, setRest] = useState(false), amount = rest ? plan.left : plan.next
  return <div className="stack loose">
    {!last && <fieldset className="ways"><legend>Qancha toʻlaysiz?</legend>
      <Way on={!rest} set={() => setRest(false)} title={`${plan.paid + 1}-qism`} text={`Yana ${plan.parts - plan.paid - 1} ta qism qoladi`} price={som(plan.next)} />
      <Way on={rest} set={() => setRest(true)} title="Qolganini birdan" text="Boshqa toʻlov boʻlmaydi" price={som(plan.left)} /></fieldset>}
    <Form action={buy.bind(null, courseId, 0)} submit="Chekni yuborish" button="btn big">{rest && <input type="hidden" name="rest" value="1" />}<Steps amount={amount} card={card} holder={holder} /></Form>
  </div>
}
