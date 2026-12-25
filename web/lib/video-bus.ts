/** Darsdagi oxirgi ishlatilgan video: konspekt shundan vaqt oladi va unga qaytaradi. */
export type VideoControl = { time: () => number; seek: (sec: number) => void }
let current: VideoControl | null = null
const listeners = new Set<() => void>()
const tell = () => listeners.forEach(f => f())
export const videoBus = {
  get: () => current,
  use(c: VideoControl) { if (current !== c) { current = c; tell() } },
  drop(c: VideoControl) { if (current === c) { current = null; tell() } },
  subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } },
}
