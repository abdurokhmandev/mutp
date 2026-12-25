import assert from 'node:assert/strict'
import test, { afterEach, beforeEach, mock } from 'node:test'
import { sendTelegram } from '../lib/telegram.ts'

let status = 200
const calls: { url: string; body: any }[] = []
beforeEach(() => {
  status = 200; calls.length = 0
  process.env.TELEGRAM_BOT_TOKEN = 'sinov'
  process.env.SITE_URL = 'https://sayt.test'
  mock.method(globalThis, 'fetch', async (url: string, o: RequestInit) => { calls.push({ url, body: JSON.parse(o.body as string) }); return new Response('{}', { status }) })
})
afterEach(() => mock.restoreAll())

test('xabar matni va saytga olib boradigan tugma', async () => {
  await sendTelegram('7', 'Salom', '/oqish')
  assert.equal(calls[0].url, 'https://api.telegram.org/botsinov/sendMessage')
  assert.equal(calls[0].body.chat_id, '7')
  assert.equal(calls[0].body.reply_markup.inline_keyboard[0][0].url, 'https://sayt.test/oqish')
})
test('lokal manzilga tugma qoʻyilmaydi, bot sozlanmagan boʻlsa soʻrov ketmaydi', async () => {
  process.env.SITE_URL = 'http://localhost:3000'
  await sendTelegram('7', 'Salom', '/oqish')
  assert.equal(calls[0].body.reply_markup, undefined)
  delete process.env.TELEGRAM_BOT_TOKEN
  await sendTelegram('7', 'Salom', '/oqish')
  assert.equal(calls.length, 1)
})
test('botni bloklagan odam xato hisoblanmaydi, boshqa xato logga tushadi', async () => {
  const log = mock.method(console, 'error', () => {})
  status = 403
  await sendTelegram('7', 'Salom', '/')
  assert.equal(log.mock.callCount(), 0)
  status = 401
  await sendTelegram('7', 'Salom', '/')
  assert.equal(log.mock.callCount(), 1)
})
