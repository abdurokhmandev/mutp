import { palette } from './adras.ts'
import { cross, hex, picture, unit, type V3 } from './gl.ts'

/**
 * 3D buyumlar: har biri formuladan yasaladi, tayyor model fayli yuklanmaydi.
 * Nuqta: joy 3, yo'nalish 3, rasm 2, rang 3, rasm ulushi 1, yaltirash 1.
 */
export const STRIDE = 13
export type Mesh = { data: number[]; idx: number[]; size: number }
type Skin = { c?: V3 | ((u: number, v: number) => V3); tex?: number; gloss?: number; uv?: (u: number, v: number, p: V3) => [number, number] }
const { sin, cos, PI, abs, hypot, max, min } = Math

function patch(m: Mesh, f: (u: number, v: number) => V3, nu: number, nv: number, { c = [1, 1, 1], tex = 0, gloss = .2, uv = (u, v) => [u, v] }: Skin) {
  const at = m.data.length / STRIDE, e = .001
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, v = j / nv, p = f(u, v), su = u > .5 ? -e : e, sv = v > .5 ? -e : e, a = f(u + su, v), b = f(u, v + sv)
    const n = cross([a[0] - p[0], a[1] - p[1], a[2] - p[2]].map(x => x / su) as V3, [b[0] - p[0], b[1] - p[1], b[2] - p[2]].map(x => x / sv) as V3)
    m.data.push(...p, ...(hypot(...n) > 1e-7 ? unit(n) : [0, 1, 0] as V3), ...uv(u, v, p), ...(typeof c === 'function' ? c(u, v) : c), tex, gloss)
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = at + i * (nv + 1) + j, b = a + nv + 1; m.idx.push(a, b, a + 1, b, b + 1, a + 1) }
}
/** Quti: har yuzi alohida, qirralari o'tkir. */
function box(m: Mesh, [x, y, z]: V3, [w, h, d]: V3, skin: Skin) {
  const s: [V3, V3, V3][] = [[[0, 0, d], [w, 0, 0], [0, h, 0]], [[0, 0, -d], [-w, 0, 0], [0, h, 0]], [[w, 0, 0], [0, 0, -d], [0, h, 0]], [[-w, 0, 0], [0, 0, d], [0, h, 0]], [[0, h, 0], [w, 0, 0], [0, 0, -d]], [[0, -h, 0], [w, 0, 0], [0, 0, d]]]
  for (const [n, a, b] of s) patch(m, (u, v) => [0, 1, 2].map(i => [x, y, z][i] + n[i] + a[i] * (u * 2 - 1) + b[i] * (v * 2 - 1)) as V3, 1, 1, skin)
}
/** Charxda yo'nilgan shakl: [radius, balandlik] nuqtalari. */
function lathe(m: Mesh, prof: number[][], skin: Skin, around = 48, bend = (r: number, _a: number, _v: number) => r) {
  const at = (v: number, k: 0 | 1) => {
    const x = max(0, min(1, v)) * (prof.length - 1), i = min(prof.length - 2, Math.floor(x)), t = x - i, g = (n: number) => prof[max(0, min(prof.length - 1, n))][k]
    const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]
    return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
  }
  patch(m, (u, v) => { const a = u * 2 * PI, r = bend(max(0, at(v, 0)), a, v); return [r * cos(a), at(v, 1), r * sin(a)] }, around, (prof.length - 1) * 5, skin)
}
const dim = (c: V3, k: number) => c.map(x => x * k) as V3
const blend = (a: V3, b: V3, k: number) => a.map((x, i) => x + (b[i] - x) * k) as V3
const WOOD: V3 = [.86, .64, .4], CREAM: V3 = [.98, .95, .88]

