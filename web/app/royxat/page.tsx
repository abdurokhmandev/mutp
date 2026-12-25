import type { Metadata } from 'next'
import Link from 'next/link'
import { registerAction } from '@/app/actions'
import { AuthShell, PasswordField, PhoneField } from '@/components/auth-shell'
import { Form } from '@/components/form'
import { safePath } from '@/lib/auth'

export const metadata: Metadata = { title: 'Roʻyxatdan oʻtish' }

export default async function Register({ searchParams }: PageProps<'/royxat'>) {
  const next = safePath((await searchParams).keyin, '')
  return <AuthShell seed="Oʻquvchi" title="Oʻquvchi hisobini ochish">
    <Form action={registerAction} submit="Hisob ochish" button="btn big">
      <input type="hidden" name="keyin" value={next} />
      <label className="field"><span>Ism va familiya</span><input className="in" name="name" autoComplete="name" required maxLength={80} /><small className="small">Sertifikatda shu ism yoziladi</small></label>
      <PhoneField /><PasswordField fresh />
    </Form>
    <p>Hisobingiz bormi? <Link href={`/kirish${next ? `?keyin=${encodeURIComponent(next)}` : ''}`}>Kiring</Link></p>
  </AuthShell>
}
