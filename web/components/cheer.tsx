'use client'
import { useEffect } from 'react'
import { adrasUrl } from '@/lib/adras'

type Scrap = { x: number; y: number; vx: number; vy: number; w: number; h: number; sx: number; sy: number; turn: number; spin: number; flip: number; roll: number }
const TIME = 3200

/** Bayram: ekran bo'ylab mato parchalari sochiladi. Harakatni o'chirib qo'yganlarga chiqmaydi. */
export function cheer(palette: string, seed: string) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const cloth = new Image()
  cloth.onload = () => {
    const c = document.createElement('canvas'), g = c.getContext('2d')
    if (!g) return
    const k = Math.min(devicePixelRatio || 1, 1.5), W = innerWidth, H = innerHeight, iw = cloth.naturalWidth, ih = cloth.naturalHeight
    c.width = W * k; c.height = H * k; c.className = 'cheer'; c.setAttribute('aria-hidden', 'true'); document.body.append(c); g.scale(k, k)
    const rnd = (a: number, b: number) => a + Math.random() * (b - a)
    // Ikki chetdan otiladi, keyin yelpig'ichdek suzib tushadi
    const all: Scrap[] = Array.from({ length: W < 700 ? 60 : 110 }, (_, i) => {
      const left = i % 2 === 0, w = rnd(14, 34)
      return { x: left ? -20 : W + 20, y: H * rnd(.55, .9), vx: (left ? 1 : -1) * rnd(.15, .95) * Math.max(W, 700), vy: -rnd(.7, 1.6) * H, w, h: w * rnd(.6, 1.5), sx: rnd(0, iw - 60), sy: rnd(0, ih - 60), turn: rnd(0, 6), spin: rnd(-4, 4), flip: rnd(0, 6), roll: rnd(4, 11) }
    })
    const t0 = performance.now(); let last = t0
    const draw = (now: number) => {
      const dt = Math.min(.1, (now - last) / 1000), age = now - t0; last = now
      if (age > TIME) return c.remove()
      g.clearRect(0, 0, W, H); g.globalAlpha = Math.min(1, (TIME - age) / 600)
      for (const s of all) {
        for (let q = 0, n = Math.ceil(dt * 60) || 1; q < n; q++) { const h = dt / n; s.vx -= s.vx * 1.5 * h; s.vy += (H * 1.9 - s.vy * 2.1) * h; s.x += (s.vx + Math.sin(s.flip) * 40) * h; s.y += s.vy * h; s.turn += s.spin * h; s.flip += s.roll * h }
        g.save(); g.translate(s.x, s.y); g.rotate(s.turn); const f = Math.cos(s.flip); g.scale(1, f)
        g.drawImage(cloth, s.sx, s.sy, 60, 60, -s.w / 2, -s.h / 2, s.w, s.h)
        if (f < 0) { g.fillStyle = 'rgb(0 0 0 / .32)'; g.fillRect(-s.w / 2, -s.h / 2, s.w, s.h) }
        g.restore()
      }
      requestAnimationFrame(draw)
    }
    requestAnimationFrame(draw)
  }
  cloth.src = adrasUrl(palette, seed)
}

/** Manzilda belgi bo'lsa bir marta bayram qiladi va belgini olib tashlaydi: sahifa yangilansa takrorlanmaydi. */
export function Cheer({ mark, palette, seed }: { mark: string; palette: string; seed: string }) {
  useEffect(() => {
    const url = new URL(location.href)
    if (!url.searchParams.has(mark)) return
    url.searchParams.delete(mark); history.replaceState(history.state, '', url)
    cheer(palette, seed)
  }, [mark, palette, seed])
  return null
}