export type Shape = 'kitob' | 'anor' | 'galtak' | 'qalam' | 'doppi' | 'piyola' | 'muhr' | 'top'
export function build(shape: Shape, key: string): Mesh {
  const m: Mesh = { data: [], idx: [], size: 1 }, colors = palette(key).colors.map(hex), main = hex(palette(key).main)
  if (shape === 'kitob') {
    const uv = (_u: number, _v: number, p: V3): [number, number] => [(p[0] + .77) / 1.6 * .996 + .002, (1.05 - p[1]) / 2.1 * .996 + .002]
    for (const z of [.2, -.2]) box(m, [.03, 0, z], [.8, 1.05, .035], { tex: 1, gloss: .25, uv })
    patch(m, (u, v) => { const a = PI / 2 + u * PI; return [-.74 + .16 * cos(a), v * 2.1 - 1.05, .235 * sin(a)] }, 12, 1, { c: dim(main, .8), gloss: .3 })
    // Varaqlar: chetidan ingichka chiziqlar ko'rinadi
    box(m, [0, 0, 0], [.77, .99, .165], { c: CREAM, tex: .001, gloss: 0 })
    for (let i = 0; i < 9; i++) box(m, [.0, 0, -.14 + i * .035], [.776, .996, .004], { c: dim(CREAM, .74), gloss: 0 })
    box(m, [.42, -1.1, .02], [.045, .16, .004], { c: colors[3], gloss: .4 })
    m.size = 1.25
  } else if (shape === 'anor') {
    const skin: Skin = { c: (u, v) => blend(blend([.78, .07, .16], [.93, .5, .16], max(0, sin(u * 6.28 + 1) * .5 - .1) + max(0, v - .78) * .6), [.4, .03, .09], max(0, .2 - v) * 2), gloss: .85 }
    lathe(m, [[0, -.9], [.38, -.86], [.76, -.56], [.93, -.08], [.84, .4], [.52, .74], [.25, .84], [.2, .95]], skin, 60, (r, a) => r * (1 + .035 * cos(a * 6)))
    // Toji: olti tishli
    patch(m, (u, v) => { const a = u * 2 * PI, tip = abs(cos(a * 3)) ** 1.6, r = .19 + v * (.05 + .13 * tip); return [r * cos(a), .9 + v * (.1 + .3 * tip), r * sin(a)] }, 72, 6, { c: (_u, v) => blend([.72, .1, .14], [.95, .62, .2], v), gloss: .3 })
    lathe(m, [[.2, .93], [.1, .9], [0, .89]], { c: [.42, .16, .06], gloss: 0 }, 24)
    m.size = 1.05
  } else if (shape === 'galtak') {
    for (const s of [1, -1]) lathe(m, [[.16, .95 * s], [.6, .95 * s], [.68, .88 * s], [.68, .78 * s], [.6, .7 * s], [.3, .66 * s]], { c: (_u, v) => dim(WOOD, 1 - .18 * abs(sin(v * 22))), gloss: .35 }, 40)
    lathe(m, [[.17, .955], [.13, .9], [.12, 0], [.13, -.9], [.17, -.955]], { c: dim(WOOD, .45), gloss: 0 }, 20)
    // Ip o'ramlari: qiya ariqchalar
    const rows = 26
    patch(m, (u, v) => { const a = u * 2 * PI, y = (v * 2 - 1) * .69, r = .5 + .07 * cos(y * 1.9) + .018 * abs(sin((v * rows + u) * PI)); return [r * cos(a), y, r * sin(a)] }, 40, rows * 5, { c: (u, v) => dim(main, .72 + .4 * abs(sin((v * rows + u) * PI))), gloss: .55 })
    m.size = 1
  } else if (shape === 'qalam') {
    const side = (r: number, y0: number, y1: number, r1: number, skin: Skin) => { for (let i = 0; i < 6; i++) patch(m, (u, v) => { const p = [0, 1].map(k => { const a = (i + k) * PI / 3, q = r + (r1 - r) * v; return [q * cos(a), q * sin(a)] }); return [p[0][0] + (p[1][0] - p[0][0]) * u, y0 + (y1 - y0) * v, p[0][1] + (p[1][1] - p[0][1]) * u] }, 2, 4, skin) }
    side(.2, -.95, 1.05, .2, { c: main, gloss: .7 }); side(.202, .82, .9, .202, { c: colors[3], gloss: .6 })
    side(.2, -.95, -1.32, .065, { c: WOOD, gloss: .1 }); side(.066, -1.32, -1.5, .004, { c: [.16, .13, .18], gloss: .6 })
    lathe(m, [[.2, 1.04], [.205, 1.08], [.19, 1.2], [.205, 1.32], [.2, 1.34]], { c: [.93, .74, .34], gloss: .95 }, 24)
    lathe(m, [[.19, 1.32], [.2, 1.5], [.14, 1.6], [0, 1.62]], { c: [.93, .5, .52], gloss: .1 }, 24)
    m.size = 1.35
  } else if (shape === 'doppi') {
    // To'rt qirrali do'ppi: ustida to'rt bodom, gardishida mehrobchalar
    const edge = (a: number) => .98 / (abs(cos(a)) ** 5 + abs(sin(a)) ** 5) ** .2
    patch(m, (u, v) => { const a = u * 2 * PI, r = v * edge(a), ridge = abs(sin(2 * a)) ** 10; return [r * cos(a), .28 + .5 * (1 - v ** 2.4) + .07 * ridge * v * (1.25 - v) * 3, r * sin(a)] }, 96, 18, { tex: 1, gloss: .12, uv: (_u, _v, p) => [p[0] * .44 + .5, .33 + p[2] * .3] })
    patch(m, (u, v) => { const a = u * 2 * PI, r = edge(a) * (1 + .03 * sin(v * PI)); return [r * cos(a), .28 - v * .58, r * sin(a)] }, 96, 5, { tex: 1, gloss: .12, uv: (u, v) => [u * 4, .7 + v * .28] })
    patch(m, (u, v) => { const a = u * 2 * PI, r = edge(a) * (.97 - v * .02); return [r * cos(a), -.3 + v * .5, r * sin(a)] }, 64, 2, { c: [.45, .07, .14], gloss: .1 })
    m.size = 1.15
  } else if (shape === 'piyola') {
    lathe(m, [[.4, -.62], [.42, -.52], [.4, -.47], [.62, -.36], [.86, -.06], [.98, .32], [1.04, .56]], { tex: 1, gloss: 1, uv: (u, v) => [u * 6, v] }, 64)
    lathe(m, [[1.04, .56], [1.03, .585], [1, .56], [.93, .32], [.8, -.04], [.56, -.31], [0, -.4]], { c: (_u, v) => v < .22 ? [.9, .7, .28] : [.97, .97, .96], gloss: 1 }, 64)
    lathe(m, [[.4, -.62], [.34, -.62], [.32, -.5], [0, -.49]], { c: [.93, .93, .92], gloss: .7 }, 40)
    m.size = 1.1
  } else if (shape === 'muhr') {
    // Tilla muhr: gardishi to'lqinli, ichida sakkiz qirrali girih yulduzi, ostida ikki lenta
    const GOLD: V3 = [.93, .66, .2], rim = (a: number) => .98 + .035 * cos(a * 24)
    const star = (a: number, r: number) => { const k = (off: number) => { const q = abs(((a + off) % (PI / 2) + PI / 2) % (PI / 2) - PI / 4); return r * cos(q) }; return min(max(k(0), k(PI / 4)), 9) }
    const rise = (a: number, r: number) => { const s = star(a, r); return .1 + (r > .8 ? .05 * sin(min(1, (r - .8) / .18) * PI) : 0) + .06 * max(0, 1 - abs(s - .56) * 16) + .07 * max(0, 1 - (r / .3) ** 2) }
    for (const s of [1, -1]) patch(m, (u, v) => { const a = u * 2 * PI, r = v * rim(a); return [r * cos(a) * s, r * sin(a), rise(a, r) * s] }, 144, 40, { c: (u, v) => { const k = star(u * 2 * PI, v * .98); return blend(GOLD, k < .53 ? main : dim(GOLD, .82), k < .53 && v > .3 ? .85 : v > .3 && v < .8 ? .6 : 0) }, gloss: .95 })
    patch(m, (u, v) => { const a = u * 2 * PI, r = rim(a); return [r * cos(a), r * sin(a), .1 - .2 * v] }, 144, 1, { c: dim(GOLD, .8), gloss: .8 })
    for (const s of [1, -1]) patch(m, (u, v) => { const x = (u - .5) * .44, y = -.55 - v * (1.05 - .16 * (1 - abs(u - .5) * 2)); return [x + s * (.1 + v * .42), y, -.13 + .06 * sin(v * 5 + s) - .02 * (s + 1)] }, 6, 14, { c: (u) => u < .12 || u > .88 ? GOLD : dim(main, .95), gloss: .35 })
    m.size = 1.25
  } else {
    // Mato topi: tik turadi, uchidan o'ram qatlamlari, oldidan bir etak osilib turadi
    const R = .52, H = 1.55, uv = (u: number, v: number): [number, number] => [v * 2 * H * .52, u * 2]
    const line = (k: number): V3 => { const q = (k * 13) % 1; return q < .2 ? dim(colors[1], .9) : dim(colors[[0, 2, 3, 0, 4][Math.floor(k * 13) % 5]], .55 + .45 * q) }
    patch(m, (u, v) => { const a = u * 2 * PI, r = R + .012 * sin(v * 9 + a * 2); return [r * cos(a), (v * 2 - 1) * H, r * sin(a)] }, 48, 10, { tex: 1, gloss: .3, uv })
    for (const s of [1, -1]) patch(m, (u, v) => { const a = u * 2 * PI, r = .1 + (R - .1) * v; return [r * cos(a), s * (H - .01 + .02 * abs(sin(v * 13 * PI))), r * sin(a)] }, 40, 52, { c: (u, v) => line(max(0, v * .98 + u * .02)), gloss: .1 })
    for (const s of [1, -1]) lathe(m, [[.12, H * s], [.11, (H + .09) * s], [.07, (H + .09) * s], [.06, H * s]], { c: WOOD, gloss: .1 }, 20)
    patch(m, (u, v) => { const k = u * 1.05, a = 1.2 - .2 * k; return [R * cos(a) + k * 1.0, (v * 2 - 1) * H - .1 * k * k, R * sin(a) + .06 + .13 * sin(k * 5 + v * 1.4) * k + .1 * k] }, 28, 12, { tex: 1, gloss: .35, uv: (u, v) => [v * 2 * H * .52, -u * .78 + .38] })
    m.size = 1.7
  }
  return m
}

