'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'

export type LessonTab = { key: string; label: string; mark?: string; anchors?: string[]; body: ReactNode }
/** Dars bo'limlari. Yopiq bo'lim ham joyida turadi: yarim yozilgan javob yoki konspekt yo'qolmaydi. */
export function LessonTabs({ tabs, first }: { tabs: LessonTab[]; first: string }) {
  const [at, setAt] = useState(first), bar = useRef<HTMLDivElement>(null)
  const now = tabs.some(t => t.key === at) ? at : tabs[0]?.key
  const latest = useRef(tabs); latest.current = tabs
  useEffect(() => {
    // Xabarnomadagi #vazifa va #savollar havolalari kerakli bo'limni ochadi
    const go = () => { const h = location.hash.slice(1), t = h && latest.current.find(x => x.key === h || x.anchors?.includes(h)); if (t) { setAt(t.key); requestAnimationFrame(() => bar.current?.scrollIntoView({ block: 'start' })) } }
    go(); window.addEventListener('hashchange', go)
    return () => window.removeEventListener('hashchange', go)
  }, [])
  const pick = (key: string) => { setAt(key); history.replaceState(history.state, '', `#${key}`) }
  const move = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    const next = tabs[(tabs.findIndex(t => t.key === now) + step + tabs.length) % tabs.length]
    pick(next.key); bar.current?.querySelector<HTMLElement>(`#bolim-${next.key}`)?.focus()
  }
  return <div className="ltabs">
    <div className="tabs" role="tablist" aria-label="Dars boʻlimlari" ref={bar} onKeyDown={move}>{tabs.map(t => <button key={t.key} type="button" role="tab" id={`bolim-${t.key}`} aria-controls={`ichi-${t.key}`} aria-selected={t.key === now} tabIndex={t.key === now ? 0 : -1} onClick={() => pick(t.key)}>{t.label}{t.mark && <span className="count soft">{t.mark}</span>}</button>)}</div>
    {tabs.map(t => <div key={t.key} role="tabpanel" id={`ichi-${t.key}`} aria-labelledby={`bolim-${t.key}`} hidden={t.key !== now}>{t.body}</div>)}
  </div>
}
