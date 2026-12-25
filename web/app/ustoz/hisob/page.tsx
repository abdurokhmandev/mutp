import type { Metadata } from 'next'
import { AccountPage } from '@/components/account'
import { requireDesk } from '@/lib/auth'

export const metadata: Metadata = { title: 'Hisob' }
export default async function Page() { return <AccountPage user={(await requireDesk()).user} canOpen={false} /> }
