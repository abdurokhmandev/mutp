/**
 * Adras naqshi: matn urug'idan har doim bir xil naqsh chiqadi.
 * Haqiqiy abrbandlikdagidek: shakl silliq chiziladi, keyin har bir o'rish ipi bo'yiga ozgina siljiydi.
 * Shuning uchun yon chetlar tiniq, tepa va past chetlar esa tilim-tilim patlanadi.
 */
export const PALETTES = {
  anor: { name: 'Anor', main: '#c2143c', deep: '#4b0a20', colors: ['#c2143c', '#f6efe6', '#1f2b6c', '#f2a71b', '#7d0f2c'] },
  nil: { name: 'Nil', main: '#23409f', deep: '#0d1a4d', colors: ['#23409f', '#eef1f4', '#f0a81e', '#101c4d', '#d8365a'] },
  zafaron: { name: 'Zaʼfaron', main: '#a85a00', deep: '#3f1d06', colors: ['#f0a215', '#fbf3e2', '#a3172f', '#26314f', '#d97708'] },
  firuza: { name: 'Firuza', main: '#007179', deep: '#04333d', colors: ['#00808a', '#f1f3ec', '#c2143c', '#f0b93a', '#043f4a'] },
  binafsha: { name: 'Binafsha', main: '#6a2b86', deep: '#2a0f3f', colors: ['#6a2b86', '#f7eef0', '#ee9a1f', '#d23a6c', '#33144a'] },
  tun: { name: 'Tun', main: '#35313f', deep: '#17151e', colors: ['#1c1a24', '#efebe4', '#c2143c', '#e9a72a', '#4a4658'] },
} as const
export type PaletteKey = keyof typeof PALETTES
export type Palette = { name: string; main: string; deep: string; colors: readonly string[] }

const channels = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const toHex = (c: number[]) => `#${c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`
const mix = (a: string, b: string, k: number) => { const y = channels(b); return toHex(channels(a).map((v, i) => v + (y[i] - v) * k)) }
const light = (h: string) => { const [r, g, b] = channels(h).map(v => { const c = v / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4 }); return .2126 * r + .7152 * g + .0722 * b }
export const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) }

/** Ustozning o'z rangi: "x-1f7a4d". Undan ham to'liq adras to'qiladi, tugmadagi oq yozuv o'qiladigan qilib to'qlashtiriladi. */
function custom(hex: string): Palette {
  let main = hex
  while (contrast(main, '#ffffff') < 4.6) main = mix(main, '#000000', .08)
  const [r, g, b] = channels(main)
  const cool = r >= b
  return { name: 'Oʻz rangim', main, deep: mix(main, '#0b0612', .68), colors: [hex, '#f7f0e7', cool ? '#1f2b6c' : '#c2143c', '#f2a71b', toHex([r * .42, g * .42, b * .42])] }
}
export const isPalette = (key: string) => Object.hasOwn(PALETTES, key) || /^x-[0-9a-f]{6}$/.test(key)
export const palette = (key: string): Palette => Object.hasOwn(PALETTES, key) ? PALETTES[key as PaletteKey] : isPalette(key) ? custom(`#${key.slice(2)}`) : PALETTES.anor

export function random(seed: string) {
  let h = 1779033703 ^ seed.length
  for (const c of seed) h = Math.imul(h ^ c.codePointAt(0)!, 3432918353), h = (h << 13) | (h >>> 19)
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}

type Field = (x: number, y: number) => number
/** Bir qatlam: `d` maydoni `at` dan kichik joy `c` rangiga bo'yaladi. Birlik: 1 = bo'lakning yarim eni. */
type Layer = { d: Field; at: number; c: number }

const { abs, hypot, min, max, sin, cos, PI, floor } = Math
const soft = (a: number, b: number, k: number) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k / 4 }
const oval = (cx: number, cy: number, rx: number, ry: number): Field => (x, y) => (hypot((x - cx) / rx, (y - cy) / ry) - 1) * min(rx, ry)
const romb = (cy: number, rx: number, ry: number): Field => (x, y) => (abs(x) / rx + abs(y - cy) / ry - 1) * (rx * ry) / hypot(rx, ry)
/** Yo'g'onligi o'zgarib boradigan chiziq: nuqtalar [x, y, radius]. */
const vine = (pts: number[][]): Field => (x, y) => {
  let best = 9
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay, ar] = pts[i - 1], [bx, by, br] = pts[i], ex = bx - ax, ey = by - ay
    const k = max(0, min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)))
    best = min(best, hypot(x - ax - ex * k, y - ay - ey * k) - ar - (br - ar) * k)
  }
  return best
}
const mirror = (f: Field): Field => (x, y) => f(abs(x), y)
const join = (k: number, ...fs: Field[]): Field => (x, y) => fs.reduce((d, f) => soft(d, f(x, y), k), 9)
/** Taroq: chetiga tish chiqaradi. */
const comb = (f: Field, n: number, deep: number): Field => (x, y) => f(x, y) - deep * max(0, sin(y * n * PI))
const curl = (cx: number, cy: number, from: number, turn: number, r0: number, r1: number, w0: number, w1: number) =>
  Array.from({ length: 15 }, (_, i) => { const k = i / 14, a = from + turn * k, r = r0 + (r1 - r0) * k; return [cx + r * cos(a), cy + r * sin(a), w0 + (w1 - w0) * k] })

