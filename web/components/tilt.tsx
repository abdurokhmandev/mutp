'use client'
import { useEffect } from 'react'

/** [data-tilt] elementlari ko'rsatkichga qarab 3D buriladi. Butun sayt uchun bitta tinglovchi. */
export function Tilt() {
  useEffect(() => {
    if (!matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return
    let on: HTMLElement | null = null
    const clear = (el: HTMLElement | null) => { for (const v of ['--rx', '--ry', '--gx', '--gy']) el?.style.removeProperty(v) }
    const move = (e: PointerEvent) => {
      const el = (e.target as Element).closest?.<HTMLElement>('[data-tilt]') ?? null
      if (el !== on) { clear(on); on = el }
      if (!el) return
      const b = el.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height
      el.style.setProperty('--ry', `${((x - .5) * 22).toFixed(1)}deg`); el.style.setProperty('--rx', `${((.5 - y) * 16).toFixed(1)}deg`)
      el.style.setProperty('--gx', `${(x * 100).toFixed(0)}%`); el.style.setProperty('--gy', `${(y * 100).toFixed(0)}%`)
    }
    document.addEventListener('pointermove', move, { passive: true })
    return () => { document.removeEventListener('pointermove', move); clear(on) }
  }, [])
  return null
}
