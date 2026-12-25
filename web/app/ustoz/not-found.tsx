import Link from 'next/link'
import { Blank } from '@/components/desk-ui'

export default function NotFound() {
  return <div className="card"><Blank icon="search" title="Bu sahifa topilmadi" action={<Link href="/ustoz" className="btn line sm">Bugun sahifasiga qaytish</Link>}>Oʻchirilgan yoki boshqa maktabga tegishli boʻlishi mumkin.</Blank></div>
}
