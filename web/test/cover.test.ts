import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PALETTES } from '../lib/adras.ts'
import { coverSvg, coverUrl, subject } from '../lib/cover.ts'

test('muqova: kurs nomidan mavzu topiladi', () => {
  for (const [title, want] of [['Grammatika asoslari', 'til'], ['IELTS Writing: Task 2', 'imtihon'], ['Talaffuz: 7 kunlik mashq', 'nutq'], ['Kvadrat tenglamalar', 'tenglama'], ['Planimetriya noldan', 'shakl'],
    ['Birinchi koʻylak: oʻlchovdan tikuvgacha', 'tikuv'], ['Ingliz tili', 'til'], ['Tilla uzuk sirlari', 'kitob'], ['Itlarni oʻrgatish', 'kitob'], ['Python noldan', 'kod'], ['Qoʻshiq aytish', 'musiqa']]) assert.equal(subject(title), want, title)
})

test('muqova: hamma mavzu va rangda butun chiziladi', () => {
  const titles = ['Nutq', 'IELTS', 'Ingliz tili', 'Algebra', 'Geometriya', 'Tikuv', 'Dasturlash', 'Dizayn', 'Oshpazlik', 'Biznes', 'Musiqa', 'Foto', 'Kimyo', 'Sport', 'Boshqa']
  assert.equal(new Set(titles.map(subject)).size, titles.length)
  for (const [i, t] of titles.entries()) {
    const key = Object.keys(PALETTES)[i % 6], crop = ([undefined, 'tik', 'keng'] as const)[i % 3], svg = coverSvg(t, key, crop)
    assert.equal(svg, coverSvg(t, key, crop)); assert.ok(!/NaN|undefined|Infinity/.test(svg), t); assert.ok(svg.length < 70_000, `${t}: ${svg.length}`)
  }
  assert.match(coverUrl('nil', 'A/B? "x"'), /^\/muqova\/nil\/[^/?"\s]+\?n=2$/)
})
