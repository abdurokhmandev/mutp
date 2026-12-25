import assert from 'node:assert/strict'
import test from 'node:test'
import { cleanBlocks, embedUrl } from '../lib/blocks.ts'
import { isHandle, parsePhone, slugify, som } from '../lib/format.ts'
import { cleanQuestions, grade, publicQuestion } from '../lib/quiz.ts'

const raw = [
  { kind: 'single', text: 'A?', options: [{ text: 'ha', correct: true }, { text: 'yoʻq' }] },
  { kind: 'multiple', text: 'B?', options: [{ text: '1', correct: true }, { text: '2', correct: true }, { text: '3' }] },
  { kind: 'short', text: 'C?', options: [{ text: 'Oʻzbekiston' }] },
  { kind: 'order', text: 'D?', options: [{ text: 'bir' }, { text: 'ikki' }, { text: 'uch' }] },
  { kind: 'match', text: 'E?', options: [{ text: 'dog', pair: 'it' }, { text: 'cat', pair: 'mushuk' }] },
  { kind: 'blank', text: 'I ___ a ___', options: [{ text: 'am' }, { text: 'boy|man' }] },
]

test('hamma tur toʻgʻri va notoʻgʻri javobni ajratadi', () => {
  const qs = cleanQuestions(raw)
  const [a, b, c, d, e, f] = qs
  const good = {
    [a.id]: a.options[0].id, [b.id]: [b.options[1].id, b.options[0].id], [c.id]: "  o'ZBEKISTON ",
    [d.id]: d.options.map(o => o.id), [e.id]: { [e.options[0].id]: 'it', [e.options[1].id]: 'Mushuk' }, [f.id]: ['AM', 'man'],
  }
  assert.equal(grade(qs, good).correct, 6)
  const bad = {
    [a.id]: a.options[1].id, [b.id]: b.options.map(o => o.id), [c.id]: '', [d.id]: d.options.map(o => o.id).reverse(),
    [e.id]: { [e.options[0].id]: 'mushuk', [e.options[1].id]: 'it' }, [f.id]: ['am'],
  }
  assert.equal(grade(qs, bad).correct, 0)
  assert.equal(grade(qs, {}).correct, 0)
})

test('oʻquvchiga javoblar yuborilmaydi', () => {
  const [, , c, d, e, f] = cleanQuestions(raw)
  const sent = JSON.stringify([c, d, e, f].map(publicQuestion))
  assert.ok(!/zbekiston|boy|correct|"pair"/.test(sent))
  const ids = publicQuestion(d).options.map(o => o.id)
  assert.deepEqual(ids, ids.toSorted())
})

test('chala savollar qaytariladi', () => {
  for (const q of [
    { kind: 'single', text: 'x', options: [{ text: 'a', correct: true }, { text: 'b', correct: true }] },
    { kind: 'blank', text: 'bir ___', options: [{ text: 'a' }, { text: 'b' }] },
    { kind: 'match', text: 'x', options: [{ text: 'a', pair: 'b' }, { text: 'c' }] },
    { kind: 'constructor', text: 'x', options: [] },
  ]) assert.throws(() => cleanQuestions([q]))
})

test('blok havolalari va video', () => {
  assert.throws(() => cleanBlocks([{ type: 'button', url: 'javascript:alert(1)', text: 'x' }]))
  assert.throws(() => cleanBlocks([{ type: 'image', url: '/f/../admin' }]))
  assert.match(embedUrl('https://youtu.be/dQw4w9WgXcQ')!, /embed\/dQw4w9WgXcQ/)
  assert.equal(embedUrl('https://evil.com/watch?v=dQw4w9WgXcQ'), null)
})

test('format', () => {
  assert.equal(som(1250000), '1 250 000 soʻm')
  assert.equal(parsePhone('90 123-45-67'), '998901234567')
  assert.equal(parsePhone('123'), null)
  assert.equal(slugify("Ingliz tili: O'rta daraja"), 'ingliz-tili-orta-daraja')
  assert.equal(slugify('Математика'), 'matematika')
  assert.ok(isHandle('dilnoza') && !isHandle('admin') && !isHandle('12345') && !isHandle('-a-'))
})
