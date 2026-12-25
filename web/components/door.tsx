import type { ReactNode } from 'react'

/** Sakkiz qirrali yulduz: yonma-yon qo'yilsa, "yulduz va xoch" naqshi chiqadi. */
const star = (cx: number, cy: number, R: number, turn = 0) => `M${Array.from({ length: 16 }, (_, k) => { const a = (k * 22.5 + turn) * Math.PI / 180, r = k % 2 ? R * .7654 : R; return `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}` }).join('L')}Z`
const BIG = star(24, 24, 24), SMALL = star(24, 24, 10, 22.5)

/** O'yma: bitta chiziq uch marta, soya va yorug' tomoni bilan chiziladi. */
const Carved = ({ id }: { id: string }) => <pattern id={id} width="48" height="48" patternUnits="userSpaceOnUse">
  <rect width="48" height="48" fill="#6a3f20" /><path d={BIG} fill="#7d4d29" />
  <g fill="none" strokeWidth="2.400" strokeLinejoin="round">{[BIG, SMALL].map(d => <g key={d}><path d={d} stroke="#2c1608" transform="translate(1.200 1.400)" /><path d={d} stroke="#c08a54" transform="translate(-.8 -.9)" /><path d={d} stroke="#8f5c34" /></g>)}</g>
  <circle cx="24" cy="24" r="3" fill="#c08a54" />
</pattern>
const Panel = ({ x, y, w, h, fill }: { x: number; y: number; w: number; h: number; fill: string }) => <g>
  <rect x={x - 5} y={y - 5} width={w + 10} height={h + 10} fill="#2c1608" /><rect x={x - 5} y={y - 5} width={w + 8} height={h + 8} fill="#9a6539" /><rect x={x} y={y} width={w} height={h} fill={fill} /><rect x={x} y={y} width={w} height={h} fill="url(#eshik-soya)" /></g>

function Leaf({ side }: { side: 'l' | 'r' }) {
  const id = `oyma-${side}`, ring = side === 'l' ? 186 : 30
  return <div className={`leafdoor ${side}`}><svg viewBox="0 0 216 520" preserveAspectRatio="none" aria-hidden>
    <defs><Carved id={id} /><linearGradient id="eshik-soya" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1a0c04" stopOpacity=".5" /><stop offset=".16" stopColor="#1a0c04" stopOpacity="0" /><stop offset="1" stopColor="#1a0c04" stopOpacity=".22" /></linearGradient></defs>
    <rect width="216" height="520" fill="#74461f" /><path d="M0 0h216v3H0zM0 0h3v520H0z" fill="#b57d48" /><path d="M0 517h216v3H0zM213 0h3v520h-3z" fill="#2c1608" />
    <Panel x={22} y={22} w={172} h={72} fill={`url(#${id})`} /><Panel x={22} y={118} w={172} h={264} fill={`url(#${id})`} /><Panel x={22} y={406} w={172} h={92} fill={`url(#${id})`} />
    {[106, 394].flatMap(y => [14, 60, 108, 156, 202].map(x => <circle key={`${x}${y}`} cx={x} cy={y} r="4" fill="#e2b04a" stroke="#4a2a10" />))}
    <g transform={`translate(${ring} 250)`}><path d={star(0, 0, 15)} fill="#e2b04a" stroke="#4a2a10" /><circle cy="17" r="14" fill="none" stroke="#4a2a10" strokeWidth="6" /><circle cy="17" r="14" fill="none" stroke="#f0c767" strokeWidth="3.500" /></g>
  </svg></div>
}

/** Maktab eshigi. `open` 0 dan 1 gacha: ustoz nom yozgan sari kengroq ochiladi. Ichida shu maktabning sahifasi turadi. */
export function Door({ open = .6, children }: { open?: number; children?: ReactNode }) {
  return <div className="gate" style={{ '--open': open } as React.CSSProperties}>
    <svg className="gate-top" viewBox="0 0 460 150" preserveAspectRatio="none" aria-hidden>
      <defs><pattern id="panjara" width="34" height="34" patternUnits="userSpaceOnUse"><path d={star(17, 17, 17)} fill="none" stroke="#143029" strokeWidth="3.500" /><path d={star(17, 17, 7, 22.5)} fill="#143029" /></pattern></defs>
      <path d="M0 150V120Q30 34 230 0 430 34 460 120V150z" fill="#ffc845" /><path d="M0 150V120Q30 34 230 0 430 34 460 120V150z" fill="url(#panjara)" /><path d="M0 140h460v10H0z" fill="#5a3416" />
    </svg>
    <div className="gate-in"><div className="yard">{children}</div><Leaf side="l" /><Leaf side="r" /></div>
    <i className="gate-floor" aria-hidden />
  </div>
}
