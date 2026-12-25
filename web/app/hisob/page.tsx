import { redirect } from 'next/navigation'
import { myDesks, requireUser } from '@/lib/auth'

export default async function Account() {
  await requireUser('/hisob')
  redirect((await myDesks()).length ? '/ustoz/hisob' : '/kabinet/profil')
}
