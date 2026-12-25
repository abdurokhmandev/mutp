import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { finishReset, startReset } from '@/app/actions'
import { AuthShell, PasswordField, PhoneField } from '@/components/auth-shell'
import { Form } from '@/components/form'
import { Poll } from '@/components/poll'
import { botEnabled } from '@/lib/auth'
import { findCheck } from '@/lib/core/account'
import { getDb } from '@/lib/db'

export const metadata: Metadata = { title: 'Parolni tiklash', robots: 'noindex', referrer: 'no-referrer' }

export default async function Reset({ searchParams }: PageProps<'/parol'>) {
  if (!botEnabled()) redirect('/kirish')
  const { t } = await searchParams
  const check = typeof t === 'string' ? await findCheck(await getDb(), t, 'reset') : null
  return <AuthShell seed="Parol" title="Parolni tiklash">
    {!check ? <Form action={startReset} submit="Davom etish" button="btn big"><PhoneField /></Form>
      : !check.confirmedAt ? <>
        <p className="lead">Hisob sizniki ekanini Telegram orqali tekshiramiz. Botda “Raqamni tasdiqlash” tugmasini bosing va shu yerga qayting.</p>
        <div><a className="btn big" target="_blank" rel="noopener noreferrer" href={`https://t.me/${process.env.TELEGRAM_BOT_NAME}?start=${check.token}`}>Telegramda tasdiqlash</a></div>
        <Poll /></>
        : <Form action={finishReset.bind(null, check.token)} submit="Yangi parolni saqlash" button="btn big"><PasswordField fresh label="Yangi parol" /></Form>}
  </AuthShell>
}
