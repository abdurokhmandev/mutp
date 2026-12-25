import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { openSchoolAction, registerAction } from '@/app/actions'
import { AuthShell, PasswordField, PhoneField } from '@/components/auth-shell'
import { Form } from '@/components/form'
import { currentUser, myDesks } from '@/lib/auth'

export const metadata: Metadata = { title: 'Maktab ochish' }

export default async function OpenSchool({ searchParams }: PageProps<'/maktab-ochish'>) {
  const sp = await searchParams
  const name = typeof sp.nom === 'string' ? sp.nom.trim().slice(0, 60) : ''
  const color = typeof sp.rang === 'string' ? sp.rang : 'anor'
  const user = await currentUser()
  if (user && (await myDesks()).some(d => d.role === 'owner')) redirect('/ustoz')
  const school = <>
    <input type="hidden" name="palette" value={color} />
    <label className="field"><span>Maktab nomi</span><input className="in" name="school" defaultValue={name} required maxLength={60} placeholder="Masalan: Dilnoza English" /><small className="small">Keyin sozlamalarda oʻzgartirsa boʻladi</small></label>
  </>
  return <AuthShell seed={name || 'Dilnoza English'} palette={color} title={name ? `“${name}” maktabini ochish` : 'Maktab ochish'}>
    {user ? <Form action={openSchoolAction} submit="Maktabni ochish" button="btn big">{school}</Form> : <>
      <Form action={registerAction} submit="Maktabni ochish" button="btn big">
        {school}
        <label className="field"><span>Ism va familiyangiz</span><input className="in" name="name" autoComplete="name" required maxLength={80} /></label>
        <PhoneField /><PasswordField fresh />
      </Form>
      <p>Hisobingiz bormi? <Link href="/kirish?keyin=/maktab-ochish">Kiring</Link></p></>}
  </AuthShell>
}