// Ranglar: 0 zamin, 1 oq, 2..4 yo'ldosh ranglar
const rings = (d: Field, ...steps: [number, number][]): Layer[] => steps.map(([at, c]) => ({ d, at, c }))

/** Xalq naqshlari. Har biri bo'lak markazida turadi va o'ngdan chapga simmetrik. */
const MOTIFS: Record<string, () => Layer[]> = {
  anor: () => {
    const body = oval(0, .16, .5, .54), crown = mirror(vine([[.03, -.3, .1], [.1, -.5, .07], [.27, -.78, .015]])), mid = vine([[0, -.3, .1], [0, -.74, .02]])
    const all = join(.12, body, crown, mid), heart = oval(0, .18, .3, .34)
    return [...rings(comb(all, 9, .035), [.2, 4]), ...rings(all, [.15, 1], [.07, 3], [.01, 1], [-.035, 2]), ...rings(heart, [.05, 1], [0, 3]),
      ...rings(mirror(join(.01, vine([[0, -.02, .035], [0, .05, .06]]), vine([[.13, .12, .03], [.14, .2, .055]]), vine([[0, .26, .035], [0, .34, .06]]))), [0, 4])]
  },
  bodom: () => {
    const leaf = mirror(vine([[.4, .42, .23], [.46, .16, .22], [.45, -.12, .15], [.35, -.36, .09], [.2, -.5, .05], [.1, -.44, .015]]))
    const stem = join(.03, romb(-.78, .13, .2), romb(.05, .085, .3), romb(.74, .13, .22))
    return [...rings(comb(leaf, 8, .035), [.2, 4]), ...rings(leaf, [.145, 1], [.075, 3], [.015, 1], [-.03, 2]),
      ...rings(mirror(vine([[.41, .4, .1], [.45, .14, .08], [.42, -.1, .02]])), [.03, 1], [-.02, 3]), ...rings(stem, [.045, 1], [0, 2])]
  },
  oy: () => {
    const disc = oval(0, 0, .62, .72), core = oval(0, .12, .33, .36)
    return [...rings(comb(disc, 7, .05), [.13, 2]), ...rings(disc, [.08, 1], [0, 4], [-.08, 1], [-.13, 3]), ...rings(core, [.05, 1], [0, 2]),
      ...rings(oval(0, .19, .2, .2), [.03, 1], [-.02, 4]), ...rings(mirror(vine([[.12, -.42, .035], [.3, -.32, .045], [.4, -.12, .02]])), [0, 4])]
  },
  nogora: () => {
    const drum: Field = (x, y) => max((abs(x) - .13 - .5 * abs(y) ** 1.25) * .85, abs(y) - .82 + .12 * cos(x * 4))
    const waist = romb(0, .3, .27)
    return [...rings(comb(drum, 6, .05), [.15, 3]), ...rings(drum, [.1, 1], [.03, 2], [-.05, 1], [-.095, 4]),
      ...rings(waist, [.13, 1], [.07, 3], [0, 1], [-.06, 2]), ...rings((x, y) => oval(0, .62, .14, .1)(x, abs(y)), [.03, 1], [-.01, 3])]
  },
  shox: () => {
    const horn = mirror(vine([[.05, .62, .05], [.05, .1, .075], [.08, -.2, .1], ...curl(.4, -.3, PI, 5.6, .31, .1, .1, .055)]))
    const low = mirror(vine(curl(.33, .5, PI, -4.4, .27, .1, .07, .045))), all = join(.05, horn, low), top = romb(-.72, .17, .22)
    return [...rings(all, [.15, 4], [.105, 1], [.045, 3], [0, 2]), ...rings(top, [.12, 1], [.06, 2], [0, 3]), ...rings(romb(.93, .2, .16), [.05, 1], [0, 3])]
  },
  sarv: () => {
    const tree = vine([[0, .5, .27], [0, .2, .31], [0, -.2, .2], [0, -.55, .09], [0, -.84, .015]]), foot = vine([[0, .7, .06], [0, .98, .1]])
    const vein = mirror(join(.01, ...[-.3, -.04, .22, .48].map((y, i) => vine([[.0, y + .12, .028], [.08 + i * .035, y - .02, .012]]))))
    const buds = mirror(vine([[.62, .32, .05], [.66, .12, .085], [.62, -.14, .015]]))
    return [...rings(join(.08, tree, foot), [.18, 3], [.13, 1], [.055, 2], [0, 1]), ...rings(tree, [-.045, 4]), ...rings(vein, [.012, 3]), ...rings(buds, [.075, 4], [.045, 1], [0, 2])]
  },
}
/** Katta naqshlar orasidagi kichiklari. */
const FILLS: (() => Layer[])[] = [
  () => rings(romb(0, .3, .42), [.06, 1], [0, 2], [-.075, 1], [-.12, 3]),
  () => [...rings(oval(0, 0, .25, .3), [.06, 1], [0, 3], [-.07, 1], [-.11, 4])],
  () => [...rings(mirror(vine([[.02, .3, .04], [.05, .05, .1], [.24, -.26, .02]])), [.09, 1], [.035, 2]), ...rings(oval(0, -.2, .06, .1), [.02, 3])],
  () => rings((x, y) => soft(romb(-.2, .2, .22)(x, y), romb(.2, .2, .22)(x, y), .06), [.07, 1], [.01, 3], [-.07, 4]),
]

