'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { deleteChatMessage, sendChat } from '@/app/suhbat'
import type { ChatRow, Msg } from '@/lib/core/chat'
import { ago, day, time } from '@/lib/format'
import type { Attach } from '@/lib/task'
import { Avatar } from './avatar'
import { FileList, Recorder, WORK_ACCEPT } from './files'
import { uploadFile } from './form'
import { Icon } from './icons'
import { confirmBox, toast } from './overlay'

type Side = 'ustoz' | 'kabinet'
type Poll = { list: Msg[]; gone: number[]; seen: number; rows?: ChatRow[] }
const MAX = 5

const Face = ({ r }: { r: ChatRow }) => r.logoId ? <img className="face" src={`/f/${r.logoId}`} alt="" /> : r.direct ? <Avatar name={r.seed} /> : <span className="face room" aria-hidden><Icon name="people" size={18} /></span>

/** Suhbatlar ro'yxati: qidiruv ism bo'yicha darhol, xabar matni bo'yicha serverdan. */
export function ChatRows({ rows: first, side, at }: { rows: ChatRow[]; side: Side; at?: number }) {
  const [rows, setRows] = useState(first), [q, setQ] = useState(''), [only, setOnly] = useState(false)
  const [found, setFound] = useState<{ id: number; chatId: number; chat: string; author: string; text: string; at: string }[]>([])
  useEffect(() => setRows(first), [first])
  useEffect(() => { const on = (e: Event) => setRows((e as CustomEvent<ChatRow[]>).detail); window.addEventListener('suhbatlar', on); return () => window.removeEventListener('suhbatlar', on) }, [])
  useEffect(() => {
    if (at) return // ochiq suhbatning o'zi so'rab turadi
    const t = setInterval(async () => { if (document.hidden) return; const r = await fetch(`/api/suhbat?tomon=${side}`).catch(() => null); if (r?.ok) setRows((await r.json()).rows) }, 10_000)
    return () => clearInterval(t)
  }, [at, side])
  useEffect(() => {
    if (q.trim().length < 3) { setFound([]); return }
    let live = true
    const t = setTimeout(async () => { const r = await fetch(`/api/suhbat?tomon=${side}&q=${encodeURIComponent(q)}`).catch(() => null); if (live && r?.ok) setFound((await r.json()).found) }, 300)
    return () => { live = false; clearTimeout(t) }
  }, [q, side])
  const low = q.trim().toLowerCase(), shown = rows.filter(r => (!only || r.unread > 0 || r.id === at) && (!low || `${r.title} ${r.hint}`.toLowerCase().includes(low))), fresh = rows.filter(r => r.unread).length
  return <>
    <div className="chat-find"><label className="searchin"><Icon name="search" size={18} /><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Ism yoki xabar matni" aria-label="Suhbatlardan qidirish" /></label>
      {(fresh > 0 || only) && <button type="button" className="chipbtn" aria-pressed={only} onClick={() => setOnly(o => !o)}>Oʻqilmagan {fresh}</button>}</div>
    <ul className="chat-rows">{shown.map(r => <li key={r.id}><Link href={`/${side}/suhbat/${r.id}`} aria-current={r.id === at ? 'page' : undefined} className={r.unread ? 'new' : undefined}><Face r={r} />
      <span className="grow"><span className="row between"><strong>{r.title}</strong><time dateTime={r.lastAt} suppressHydrationWarning>{ago(new Date(r.lastAt))}</time></span>
        <span className="row between"><span className="last">{r.mine && 'Siz: '}{r.last}</span>{r.unread > 0 && <span className="count" aria-label={`${r.unread} ta oʻqilmagan`}>{r.unread}</span>}</span></span></Link></li>)}</ul>
    {low && !shown.length && !found.length && <p className="mute small" style={{ padding: 16 }}>Hech narsa topilmadi.</p>}
    {found.length > 0 && <><p className="chat-sub">Xabarlar ichida</p><ul className="chat-rows">{found.map(m => <li key={m.id}><Link href={`/${side}/suhbat/${m.chatId}`}><span className="grow"><span className="row between"><strong>{m.chat}</strong><time suppressHydrationWarning>{ago(new Date(m.at))}</time></span><span className="last">{m.author.split(' ')[0]}: {m.text}</span></span></Link></li>)}</ul></>}
  </>
}

