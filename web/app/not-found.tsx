import Link from 'next/link'
import { Header } from '@/components/ui'

export default function NotFound() {
  return <><Header /><main className="page" style={{ paddingBlock: '14vh' }}>
    <div className="stack"><h1>Bu sahifa topilmadi</h1>
      <p className="lead mute">Havola eskirgan yoki kurs sotuvdan olingan boʻlishi mumkin.</p>
      <div><Link href="/kurslar" className="btn">Kurslarni koʻrish</Link></div></div>
  </main></>
}
