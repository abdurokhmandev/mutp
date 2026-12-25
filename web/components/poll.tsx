'use client'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

/** Foydalanuvchi Telegramdan qaytganda sahifa o'zi yangilanadi. `onReturn`: faqat oynaga qaytganda. */
export function Poll({ onReturn }: { onReturn?: boolean }) {
  const router = useRouter()
  useEffect(() => {
    if (onReturn) {
      const back = () => { if (!document.hidden) router.refresh() }
      window.addEventListener('focus', back)
      document.addEventListener('visibilitychange', back)
      return () => { window.removeEventListener('focus', back); document.removeEventListener('visibilitychange', back) }
    }
    const t = setInterval(() => { if (!document.hidden) router.refresh() }, 3000)
    return () => clearInterval(t)
  }, [router, onReturn])
  return null
}
