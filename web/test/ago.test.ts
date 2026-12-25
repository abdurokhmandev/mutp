import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ago } from '../lib/format.ts'

test('yaqin vaqt: Toshkent kuni boʻyicha soʻz bilan aytiladi', () => {
  const now = new Date('2026-12-25T10:00:00+05:00'), at = (s: string) => ago(new Date(`${s}+05:00`), now)
  assert.equal(at('2026-12-25T09:59:40'), 'hozirgina')
  assert.equal(at('2026-12-25T09:35:00'), '25 daqiqa oldin')
  assert.equal(at('2026-12-25T00:10:00'), 'bugun 00:10')
  assert.equal(at('2026-12-24T23:50:00'), 'kecha 23:50')
  assert.equal(at('2026-12-22T12:00:00'), '3 kun oldin')
  assert.match(at('2026-12-01T12:00:00'), /^1-dekabr/)
})
