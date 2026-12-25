'use client'
import { useEffect, useRef } from 'react'

/** Ko'rsatkich soni noldan sanab chiqadi. Server tayyor sonni beradi, skript ishlamasa ham ko'rinadi. */
export function Count({ children }: { children: string }) {
  const el = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const node = el.current!, found = /\d+(?:[\s\u00a0\u202f]\d{3})*/.exec(children), to = Number(found?.[0].replace(/\D/g, ''))
    if (!found || !to || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const gap = /\D/.exec(found[0])?.[0] ?? '', t0 = performance.now(); let raf = 0
    const text = node.firstChild as Text
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 900), n = Math.round(to * (1 - (1 - k) ** 4))
      text.nodeValue = k === 1 ? children : children.replace(found[0], String(n).replace(/\B(?=(\d{3})+$)/g, gap))
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => { cancelAnimationFrame(raf); text.nodeValue = children }
  }, [children])
  return <span className="v" ref={el}>{children}</span>
}
