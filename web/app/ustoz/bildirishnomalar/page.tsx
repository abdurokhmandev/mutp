import type { Metadata } from 'next'
import { InboxPage } from '@/components/account'
import { requireDesk } from '@/lib/auth'

export const metadata: Metadata = { title: 'Bildirishnomalar' }
export default async function Page() { return <InboxPage userId={(await requireDesk()).user.id} /> }
