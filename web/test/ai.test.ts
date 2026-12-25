import assert from 'node:assert/strict'
import test from 'node:test'
import { cleanGift, cleanPlan, lessonAsk, lessonSchema, planAsk, seenNames, writeLesson, writePlan, type Ask, type CourseFacts } from '../lib/core/ai.ts'
import { UserError } from '../lib/errors.ts'
import { maxPoints } from '../lib/task.ts'

const course: CourseFacts = { title: 'Kasr va foiz', summary: '', level: '7-sinf', category: 'Matematika', plan: [{ title: 'Kasrlar', lessons: ['Oddiy kasr'] }] }
const task = { brief: 'Bozordan 5 ta narx yozib keling.', criteria: [{ text: 'Hisob toʻgʻri', points: 10 }], ways: ['text', 'files'], dueDays: 3, sample: 'Olma 12 000 soʻm' }
const gift = {
  minutes: 25,
  blocks: [{ type: 'heading', text: 'Foiz nima' }, { type: 'text', text: '1% yuzdan bir.' }, { type: 'note', tone: 'xato', text: '10% + 10% = 21% emas.' }, { type: 'cards', rows: [{ a: 'Foiz', b: 'Yuzdan bir' }] }],
  questions: [
    { kind: 'single', text: '200 ning 10% i?', options: [{ text: '20', correct: true }, { text: '2', correct: false }, { text: '10', correct: false }], why: '200 / 10' },
    { kind: 'match', text: 'Moslang', options: [{ text: '50%', pair: '1/2' }, { text: '25%', pair: '1/4' }], why: '' },
  ],
  task,
}

test('soʻrov tozalanadi: mavzusiz va qismsiz soʻrov oʻtmaydi', () => {
  assert.throws(() => planAsk({ topic: ' ' }), UserError)
  assert.equal(planAsk({ topic: 'Foiz', lessons: 900 }).lessons, 60)
  assert.throws(() => lessonAsk({ parts: ['narx'] }), UserError)
  assert.deepEqual(lessonAsk({ parts: ['task', 'blocks'], size: 'constructor' }), { parts: ['blocks', 'task'], size: 'orta', wish: '', source: '' })
})

test('dastur: boʻsh modul va dars tashlanadi, soʻrovda hozirgi dastur va material boradi', async () => {
  let asked = ''
  const ask: Ask = async r => { asked = r.prompt; return { modules: [{ title: 'Foiz', lessons: [{ title: 'Chegirma', goal: 'Chegirmani hisoblaydi', minutes: 20 }, { title: ' ', goal: '', minutes: 1 }] }, { title: 'Boʻsh', lessons: [] }] } }
  const plan = await writePlan(ask, course, planAsk({ topic: 'Foiz', source: 'Darslik 4-bob' }))
  assert.deepEqual(plan.modules.map(m => [m.title, m.lessons.map(l => l.title)]), [['Foiz', ['Chegirma']]])
  assert.match(asked, /Oddiy kasr/)
  assert.match(asked, /<material>\nDarslik 4-bob/)
  assert.throws(() => cleanPlan({ modules: [{ title: 'X', lessons: [] }] }), UserError)
})

test('dars: konspekt, test va uy vazifasi sayt qoidasidan oʻtadi', async () => {
  const g = await writeLesson(async () => gift, { ...course, module: 'Foiz', lesson: 'Foiz nima', now: [] }, lessonAsk({ parts: ['blocks', 'questions', 'task'] }))
  assert.equal(g.blocks.length, 4)
  assert.equal(g.questions[0].options.filter(o => o.correct).map(o => o.text).join(), '20')
  assert.equal(maxPoints(g.task!.criteria), 10)
  assert.equal(g.minutes, 25)
})

test('yaroqsiz boʻlak tashlanadi, qolgani saqlanadi', () => {
  const g = cleanGift({ ...gift, questions: [{ kind: 'single', text: 'Javobsiz', options: [{ text: 'a', correct: false }, { text: 'b', correct: false }] }, gift.questions[1]], task: { ...task, brief: '' } }, ['blocks', 'questions', 'task'])
  assert.equal(g.questions.length, 1)
  assert.equal(g.task, null)
  assert.throws(() => cleanGift({ blocks: 'x' }, ['blocks']), UserError)
})

test('ustozdan qaytgan qoralama ikkinchi marta tozalanganda hech narsa yoʻqolmaydi', () => {
  const all = ['blocks', 'questions', 'task'] as const
  const first = cleanGift(gift, [...all]), again = cleanGift(JSON.parse(JSON.stringify(first)), [...all])
  assert.deepEqual(again.blocks, first.blocks)
  assert.deepEqual(again.questions.map(q => q.text), first.questions.map(q => q.text))
  assert.deepEqual(again.task?.brief, first.task!.brief)
  assert.deepEqual(again.task?.sample, first.task!.sample)
})

test('faqat soʻralgan qism yoziladi', () => {
  assert.deepEqual(Object.keys((lessonSchema(['task']) as any).properties), ['minutes', 'task'])
  const g = cleanGift(gift, ['task'])
  assert.deepEqual([g.blocks.length, g.questions.length, !!g.task], [0, 0, true])
})

test('yozilayotgan javobdan tayyor nomlar koʻrinadi', () => {
  assert.deepEqual(seenNames('{"modules":[{"title":"Foiz \\"oson\\"","lessons":[{"title":"Cheg'), ['Foiz "oson"'])
})