const URLS = /(https?:\/\/[^\s<]+[^\s<.,:;"')\]])/g
const Text = ({ children }: { children: string }) => <p className="txt">{children.split(URLS).map((p, i) => (i % 2 ? <a key={i} href={p} target="_blank" rel="noopener nofollow">{p}</a> : p))}</p>
type Sending = { key: string; text: string; files: Attach[]; reply: Msg | null; failed?: string }
type Up = { key: string; name: string; part: number }

export function Talk({ chatId, side, me, direct, mayWrite, staff, first, more: hasMore, seen: seen0, locked }: {
  chatId: number; side: Side; me: number; direct: boolean; mayWrite: boolean; staff: boolean; first: Msg[]; more: boolean; seen: number; locked: string
}) {
  const router = useRouter()
  const [list, setList] = useState(first), [more, setMore] = useState(hasMore), [seen, setSeen] = useState(seen0), [reply, setReply] = useState<Msg | null>(null)
  const [text, setText] = useState(''), [files, setFiles] = useState<Attach[]>([]), [ups, setUps] = useState<Up[]>([]), [out, setOut] = useState<Sending[]>([]), [below, setBelow] = useState(0), [off, setOff] = useState(false)
  const box = useRef<HTMLDivElement>(null), area = useRef<HTMLTextAreaElement>(null), last = useRef(first.at(-1)?.id ?? 0), turn = useRef(0), busy = useRef<Promise<void> | null>(null), stick = useRef(true), keep = useRef<number | null>(null)
  const draft = `suhbat-${chatId}`

  const poll = useCallback(async () => {
    const run = async () => {
      const r = await fetch(`/api/suhbat?tomon=${side}&id=${chatId}&dan=${last.current}${turn.current++ % 3 === 0 ? '&royxat=1' : ''}`).catch(() => null)
      if (r?.status === 404) { router.refresh(); return }
      setOff(!r?.ok)
      if (!r?.ok) return
      const d: Poll = await r.json()
      if (d.rows) window.dispatchEvent(new CustomEvent('suhbatlar', { detail: d.rows }))
      setSeen(d.seen)
      if (d.list.length) { last.current = d.list.at(-1)!.id; if (!stick.current) setBelow(n => n + d.list.filter(m => m.authorId !== me).length) }
      if (d.list.length || d.gone.length) setList(all => [...all.filter(m => !d.gone.includes(m.id)), ...d.list.filter(m => !all.some(x => x.id === m.id))])
    }
    // So'rovlar ustma-ust tushmaydi: aks holda bitta xabar ikki marta kelardi
    busy.current = (busy.current ?? Promise.resolve()).then(run)
    return busy.current
  }, [chatId, side, me, router])
  useEffect(() => {
    poll().then(() => router.refresh()) // menyudagi sanoq o'qilganidan keyin yangilanadi
    const t = setInterval(() => { if (!document.hidden) poll() }, 4000), back = () => { if (!document.hidden) poll() }
    document.addEventListener('visibilitychange', back)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', back) }
  }, [poll, router])
  useEffect(() => { try { setText(localStorage.getItem(draft) ?? '') } catch {} }, [draft])
  useEffect(() => { try { if (text) localStorage.setItem(draft, text); else localStorage.removeItem(draft) } catch {} }, [text, draft])

  useLayoutEffect(() => {
    const el = box.current!
    if (keep.current !== null) { el.scrollTop = el.scrollHeight - keep.current; keep.current = null } else if (stick.current) el.scrollTop = el.scrollHeight
  }, [list, out])
  useLayoutEffect(() => { const a = area.current; if (a) { a.style.height = 'auto'; a.style.height = `${Math.min(a.scrollHeight + 2, 160)}px`; a.style.overflowY = a.scrollHeight > 158 ? 'auto' : 'hidden' } }, [text])
  const down = () => { stick.current = true; box.current!.scrollTo({ top: box.current!.scrollHeight, behavior: 'smooth' }); setBelow(0) }
  const older = async () => {
    const r = await fetch(`/api/suhbat?tomon=${side}&id=${chatId}&gacha=${list[0].id}`).catch(() => null)
    if (!r?.ok) { toast('Eski xabarlar yuklanmadi', true); return }
    const d: { list: Msg[]; more: boolean } = await r.json()
    keep.current = box.current!.scrollHeight - box.current!.scrollTop; setList(all => [...d.list, ...all]); setMore(d.more)
  }

  async function take(all: File[], now = false) {
    const free = MAX - files.length - ups.length
    if (all.length > free) toast(`Bitta xabarga ${MAX} tagacha fayl qoʻshiladi`, true)
    const done = await Promise.all(all.slice(0, Math.max(0, free)).map(async f => {
      const key = crypto.randomUUID()
      setUps(u => [...u, { key, name: f.name, part: 0 }])
      try { const { id, name, mime, size } = await uploadFile(f, { access: 'chat', chat: String(chatId) }, p => setUps(u => u.map(x => (x.key === key ? { ...x, part: p } : x)))); return { id, name, mime, size } } catch (e) { toast(`${f.name}: ${(e as Error).message}`, true) } finally { setUps(u => u.filter(x => x.key !== key)) }
    }))
    const ok = done.filter(f => f !== undefined)
    if (!ok.length) return
    if (now) push({ text: '', files: ok, reply }); else setFiles(f => [...f, ...ok])
  }
  async function push(m: Omit<Sending, 'key'>, key: string = crypto.randomUUID()) {
    stick.current = true
    setOut(o => [...o.filter(x => x.key !== key), { ...m, key }]); setReply(null)
    const r = await sendChat(chatId, { text: m.text, files: m.files.map(f => f.id), replyId: m.reply?.id }).catch(() => ({ error: 'Internet uzildi.' }))
    if (r?.error) { setOut(o => o.map(x => (x.key === key ? { ...x, failed: r.error } : x))); return }
    turn.current = 0; await poll(); setOut(o => o.filter(x => x.key !== key)) // roʻyxat ham darhol yangilanadi
  }
  const send = () => { if ((!text.trim() && !files.length) || ups.length) return; push({ text: text.trim(), files, reply }); setText(''); setFiles([]); area.current?.focus() }
  const drop = async (m: Msg) => { if (!await confirmBox('Xabar oʻchirilsinmi? Suhbatdagi hammada yoʻqoladi.', 'Oʻchirish')) return; const r = await deleteChatMessage(m.id); if (r?.error) toast(r.error, true); else setList(l => l.filter(x => x.id !== m.id)) }

  const lastMine = list.findLast(m => m.authorId === me)
  return <div className="talk">
    <div className="msgs" ref={box} role="log" aria-label="Xabarlar" tabIndex={0} onScroll={e => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; if (stick.current && below) setBelow(0) }}>
      {more && <button type="button" className="btn line sm" style={{ justifySelf: 'center' }} onClick={older}>Eskiroq xabarlar</button>}
      {!list.length && !out.length && <p className="msgs-empty">{direct ? 'Birinchi xabarni yozing.' : 'Bu suhbatda hali xabar yoʻq.'}</p>}
      {list.map((m, i) => {
        const p = list[i - 1], at = new Date(m.at), newDay = !p || day(new Date(p.at)) !== day(at), same = !newDay && p.authorId === m.authorId && at.getTime() - new Date(p.at).getTime() < 5 * 60_000, own = m.authorId === me
        return <div key={m.id} className="msg-wrap">{newDay && <p className="msg-day" suppressHydrationWarning>{day(at) === day(new Date()) ? 'Bugun' : day(at)}</p>}
          <article id={`x${m.id}`} className={`msg${own ? ' own' : ''}${same ? ' same' : ''}`}>
            <div className="bub">{!own && !same && (!direct || side === 'kabinet') && <p className="who">{m.author}{m.staff && !direct && <span className="tag brand">Ustoz</span>}</p>}
              {m.reply && <a className="quote" href={`#x${m.reply.id}`}><strong>{m.reply.author}</strong><span>{m.reply.text}</span></a>}
              {m.files.length > 0 && <FileList files={m.files} />}{m.text && <Text>{m.text}</Text>}
              <time dateTime={m.at} suppressHydrationWarning>{time(at)}</time></div>
            <span className="msg-do">{mayWrite && <button type="button" className="icon" onClick={() => { setReply(m); area.current?.focus() }} aria-label="Javob yozish" title="Javob yozish"><Icon name="undo" size={16} /></button>}
              {(own || (staff && !direct)) && <button type="button" className="icon" onClick={() => drop(m)} aria-label="Oʻchirish" title="Oʻchirish"><Icon name="trash" size={16} /></button>}</span>
          </article>
          {direct && m === lastMine && seen >= m.id && <p className="msg-seen">Oʻqildi</p>}</div>
      })}
      {out.map(m => <article key={m.key} className={`msg own${m.failed ? ' bad' : ' going'}`}><div className="bub">{m.files.length > 0 && <FileList files={m.files} />}{m.text && <Text>{m.text}</Text>}<time>{m.failed ? 'Ketmadi' : 'Yuborilmoqda'}</time></div>
        {m.failed && <p className="small">{m.failed} <button type="button" className="link small" onClick={() => push({ text: m.text, files: m.files, reply: m.reply }, m.key)}>Qayta yuborish</button> <button type="button" className="link small" onClick={() => setOut(o => o.filter(x => x.key !== m.key))}>Olib tashlash</button></p>}</article>)}
    </div>
    {below > 0 && <button type="button" className="btn sm msgs-new" onClick={down}><Icon name="down" size={16} />{below} ta yangi xabar</button>}
    {off && <p className="note warn small" role="status" style={{ borderRadius: 0 }}>Internet uzildi. Ulanish tiklansa, xabarlar oʻzi keladi.</p>}
    {mayWrite ? <form className="say-box" onSubmit={e => { e.preventDefault(); send() }} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); take([...e.dataTransfer.files]) }}>
      {reply && <div className="quote"><strong>{reply.author}</strong><span>{reply.text || 'Fayl'}</span><button type="button" className="icon" onClick={() => setReply(null)} aria-label="Javobni bekor qilish"><Icon name="cross" size={16} /></button></div>}
      {files.length > 0 && <FileList files={files} onRemove={id => setFiles(f => f.filter(x => x.id !== id))} />}
      {ups.map(u => <span key={u.key} className="small mute">{u.name}: {Math.round(u.part * 100)}%<span className="meter"><i style={{ width: `${u.part * 100}%` }} /></span></span>)}
      <div className="say-row"><label className="icon" title="Fayl qoʻshish"><Icon name="clip" /><span className="sr">Fayl qoʻshish</span><input type="file" multiple className="sr" accept={WORK_ACCEPT} onChange={e => { take([...(e.target.files ?? [])]); e.target.value = '' }} /></label>
        <textarea ref={area} rows={1} value={text} maxLength={4000} onChange={e => setText(e.target.value)} placeholder="Xabar yozing" aria-label="Xabar matni"
          onPaste={e => { if (e.clipboardData.files.length) { e.preventDefault(); take([...e.clipboardData.files]) } }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); send() } else if (e.key === 'Escape') setReply(null) }} />
        {!text.trim() && !files.length ? <Recorder bare onDone={f => take([f], true)} /> : <button className="btn" disabled={ups.length > 0} aria-label="Yuborish"><Icon name="send" size={18} /></button>}</div>
    </form> : <p className="say-shut">{locked}</p>}
  </div>
}
