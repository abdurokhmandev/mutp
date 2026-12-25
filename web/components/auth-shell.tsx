import Link from 'next/link'
import type { ReactNode } from 'react'
import { Mark } from './mark'
import { Door } from './door'
import { tint } from './ui'

export function AuthShell({ palette, title, children }: { seed?: string; palette?: string; title: string; children: ReactNode }) {
  return <main className="auth">
    <div className="auth-stage" style={palette ? tint(palette) : undefined}><Door open={.55} /></div>
    <section><Link href="/" className="mark"><Mark />Ustozxona</Link><h1>{title}</h1>{children}</section>
  </main>
}
export const PhoneField = ({ value }: { value?: string }) => (
  <label className="field"><span>Telefon raqami</span>
    <input className="in num" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="90 123 45 67" required defaultValue={value} /></label>
)
export const PasswordField = ({ fresh, label = 'Parol' }: { fresh?: boolean; label?: string }) => (
  <label className="field"><span>{label}</span>
    <input className="in" name="password" type="password" autoComplete={fresh ? 'new-password' : 'current-password'} minLength={fresh ? 8 : undefined} required />
    {fresh && <small className="small">Kamida 8 ta belgi</small>}</label>
)
