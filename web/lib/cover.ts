import { palette, random, weave } from './adras.ts'

/**
 * Kurs muqovasi: nomiga qarab mavzusi topiladi va shu mavzuning rasmi matodan qirqib yopishtirilgandek chiziladi.
 * Har rasm oddiy shakllardan iborat, maktab naqshi esa orqa fonda yoki buyumning o'zida turadi.
 */
type Part = { d: string; fill?: string; line?: string; w?: number }
type Hues = { bg: string; light: string; sun: string; pop: string; dark: string; cloth: string }
type Scene = { parts: (h: Hues) => Part[]; words?: (h: Hues) => string; plain?: boolean; turn?: number }

const box = (x: number, y: number, w: number, h: number, r = 0) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`
const disc = (x: number, y: number, r: number, q = r) => `M${x - r} ${y}a${r} ${q} 0 1 0 ${2 * r} 0a${r} ${q} 0 1 0 ${-2 * r} 0z`
const word = (x: number, y: number, size: number, fill: string, text: string) => `<text x="${x}" y="${y}" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="${size}" text-anchor="middle" fill="${fill}">${text}</text>`

const SCENES = {
  nutq: { parts: h => [
    ...[0, 1, 2].flatMap(i => [-1, 1].map(s => ({ d: `M${200 + s * (62 + i * 24)} ${104 - i * 14}q${s * (16 + i * 5)} ${26 + i * 12} 0 ${52 + i * 26}`, line: i === 1 ? h.pop : h.sun, w: 9 }))),
    { d: 'M152 128v14a48 48 0 0 0 96 0v-14M200 190v36M164 230h72', line: h.dark, w: 10 }, { d: box(170, 54, 60, 116, 30), fill: h.pop }, { d: 'M172 92h56M172 110h56M172 128h56', line: h.light, w: 5 }] },
  imtihon: { turn: -7, parts: h => [
    { d: box(126, 44, 148, 206, 10), fill: h.light }, { d: box(168, 34, 64, 24, 8), fill: h.dark },
    ...[0, 1, 2, 3].flatMap(i => [{ d: box(144, 80 + i * 40, 24, 24, 6), fill: i === 3 ? '#0000001f' : h.pop }, { d: `M182 ${88 + i * 40}h${[68, 52, 62, 44][i]}M182 ${100 + i * 40}h${[40, 60, 30, 56][i]}`, line: '#00000038', w: 5 }]),
    ...[0, 1, 2].map(i => ({ d: `M149 ${92 + i * 40}l6 6 10-12`, line: h.light, w: 4.5 })),
    { d: 'M232 214l66-104 22 14-66 104-25 14z', fill: h.sun }, { d: 'M298 110l10-15q5-7 12-3l8 5q6 5 2 12l-10 15z', fill: h.pop }, { d: 'M232 214l22 14-25 14z', fill: h.dark }] },
  til: { parts: h => [
    { d: `${box(88, 58, 160, 112, 30)}M120 160l42 8-50 36z`, fill: h.pop }, { d: `${box(196, 134, 124, 86, 26)}M286 210l14 38-52-30z`, fill: h.sun }],
    words: h => word(168, 137, 74, h.light, 'Aa') + word(258, 194, 48, h.dark, 'Bb') },
  tenglama: { parts: h => [
    { d: box(100, 46, 200, 200, 16), fill: h.light }, { d: [1, 2, 3, 4, 5, 6].map(i => `M${100 + i * 28.5} 46v200M100 ${46 + i * 28.5}h200`).join(''), line: '#0000001a', w: 1.5 },
    { d: 'M200 58v176M112 188h176', line: h.dark, w: 5 }, { d: 'M132 66C158 272 242 272 268 66', line: h.pop, w: 11 }, { d: disc(155, 188, 11) + disc(245, 188, 11), fill: h.sun }],
    words: h => word(262, 232, 40, h.dark, 'x²') },
  shakl: { parts: h => [
    { d: 'M96 232L204 50l108 182z', fill: h.pop }, { d: disc(204, 172, 58), fill: h.light }, { d: disc(204, 172, 7), fill: h.dark }, { d: 'M204 172l41-41', line: h.dark, w: 5 },
    { d: 'M204 50v64M96 232h216', line: h.sun, w: 7 }, { d: 'M118 232a26 26 0 0 0-9-22', line: h.light, w: 5 }, { d: disc(204, 50, 10) + disc(96, 232, 10) + disc(312, 232, 10), fill: h.sun }] },
  tikuv: { plain: true, parts: h => [
    { d: 'M172 50l-30 12-36 54 26 17 22-24 4 38-46 104h176l-46-104 4-38 22 24 26-17-36-54-30-12q-28 34-56 0z', fill: h.cloth }, { d: 'M157 143h86v13h-86z', fill: h.sun }, { d: 'M172 50q28 34 56 0', line: h.dark, w: 6 },
    { d: 'M112 236h176', line: h.dark, w: 6 }, { d: 'M318 66l-34 116', line: h.dark, w: 6 }, { d: 'M318 66c26-30 44 14 14 34s-60 34-30 58 44 40 8 66', line: h.pop, w: 4.5 }] },
  kod: { parts: h => [
    { d: box(84, 56, 232, 180, 18), fill: h.dark }, { d: 'M84 88V74a18 18 0 0 1 18-18h196a18 18 0 0 1 18 18v14z', fill: h.pop }, { d: disc(106, 72, 6) + disc(126, 72, 6) + disc(146, 72, 6), fill: h.light },
    { d: 'M150 122l-36 38 36 38M250 122l36 38-36 38', line: h.sun, w: 13 }, { d: 'M218 112l-36 98', line: h.light, w: 13 }] },
  dizayn: { parts: h => [
    { d: 'M78 92Q200 12 322 92', line: h.dark, w: 5 }, { d: box(66, 80, 24, 24, 3) + box(310, 80, 24, 24, 3), fill: h.sun }, { d: disc(200, 52, 10), fill: h.dark },
    { d: 'M200 62l50 92-26 58h-48l-26-58z', fill: h.pop }, { d: 'M200 62v84', line: h.light, w: 5 }, { d: disc(200, 156, 13), fill: h.light }, { d: box(170, 218, 60, 26, 6), fill: h.sun }] },
  taom: { plain: true, parts: h => [
    ...[-1, 0, 1].map(i => ({ d: `M${200 + i * 44} 118c-20-20 20-32 0-${54 - Math.abs(i) * 8}`, line: i ? h.sun : h.pop, w: 9 })), { d: 'M168 224h64l8 24h-80z', fill: h.dark },
    { d: 'M96 140h208q-4 78-74 92h-60q-70-14-74-92z', fill: h.cloth }, { d: box(88, 130, 224, 18, 9), fill: h.sun }] },
  savdo: { parts: h => [
    ...[56, 88, 120, 158].map((t, i) => ({ d: box(98 + i * 52, 240 - t, 40, t, 7), fill: [h.sun, h.pop, h.sun, h.pop][i] })), { d: 'M86 244h228', line: h.dark, w: 7 },
    { d: 'M94 158l62-42 44 22 82-74', line: h.dark, w: 9 }, { d: 'M252 56l42-6-4 42z', fill: h.dark }] },
  musiqa: { turn: 32, plain: true, parts: h => [
    { d: box(188, 14, 24, 150, 5), fill: h.dark }, { d: 'M176 30h48M176 50h48', line: h.sun, w: 9 }, { d: 'M200 128c26 22 56 48 56 88a56 56 0 0 1-112 0c0-40 30-66 56-88z', fill: h.cloth }, { d: disc(200, 208, 15), fill: h.dark },
    { d: 'M195 22v226M205 22v226', line: h.light, w: 2.5 }, { d: box(178, 240, 44, 9, 3), fill: h.sun }] },
  surat: { parts: h => [
    { d: 'M156 90l14-28h60l14 28z', fill: h.dark }, { d: box(84, 86, 232, 148, 22), fill: h.pop }, { d: 'M84 122h232v24H84z', fill: h.dark }, { d: disc(200, 162, 60), fill: h.light }, { d: disc(200, 162, 45), fill: h.dark },
    { d: disc(200, 162, 26), fill: h.sun }, { d: disc(186, 146, 9), fill: h.light }, { d: box(272, 100, 28, 14, 5), fill: h.sun }] },
  tajriba: { parts: h => [
    { d: 'M176 54h48v62l58 100q12 28-16 30H134q-28-2-16-30l58-100z', fill: h.light }, { d: 'M153 160q24-14 47 0t48 0l32 57q10 23-13 25H133q-23-2-13-25z', fill: h.pop }, { d: box(164, 44, 72, 18, 7), fill: h.dark },
    { d: disc(178, 202, 12) + disc(216, 186, 8) + disc(232, 216, 10), fill: h.sun }, { d: disc(206, 134, 6) + disc(194, 104, 5), fill: h.pop }] },
  sport: { turn: -18, parts: h => [
    { d: box(116, 140, 168, 20, 6), fill: h.dark }, { d: box(98, 84, 34, 132, 11) + box(268, 84, 34, 132, 11), fill: h.pop }, { d: box(70, 104, 32, 92, 10) + box(298, 104, 32, 92, 10), fill: h.sun }] },
  kitob: { parts: h => [
    ...[-60, -30, 0, 30, 60].map(a => { const r = a * Math.PI / 180, s = Math.sin(r), c = Math.cos(r); return { d: `M${(200 + s * 62).toFixed(1)} ${(112 - c * 62).toFixed(1)}L${(200 + s * 86).toFixed(1)} ${(112 - c * 86).toFixed(1)}`, line: h.sun, w: 9 } }), { d: disc(200, 112, 44), fill: h.sun },
    { d: 'M200 128q-52-32-122-14v122q70-18 122 14 52-32 122-14V114q-70-18-122 14z', fill: h.dark }, { d: 'M200 122q-48-28-110-14v112q62-14 110 14z', fill: h.light }, { d: 'M200 122q48-28 110-14v112q-62-14-110 14z', fill: '#fbf4e8' },
    { d: 'M108 136q36-6 72 8M108 160q36-6 72 8M108 184q36-6 72 8M220 144q36-14 72-8M220 168q36-14 72-8M220 192q36-14 72-8', line: h.pop, w: 5 }] },
} satisfies Record<string, Scene>
export type Subject = keyof typeof SCENES

const WORDS: [Subject, RegExp][] = [
  ['nutq', /talaffuz|nutq|gapir|speaking|podkast|notiq|suxandon/], ['imtihon', /ielts|toefl|imtihon|dtm|writing|insho|cefr|\bsat\b|attestat|milliy sertifikat/],
  ['savdo', /savdo|biznes|sotuv|sotish|marketing|\bsmm\b|reklama|buxgalter|moliya|tre[iy]d|kripto|tadbirkor/],
  ['til', /\btil(i|lar|ini)?\b|grammatik|ingliz|english|arab|\brus|nemis|koreys|turk|xitoy|yapon|soz boyligi/],
  ['tikuv', /tikuv|tikish|koylak|bichish|kiyim|\bmoda|kashta|toqish/], ['taom', /pishir|oshpaz|taom|tort|\bnon\b|shirinlik|retsept|palov|qandolat/],
  ['kod', /dastur|\bkod|python|java|html|\bweb\b|\bsayt|\bit\b|robot|kompyuter|android|excel/], ['dizayn', /dizayn|figma|photoshop|illustr|grafik|rasm|logotip/],
  ['shakl', /geometr|planimetr|stereometr|uchburch|chizma/], ['tenglama', /tenglam|algebra|matem|funksiya|logarifm|integral|\bson/],
  ['musiqa', /musiq|gitara|pianino|dutor|rubob|qoshiq|vokal/], ['surat', /foto|video|montaj|kamera|mobilograf/], ['tajriba', /fizika|kimyo|biolog|tabiat|anatom|tibbiyot/], ['sport', /sport|fitnes|yoga|badan|gimnast/],
]
/** Kurs nomidan mavzuni topadi. Topilmasa, ochiq kitob chiziladi. */
export function subject(title: string): Subject {
  const t = title.toLowerCase().replace(/[ʻʼ'‘’`]/g, '')
  return WORDS.find(([, re]) => re.test(t))?.[0] ?? 'kitob'
}

