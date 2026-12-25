import type { Metadata } from 'next'
import { AccountPage } from '@/components/account'
import { myDesks, requireUser } from '@/lib/auth'

export const metadata: Metadata = { title: 'Profil' }
export default async function Page() { return <AccountPage user={await requireUser('/kabinet/profil')} canOpen={!(await myDesks()).some(d => d.role === 'owner')} /> }
