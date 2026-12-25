import { adrasUrl } from '@/lib/adras'
import { shift } from '@/lib/core/cabinet'

/** O'zlashtirish chizig'i: o'tilgan qismi to'qilgan mato. */
export const Weave = ({ percent, seed, palette, label = 'Oʻzlashtirish' }: { percent: number; seed: string; palette: string; label?: string }) => (
  <span className="weave" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
    <i style={{ width: `${percent}%`, backgroundImage: `url("${adrasUrl(palette, seed)}")` }} /></span>
)

/** Kurs matosi: har dars bir bo'lak. O'tilgani to'qilgan, qolgani hali ip. Dastur ro'yxati yonida turgani uchun faqat bezak. */
export const Strip = ({ lessons, seed, palette }: { lessons: { on: boolean; now: boolean; fresh: boolean }[]; seed: string; palette: string }) => (
  <div className="strip" aria-hidden>{lessons.map((l, i) => <span key={i} className={l.now ? 'now' : undefined}>
    {l.on && <i className={l.fresh ? 'fresh' : undefined} style={{ backgroundImage: `url("${adrasUrl(palette, seed)}")`, backgroundPosition: `${lessons.length > 1 ? i / (lessons.length - 1) * 100 : 0}% 42%`, backgroundSize: `${lessons.length * 100}% auto` }} />}</span>)}</div>
)

const MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek']
/** Yarim yillik faollik: har o'qilgan kun matoning bir katagini ochadi. */
export function YearCloth({ activity, today, seed, palette, weeks = 26 }: { activity: Map<string, number>; today: string; seed: string; palette: string; weeks?: number }) {
  const row = (d: string) => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7
  const first = shift(today, -row(today) - (weeks - 1) * 7), step = 16, size = 13
  const cells = Array.from({ length: weeks * 7 }, (_, i) => ({ day: shift(first, i), x: Math.floor(i / 7) * step, y: (i % 7) * step })).filter(c => c.day <= today)
    .map(c => ({ ...c, n: activity.get(c.day) ?? 0 }))
  const on = cells.filter(c => c.n), w = weeks * step - 3, h = 7 * step - 3
  const rect = (c: (typeof cells)[number]) => <rect key={c.day} x={c.x} y={c.y} width={size} height={size} rx={3} />
  const heads = cells.filter((c, i) => c.y === 0 && c.day.slice(8) <= '07' && i < cells.length - 7)
  const cloth = (key: string, list: typeof cells, opacity: number) => <g key={key}><clipPath id={key}>{list.map(rect)}</clipPath>
    <image href={adrasUrl(palette, seed)} width={w} height={h} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${key})`} opacity={opacity} /></g>
  return <svg className="yearcloth" viewBox={`0 0 ${w} ${h + 18}`} role="img" aria-label={`Oxirgi ${weeks} haftada ${on.length} kun oʻqigansiz`}>
    <g className="bare">{cells.map(rect)}</g>
    {cloth('kun-kam', on.filter(c => c.n < 3), .55)}{cloth('kun-kop', on.filter(c => c.n >= 3), 1)}
    <g fill="transparent">{cells.map(c => <rect key={c.day} x={c.x} y={c.y} width={size} height={size}><title>{`${Number(c.day.slice(8))}-${MONTHS[Number(c.day.slice(5, 7)) - 1]}: ${c.n ? `${c.n} ta ish` : 'oʻqilmagan'}`}</title></rect>)}</g>
    {heads.map(c => <text key={c.day} x={c.x} y={h + 15}>{MONTHS[Number(c.day.slice(5, 7)) - 1]}</text>)}
  </svg>
}