export type Crop = 'tik' | 'keng'
export function coverSvg(title: string, key: string, crop?: Crop) {
  const rnd = random(`muqova ${title}`), [main, cream, a, b, dark] = palette(key).colors, deep = palette(key).deep, w = weave(title, key)
  const cloth = 'url(#a)', set: Hues[] = [
    { bg: main, light: cream, sun: b, pop: a, dark: deep, cloth }, { bg: b, light: cream, sun: a, pop: main, dark: deep, cloth },
    { bg: cream, light: '#fff', sun: b, pop: main, dark: deep, cloth }, { bg: a, light: cream, sun: b, pop: main, dark: deep, cloth }, { bg: dark, light: cream, sun: b, pop: main, dark: deep, cloth }]
  const h = set[Math.floor(rnd() * set.length)], scene: Scene = SCENES[subject(title)], parts = scene.parts(h)
  // Buyum mato ustida yo'qolib qolmasligi uchun yaxlit och hoshiya va soya bilan ajratiladi
  const rim = (color: string, more: number, extra = '') => `<g ${extra} stroke-linejoin="round" stroke-linecap="round">` + parts.map(p => `<path d="${p.d}" fill="${p.fill ? color : 'none'}" stroke="${color}" stroke-width="${(p.w ?? 0) + more}"/>`).join('') + '</g>'
  const ground = scene.plain ? `<circle cx="200" cy="150" r="126" fill="${h.sun}" opacity=".5"/>` : [
    `<circle cx="200" cy="150" r="134" fill="${cloth}"/>`, `<path d="M72 330V150q0-92 128-138 128 46 128 138v180z" fill="${cloth}"/>`,
    `<path d="M-300 178h1000v200H-300z" fill="${cloth}"/><path d="M-300 170h1000v9H-300z" fill="${h.sun}"/>`, `<path d="M-300 390V339L700-178v568z" fill="${cloth}"/>`][Math.floor(rnd() * 4)]
  const art = `${rim('#000', 13, 'opacity=".22" transform="translate(5 8)"')}${rim(h.bg === cream && !scene.plain ? '#fff' : cream, 13)}<g stroke-linejoin="round" stroke-linecap="round">`
    + parts.map(p => p.fill ? `<path d="${p.d}" fill="${p.fill}"/>` : `<path d="${p.d}" fill="none" stroke="${p.line}" stroke-width="${p.w}"/>`).join('') + `</g>${scene.words?.(h) ?? ''}`
  const [view, wide, high] = crop === 'tik' ? ['65 -30 270 360', 540, 720] : crop === 'keng' ? ['-200 0 800 300', 1200, 450] : ['0 0 400 300', 800, 600]
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" width="${wide}" height="${high}" preserveAspectRatio="xMidYMid slice"><defs>`
    + `<pattern id="a" width="${w.width}" height="${w.height}" patternUnits="userSpaceOnUse" x="${200 - w.width / 2}" y="${150 - w.height / 2}"><rect width="100%" height="100%" fill="${w.ground}"/><g transform="scale(.1)" fill-rule="evenodd">${w.paths.map(p => `<path d="${p.d}" fill="${p.color}"/>`).join('')}</g></pattern>`
    + '<pattern id="t" width="2" height="2" patternUnits="userSpaceOnUse"><path d="M0 0h1v1H0zM1 1h1v1H1z" fill="#000" opacity=".05"/></pattern></defs>'
    + `<path d="M-300-90h1000v480H-300z" fill="${h.bg}"/>${ground}<g${scene.turn ? ` transform="rotate(${scene.turn} 200 150)"` : ''}>${art}</g><path d="M-300-90h1000v480H-300z" fill="url(#t)"/></svg>`
}
export const coverUrl = (key: string, title: string, crop?: Crop) => `/muqova/${key}/${encodeURIComponent(title || 'kurs')}?n=2${crop ? `&${crop}` : ''}`
