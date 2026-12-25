import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AuthShell } from '@/components/auth-shell'
import { Poll } from '@/components/poll'
import { botEnabled, currentUser, safePath } from '@/lib/auth'
import { showPhone } from '@/lib/format'

export const metadata: Metadata = { title: 'Raqamni tasdiqlash' }

export default async function Verify({ searchParams }: PageProps<'/tasdiq'>) {
  const next = safePath((await searchParams).keyin, '/')
  const user = await currentUser()
  if (!user) redirect('/kirish')
  if (user.phoneVerified || !botEnabled()) redirect(next)
  return <AuthShell seed="Tasdiq" title="Raqamingizni tasdiqlang">
    <p className="lead">Telegram botimiz ochiladi. “Raqamni tasdiqlash” tugmasini bossangiz, {showPhone(user.phone)} raqami sizniki ekani bilinadi. Kod yozish kerak emas.</p>
    <div><a className="btn big" href="/api/telegram/ochish" target="_blank" rel="noopener">Telegramda tasdiqlash</a></div>
    <p className="mute">Tasdiqlagach shu sahifaga qayting, u oʻzi davom etadi.</p>
    <Poll />
  </AuthShell>
}