/** Bo'lak: eni THREADS ta ip, bo'yi TALL barobar. Yonma-yon va ustma-ust choksiz ulanadi. */
const THREADS = 116
export const TALL = 1.36
const ROWS = Math.round(THREADS * TALL / 2) * 2
export type Weave = { width: number; height: number; paths: { color: string; d: string }[]; ground: string }

export function weave(seed: string, key: string): Weave {
  const rnd = random(seed || 'ustozxona')
  const pick = <T,>(list: readonly T[]) => list[floor(rnd() * list.length)]
  const c = palette(key).colors, rest = [2, 3, 4].sort(() => rnd() - .5)
  const hue = [c[0], c[1], ...rest.map(i => c[i])]
  const names = Object.keys(MOTIFS), name = pick(names), size = .94 + rnd() * .1
  const main = MOTIFS[name](), fill = pick(FILLS)(), turn = rnd() < .5 ? 1 : 2
  // Tor naqshlar shaxmat tartibida ikki xil bo'lib keladi, kenglari orasiga kichigi tushadi
  const pairs = ['anor', 'oy', 'bodom', 'sarv'], paired = pairs.includes(name)
  const other = paired ? MOTIFS[rnd() < .45 ? name : pick(pairs)]() : fill

  // Iplar siljishi: bir tutam ip birga, ustiga har ipning o'zi ozgina
  const slip = new Float32Array(THREADS), waves = [1, 2, 5].map(n => [n, rnd() * 6.28, rnd()])
  for (let i = 0, left = 0, bundle = 0; i < THREADS; i++) {
    if (left-- <= 0) { left = 1 + floor(rnd() * 4); bundle = (rnd() - .5) * 3.4 }
    slip[i] = bundle + (rnd() - .5) * 2.6 + waves.reduce((v, [n, at, k]) => v + sin(i / THREADS * n * 2 * PI + at) * k * .8, 0)
  }
  const drift = (x: number) => { const i = floor(x), k = x - i, at = (n: number) => slip[((n % THREADS) + THREADS) % THREADS]; return at(i) * (1 - k) + at(i + 1) * k }

  const wrap = (v: number, n: number) => v - n * Math.round(v / n)
  const half = THREADS / 2
  // Halqalar bitta maydondan chiqadi va naqsh simmetrik: maydon bir marta, faqat yarmi hisoblanadi
  const known = new Map<Field, Float32Array>()
  const place = (l: Layer, ox: number, oy: number, k: number): Field => {
    let t = known.get(l.d)
    if (!t) {
      known.set(l.d, t = new Float32Array((half + 1) * ROWS))
      for (let j = 0; j < ROWS; j++) for (let i = 0; i <= half; i++) {
        const u = i / half / k, v = wrap(j / half, 2 * TALL), w = v > 0 ? v - 2 * TALL : v + 2 * TALL
        t[j * (half + 1) + i] = min(l.d(u, v / k), l.d(u, w / k))
      }
    }
    const grid = t
    return (x, y) => grid[((y - oy) % ROWS + ROWS) % ROWS * (half + 1) + abs(wrap(x - ox, THREADS))] - l.at
  }
  const lay = (ls: Layer[], ox: number, oy: number, k: number, shift = 0) => { known.clear(); return ls.map(l => ({ c: l.c > 1 ? 2 + (l.c - 2 + shift) % 3 : l.c, f: place(l, ox, oy, k) })) }
  const paths = [
    ...(paired ? [...lay(fill, half, 0, .5, 1), ...lay(fill, 0, ROWS / 2, .5, 1)] : lay(fill, 0, ROWS / 2, name === 'nogora' ? 1.15 : .55, turn)),
    ...lay(other, 0, 0, paired ? size * .94 : name === 'shox' ? 1.35 : .95, turn), ...lay(main, half, ROWS / 2, size * (paired ? .94 : 1.04))]
    .map(({ c, f }) => ({ color: hue[c], d: outline(f, drift) }))
  return { width: THREADS, height: ROWS, ground: hue[0], paths }
}

