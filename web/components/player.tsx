'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { clock, embedUrl, parseChapters } from '@/lib/blocks'
import { videoBus, type VideoControl } from '@/lib/video-bus'
import { Icon } from './icons'

const SPEEDS = [0.75, 1, 1.25, 1.5, 2]
const FRAMES = /^https:\/\/(www\.youtube-nocookie\.com|www\.youtube\.com|player\.vimeo\.com)$/

/** Dars videosi: to'xtagan joyidan davom etadi, tezligi va bo'limlari bor. mark berilsa, ustida o'quvchi raqami yuradi. */
export function Player({ url, mark, chapters: raw, lessonId, from = 0 }: { url: string; mark?: string; chapters?: string; lessonId?: number; from?: number }) {
  const box = useRef<HTMLDivElement>(null), video = useRef<HTMLVideoElement>(null), frame = useRef<HTMLIFrameElement>(null)
  const [full, setFull] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [at, setAt] = useState(from)
  const [resumed, setResumed] = useState(from > 5)
  const chapters = useMemo(() => parseChapters(raw ?? ''), [raw])
  const embed = embedUrl(url), vimeo = !!embed?.includes('vimeo.com')
  const src = embed && (vimeo ? `${embed}${from > 5 ? `#t=${Math.floor(from)}s` : ''}` : `${embed}${from > 5 ? `&start=${Math.floor(from)}` : ''}`)
  const time = useRef({ at: from, total: 0, sent: from })

  const say = (func: string, args: unknown) => frame.current?.contentWindow?.postMessage(JSON.stringify(vimeo ? { method: func, value: args } : { event: 'command', func, args }), '*')
  const control = useRef<VideoControl>({ time: () => 0, seek: () => {} })
  control.current.time = () => time.current.at
  control.current.seek = sec => {
    setResumed(false)
    if (video.current) { video.current.currentTime = sec; video.current.play().catch(() => {}) }
    else if (vimeo) { say('setCurrentTime', sec); say('play', undefined) } else { say('seekTo', [sec, true]); say('playVideo', []) }
    box.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }
  const save = useRef(() => {})
  save.current = () => {
    const t = time.current
    if (!lessonId || !t.total || Math.abs(t.at - t.sent) < 3) return
    t.sent = t.at
    fetch('/api/korish', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lesson: lessonId, url, at: Math.min(t.at, t.total), total: t.total }) }).catch(() => {})
  }
  const tick = useRef((_at: number, _total: number) => {})
  tick.current = (now, total) => {
    time.current.at = now; if (total) time.current.total = total
    setAt(now); videoBus.use(control.current)
    if (Math.abs(now - time.current.sent) >= 15) save.current()
  }

  useEffect(() => {
    const own = control.current, leave = () => save.current()
    const hide = () => { if (document.visibilityState === 'hidden') leave() }
    videoBus.use(own)
    window.addEventListener('pagehide', leave); document.addEventListener('visibilitychange', hide)
    return () => { window.removeEventListener('pagehide', leave); document.removeEventListener('visibilitychange', hide); leave(); videoBus.drop(own) }
  }, [])
  useEffect(() => { const v = Number(localStorage.getItem('video-tezlik')); if (SPEEDS.includes(v)) setSpeed(v) }, [])
  useEffect(() => { if (video.current) video.current.playbackRate = speed; else if (vimeo) say('setPlaybackRate', speed); else say('setPlaybackRate', [speed]) }, [speed]) // eslint-disable-line

  // YouTube va Vimeo vaqtni xabar bilan beradi; tinglayotganimizni avval o'zimiz aytamiz
  useEffect(() => {
    if (!embed) return
    let alive = false
    const hear = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || !FRAMES.test(e.origin)) return
      let d: any
      try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data } catch { return }
      alive = true
      if (vimeo) {
        if (d.event === 'ready') { for (const ev of ['timeupdate', 'pause']) say('addEventListener', ev) }
        if (d.event === 'timeupdate') tick.current(Number(d.data?.seconds) || 0, Number(d.data?.duration) || 0)
        if (d.event === 'pause') save.current()
      } else if (d.info && typeof d.info === 'object') {
        if (typeof d.info.duration === 'number' && d.info.duration) time.current.total = d.info.duration
        if (typeof d.info.currentTime === 'number') tick.current(d.info.currentTime, 0)
        if (d.info.playerState === 2 || d.info.playerState === 0) save.current()
      }
    }
    window.addEventListener('message', hear)
    const t = setInterval(() => { if (alive) clearInterval(t); else if (vimeo) say('addEventListener', 'timeupdate'); else frame.current?.contentWindow?.postMessage('{"event":"listening","id":1,"channel":"widget"}', '*') }, 700)
    return () => { window.removeEventListener('message', hear); clearInterval(t) }
  }, [embed, vimeo]) // eslint-disable-line

  useEffect(() => {
    if (!full) return
    const left = () => { if (!document.fullscreenElement) setFull(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false) }
    document.addEventListener('fullscreenchange', left); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('fullscreenchange', left); document.removeEventListener('keydown', esc) }
  }, [full])
  // To'liq ekranda ham raqam yo'qolmasligi uchun butun ramka kattalashadi. iPhone ruxsat bermaydi: u yerda oynani to'ldiradi
  const open = () => { setFull(true); box.current?.requestFullscreen?.().catch(() => {}) }
  const close = () => { setFull(false); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}) }
  const now = chapters.findLastIndex(c => c.at <= at + .5)

  return <div className="vid">
    <div className={`player${full ? ' full' : ''}`} ref={box} onContextMenu={mark ? e => e.preventDefault() : undefined}><div className="frame">
      {src ? <iframe ref={frame} src={src} title="Dars videosi" allow={mark ? 'encrypted-media; autoplay' : 'fullscreen; picture-in-picture; encrypted-media; autoplay'} allowFullScreen={!mark} referrerPolicy="strict-origin-when-cross-origin" />
        : <video ref={video} src={url} controls controlsList={mark ? 'nodownload nofullscreen' : 'nodownload'} disablePictureInPicture={!!mark} preload="metadata" playsInline
          onLoadedMetadata={e => { const v = e.currentTarget; time.current.total = v.duration; v.playbackRate = speed; if (from > 5 && from < v.duration - 3) v.currentTime = from }}
          onTimeUpdate={e => tick.current(e.currentTarget.currentTime, e.currentTarget.duration)} onPause={() => save.current()} onEnded={() => save.current()} />}
      {mark && <span className="mark-over" aria-hidden>{mark}</span>}</div>
      {full && <button type="button" className="icon" onClick={close} aria-label="Toʻliq ekrandan chiqish"><Icon name="cross" /></button>}</div>
    <div className="vbar">
      {resumed && <button type="button" className="vback" onClick={() => control.current.seek(0)}><Icon name="undo" size={16} />{clock(from)} dan davom etyapsiz. Boshidan koʻrish</button>}
      <div className="speeds" role="group" aria-label="Video tezligi">{SPEEDS.map(s => <button key={s} type="button" aria-pressed={s === speed} onClick={() => { setSpeed(s); try { localStorage.setItem('video-tezlik', String(s)) } catch {} }}>{s}×</button>)}</div>
      {mark && <button type="button" className="link small" onClick={open}>Toʻliq ekranda koʻrish</button>}
    </div>
    {chapters.length > 0 && <ol className="chaps">{chapters.map((c, i) => <li key={i}><button type="button" aria-current={i === now ? 'true' : undefined} onClick={() => control.current.seek(c.at)}><span className="num">{clock(c.at)}</span>{c.text}</button></li>)}</ol>}
  </div>
}