/** Buyum sirtidagi rasm. */
export function skin(shape: Shape, key: string, seed: string): HTMLCanvasElement {
  if (shape === 'kitob' || shape === 'top') return picture(seed, key, 5)
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 512
  const almond = (x: number, y: number, s: number, turn: number, fill: string, vein: string) => {
    g.save(); g.translate(x, y); g.rotate(turn); g.scale(s, s)
    const leaf = (k: number) => { g.beginPath(); g.moveTo(0, 34 * k); g.bezierCurveTo(34 * k, 34 * k, 32 * k, -8 * k, 10 * k, -28 * k); g.bezierCurveTo(4 * k, -34 * k, -8 * k, -40 * k, -18 * k, -32 * k); g.bezierCurveTo(-8 * k, -30 * k, -8 * k, -22 * k, -14 * k, -12 * k); g.bezierCurveTo(-34 * k, 8 * k, -26 * k, 34 * k, 0, 34 * k) }
    leaf(1); g.fillStyle = fill; g.fill(); leaf(.68); g.strokeStyle = vein; g.lineWidth = 3; g.stroke()
    g.fillStyle = vein; for (const [a, b] of [[0, 16], [-8, 2], [8, 2], [2, -10]]) { g.beginPath(); g.arc(a, b, 3, 0, 7); g.fill() }
    g.restore()
  }
  if (shape === 'doppi') {
    g.fillStyle = '#16121c'; g.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 4; i++) { const a = i * PI / 2; almond(256 + 112 * cos(a), 169 + 77 * sin(a), 1.35, a + PI / 2, '#f6f1e6', '#16121c') }
    g.strokeStyle = '#f6f1e6'; g.lineWidth = 3
    for (let x = 0; x <= 512; x += 128) { g.beginPath(); g.moveTo(x - 58, 486); g.lineTo(x - 58, 432); g.quadraticCurveTo(x, 340, x + 58, 432); g.lineTo(x + 58, 486); g.stroke(); almond(x, 446, .62, 0, '#f6f1e6', '#16121c') }
    g.fillRect(0, 490, 512, 22); g.fillStyle = '#f6f1e6'; g.fillRect(0, 494, 512, 4)
  } else {
    // Piyola: ko'k zamin, oq paxta guli, tilla hoshiya
    g.fillStyle = '#173d9c'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#f7f6f2'; g.fillRect(0, 0, 512, 150); g.fillStyle = '#d9a63a'; g.fillRect(0, 150, 512, 10); g.fillRect(0, 478, 512, 34)
    g.fillStyle = '#fbfaf6'; for (let i = 0; i < 5; i++) { const a = -PI / 2 + (i - 2) * .72; g.beginPath(); g.ellipse(256 + 62 * cos(a), 330 + 62 * sin(a), 40, 52, a + PI / 2, 0, 7); g.fill() }
    g.fillStyle = '#d9a63a'; g.beginPath(); g.arc(256, 340, 26, 0, 7); g.fill(); g.strokeStyle = '#fbfaf6'; g.lineWidth = 9
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(256, 370); g.quadraticCurveTo(256 + s * 60, 450, 256 + s * 150, 420); g.stroke(); g.beginPath(); g.ellipse(256 + s * 196, 400, 46, 18, -s * .5, 0, 7); g.fillStyle = '#fbfaf6'; g.fill() }
  }
  return c
}
