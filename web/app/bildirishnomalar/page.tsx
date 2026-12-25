import { redirect } from 'next/navigation'
import { myDesks, requireUser } from '@/lib/auth'

export default async function Notifications() {
  await requireUser('/bildirishnomalar')
  redirect((await myDesks()).length ? '/ustoz/bildirishnomalar' : '/kabinet/xabarlar')
}
