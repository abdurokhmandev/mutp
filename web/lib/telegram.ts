/** Bot nomidan xabar. Botni bloklagan odam yoki Telegram uzilishi saytni to'xtatmaydi. */
export async function sendTelegram(chatId: string, text: string, href: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) return
  const url = process.env.SITE_URL && `${process.env.SITE_URL}${href}`
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({ chat_id: chatId, text, ...(url?.startsWith('https://') && { reply_markup: { inline_keyboard: [[{ text: 'Saytda ochish', url }]] } }) }),
  })
  if (!r.ok && r.status !== 403) console.error('Telegram xabari ketmadi:', r.status)
}
