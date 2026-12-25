import assert from 'node:assert/strict'
import { test } from 'node:test'
import { adrasSvg, adrasUrl, PALETTES, weave } from '../lib/adras.ts'

const keys = Object.keys(PALETTES)

test('naqsh: bir xil nom har doim bir xil mato beradi, boshqasi boshqa', () => {
  assert.equal(adrasSvg(weave('Grammatika', keys[0])), adrasSvg(weave('Grammatika', keys[0])))
  assert.notEqual(adrasSvg(weave('Grammatika', keys[0])), adrasSvg(weave('Planimetriya', keys[0])))
})

test('naqsh: yoʻllar yopiq, sonlari butun va fayl yengil', () => {
  for (const [i, key] of keys.entries()) for (const name of ['Til', 'Tikuv', `Kurs ${i}`]) {
    const w = weave(name, key), svg = adrasSvg(w)
    assert.ok(w.paths.length >= 2, `${key}/${name}: ranglar kam`)
    for (const p of w.paths) assert.ok(p.d.startsWith('M') && /z\s*$/i.test(p.d), `${key}/${name}: ochiq yoʻl`)
    assert.ok(!/NaN|Infinity|undefined/.test(svg))
    assert.ok(svg.length < 60_000, `${key}/${name}: ${svg.length} bayt`)
  }
})

test('naqsh manzili: nomdagi belgilar xavfsiz yoziladi', () => {
  assert.match(adrasUrl('nil', 'A/B? "koʻylak"'), /^\/adras\/nil\/[^/?"\s]+\?n=\d+$/)
})
