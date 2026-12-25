import type { Metadata } from 'next'
import Link from 'next/link'
import { loginAction } from '@/app/actions'
import { AuthShell, PasswordField, PhoneField } from '@/components/auth-shell'
import { Form } from '@/components/form'
import { botEnabled, safePath } from '@/lib/auth'

export const metadata: Metadata = { title: 'Kirish' }

export default async function Login({ searchParams }: PageProps<'/kirish'>) {
  const next = safePath((await searchParams).keyin, '')
  return <AuthShell seed="Kirish" title="Hisobga kirish">
    <Form action={loginAction} submit="Kirish" button="btn big">
      <input type="hidden" name="keyin" value={next} />
      <PhoneField /><PasswordField />
    </Form>
    <div className="stack tight">
      {botEnabled() && <Link href="/parol">Parolni unutdim</Link>}
      <p>Hisobingiz yoʻqmi? <Link href={`/royxat${next ? `?keyin=${encodeURIComponent(next)}` : ''}`}>Oʻquvchi boʻlib roʻyxatdan oʻting</Link> yoki <Link href="/maktab-ochish">maktab oching</Link>.</p>
    </div>
  </AuthShell>
}
