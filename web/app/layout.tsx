import type { Metadata, Viewport } from 'next'
import { Asker, Toaster } from '@/components/overlay'
import { Tilt } from '@/components/tilt'
import './globals.css'
import './site.css'
import './school.css'
import './cabinet.css'
import './home.css'
import './work.css'
import './board.css'
import './talk.css'

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? 'http://localhost:3000'),
  title: { default: 'Ustozxona: oʻz onlayn maktabingizni oching', template: '%s | Ustozxona' },
  description: 'Ustozlar oʻz nomidagi maktabda kurs sotadi, dars va testlarni bir joyda yuritadi. Toʻlov toʻgʻridan-toʻgʻri ustozning kartasiga tushadi.',
}
export const viewport: Viewport = { themeColor: '#10211c' }

// Har sahifa bazaga va kirgan foydalanuvchiga bog'liq, yig'ish paytida tayyorlab bo'lmaydi
export const dynamic = 'force-dynamic'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html data-scroll-behavior="smooth" lang="uz"><body>{children}<Toaster /><Asker /><Tilt /></body></html>
}