/** Maydonning nol chizig'ini yopiq yo'llarga aylantiradi (marching squares), chetdan biroz oshirib. */
function outline(f: Field, drift: (x: number) => number) {
  const P = 8, W = THREADS + 2 * P, H = ROWS + 2 * P, v = new Float32Array(W * H)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) v[j * W + i] = i && j && i < W - 1 && j < H - 1 ? f(i - P, j - P) : 1
  const next = new Map<number, number>(), across = (i: number, j: number) => (j * W + i) * 2, down = (i: number, j: number) => (j * W + i) * 2 + 1
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const k = j * W + i, code = (v[k] < 0 ? 8 : 0) | (v[k + 1] < 0 ? 4 : 0) | (v[k + W + 1] < 0 ? 2 : 0) | (v[k + W] < 0 ? 1 : 0)
    if (code === 0 || code === 15) continue
    const N = across(i, j), S = across(i, j + 1), L = down(i, j), R = down(i + 1, j)
    for (const [a, b] of ({ 1: [[S, L]], 2: [[R, S]], 3: [[R, L]], 4: [[N, R]], 5: [[N, L], [S, R]], 6: [[N, S]], 7: [[N, L]], 8: [[L, N]], 9: [[S, N]], 10: [[L, S], [R, N]], 11: [[R, N]], 12: [[L, R]], 13: [[S, R]], 14: [[L, S]] } as Record<number, number[][]>)[code]) next.set(a, b)
  }
  const spot = (e: number) => {
    const k = e >> 1, i = k % W, j = floor(k / W), a = v[k], b = v[e & 1 ? k + W : k + 1], t = a / (a - b)
    const x = i - P + (e & 1 ? 0 : t), y = j - P + (e & 1 ? t : 0)
    return [Math.round(x * 10), Math.round((y + drift(x)) * 10)]
  }
  let d = ''
  while (next.size) {
    const start = next.keys().next().value!, pts: number[][] = []
    for (let e: number | undefined = start; e !== undefined && next.has(e);) { const to: number = next.get(e)!; next.delete(e); pts.push(spot(e)); e = to }
    // Bir chiziqda yotgan nuqtalar tashlanadi
    const keep = pts.filter((p, n) => { const a = pts[(n || pts.length) - 1], b = pts[(n + 1) % pts.length]; return abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 7 })
    if (keep.length < 3) continue
    let [x, y] = keep[0]; d += `M${x} ${y}l`
    d += keep.slice(1).map(([a, b]) => { const s = `${a - x} ${b - y}`; x = a; y = b; return s }).join(' ') + 'z'
  }
  return d
}

/** Muqova: bir necha bo'lak yonma-yon, ustida ip to'qimasi va ipak jilosi. */
export function adrasSvg(w: Weave, width = 250, height = 188) {
  const body = w.paths.map(p => `<path d="${p.d}" fill="${p.color}"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid slice"><defs>`
    + `<pattern id="a" width="${w.width}" height="${w.height}" patternUnits="userSpaceOnUse" x="${width / 2 - w.width / 2}" y="${height / 2 - w.height / 2}"><rect width="100%" height="100%" fill="${w.ground}"/><g transform="scale(.1)" fill-rule="evenodd">${body}</g></pattern>`
    + '<pattern id="t" width="1" height="2" patternUnits="userSpaceOnUse"><path d="M0 0h.35v2h-.35z" fill="#000" opacity=".1"/><path d="M0 0h1v.4h-1z" fill="#fff" opacity=".07"/></pattern>'
    + '<linearGradient id="s" x2="1" y2=".35"><stop offset=".1" stop-color="#fff" stop-opacity="0"/><stop offset=".32" stop-color="#fff" stop-opacity=".17"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset=".78" stop-color="#000" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity=".08"/></linearGradient></defs>'
    + ['a', 't', 's'].map(id => `<rect width="100%" height="100%" fill="url(#${id})"/>`).join('') + '</svg>'
}
/** Naqsh rasmi manzili. `n` o'zgarsa, brauzer eski naqshni xotirasidan olmaydi. */
export const adrasUrl = (key: string, seed: string) => `/adras/${key}/${encodeURIComponent(seed || 'ustozxona')}?n=2`
