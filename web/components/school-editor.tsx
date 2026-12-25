'use client'
import Link from 'next/link'
import { useEffect, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import { saveSite } from '@/app/ustoz/actions'
import { adrasUrl, isPalette, palette as colorsOf, PALETTES } from '@/lib/adras'
import { slugify } from '@/lib/format'
import { defOf, FONTS, fresh, KINDS, newId, preset, PRESETS, SHAPES, TONES, type Item, type Kind, type Page, type Section, type Site } from '@/lib/site'
import { FileDrop } from './form'
import { Icon, type IconName } from './icons'
import { confirmBox, Menu, toast } from './overlay'
import { SchoolView, type SchoolCourse, type SchoolInfo, type SchoolReview } from './school-view'
import { useUnsaved } from './teacher'

const ICONS: Record<Kind, IconName> = { hero: 'home', courses: 'book', text: 'text', points: 'check', numbers: 'chart', people: 'people', gallery: 'image', video: 'play', reviews: 'star', faq: 'quiz', banner: 'send', contacts: 'phone' }
type Doc = { site: Site; palette: string }
/** Rasm yuklanayotganda boshqa joy ham tahrirlanishi mumkin, shuning uchun o'zgarish doim eng oxirgi holatga qo'llanadi. */
type Patch = Record<string, unknown> | ((s: Section) => Record<string, unknown>)
type Props = { school: SchoolInfo & { headline: string; about: string; telegram: string; approved: boolean }; initial: Site; courses: SchoolCourse[]; reviews: SchoolReview[] }
const WIDTHS = { desktop: 1240, phone: 390 }

export function SchoolEditor({ school, initial, courses, reviews }: Props) {
  const [h, setH] = useState<{ past: Doc[]; now: Doc; future: Doc[] }>({ past: [], now: { site: initial, palette: school.palette }, future: [] })
  const [saved, setSaved] = useState(h.now)
  const [at, setAt] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const [tab, setTab] = useState<'page' | 'look'>('page')
  const [device, setDevice] = useState<keyof typeof WIDTHS>('desktop')
  const [side, setSide] = useState<'edit' | 'see'>('edit') // telefonda bittasi ko'rinadi
  const [adding, setAdding] = useState<number | null>(null)
  const [busy, start] = useTransition()
  useEffect(() => { if (innerWidth <= 860) setDevice('phone') }, [])
  const last = useRef({ tag: '', time: 0 })
  const dirty = h.now !== saved
  useUnsaved(dirty)

  const { site, palette } = h.now
  const page = site.pages[Math.min(at, site.pages.length - 1)], pageAt = site.pages.indexOf(page)
  const section = page.sections.find(s => s.id === picked)

  /** Bir maydonga ketma-ket yozish bitta "bekor qilish" bo'ladi. */
  const change = (next: Partial<Doc> | ((d: Doc) => Partial<Doc>), tag = '') => {
    const joined = !!tag && last.current.tag === tag && Date.now() - last.current.time < 1200
    last.current = { tag, time: Date.now() }
    setH(x => ({ past: joined ? x.past : [...x.past.slice(-60), x.now], now: { ...x.now, ...(typeof next === 'function' ? next(x.now) : next) }, future: [] }))
  }
  const setPages = (pages: Page[], tag?: string) => change({ site: { ...site, pages } }, tag)
  const setPage = (patch: Partial<Page>, tag?: string) => setPages(site.pages.map(p => p === page ? { ...p, ...patch } : p), tag)
  const setSections = (sections: Section[], tag?: string) => setPage({ sections }, tag)
  const edit = (id: string, patch: Patch, tag?: string) => change(d => ({ site: { ...d.site, pages: d.site.pages.map(p => ({ ...p, sections: p.sections.map(s => s.id === id ? { ...s, ...(typeof patch === 'function' ? patch(s) : patch) } : s) })) } }), tag)
  const undo = () => { last.current.tag = ''; setH(x => x.past.length ? { past: x.past.slice(0, -1), now: x.past.at(-1)!, future: [x.now, ...x.future] } : x) }
  const redo = () => { last.current.tag = ''; setH(x => x.future.length ? { past: [...x.past, x.now], now: x.future[0], future: x.future.slice(1) } : x) }
  const move = (id: string, to: number) => {
    const from = page.sections.findIndex(s => s.id === id)
    if (from < 0 || to < 0 || to >= page.sections.length || to === from) return
    const next = [...page.sections]; next.splice(to, 0, ...next.splice(from, 1)); setSections(next)
  }
  const copy = (id: string) => { const i = page.sections.findIndex(s => s.id === id), twin = { ...structuredClone(page.sections[i]), id: newId() }; setSections([...page.sections.slice(0, i + 1), twin, ...page.sections.slice(i + 1)]); setPicked(twin.id) }
  const remove = (id: string) => { setSections(page.sections.filter(s => s.id !== id)); if (picked === id) setPicked(null); toast('Boʻlim olib tashlandi. Bekor qilish tugmasi bilan qaytaring.') }
  const add = (kind: Kind) => { const s = fresh(kind), i = adding ?? page.sections.length; setSections([...page.sections.slice(0, i), s, ...page.sections.slice(i)]); setAdding(null); open(s.id) }
  const open = (id: string, scroll = true) => { setTab('page'); setPicked(id); if (scroll) setTimeout(() => document.getElementById(`b-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60) }

  const save = () => start(async () => {
    const doc = h.now
    const r = await saveSite(JSON.stringify(doc)).catch(() => ({ error: 'Saqlanmadi. Internetni tekshirib, qayta bosing.' }))
    if (r && 'error' in r && r.error) toast(r.error, true)
    else { setSaved(doc); toast('Saytga chiqarildi') }
  })
  const keys = useRef({ undo, redo, save })
  keys.current = { undo, redo, save }
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      const k = e.key.toLowerCase(), typing = (e.target as Element).matches?.('input, textarea')
      if (k === 's') { e.preventDefault(); keys.current.save() }
      if (k === 'z' && !typing) { e.preventDefault(); if (e.shiftKey) keys.current.redo(); else keys.current.undo() }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])

  const tools = (s: Section, i: number): ReactNode => <div className="ed-tools" onClick={e => e.stopPropagation()}>
    <strong>{KINDS[s.kind].name}</strong>
    <button type="button" disabled={!i} onClick={() => move(s.id, i - 1)} aria-label="Yuqoriga" title="Yuqoriga"><Icon name="up" size={18} /></button>
    <button type="button" disabled={i === page.sections.length - 1} onClick={() => move(s.id, i + 1)} aria-label="Pastga" title="Pastga"><Icon name="down" size={18} /></button>
    <button type="button" onClick={() => copy(s.id)} aria-label="Nusxa olish" title="Nusxa olish"><Icon name="copy" size={18} /></button>
    <button type="button" onClick={() => edit(s.id, { hidden: !s.hidden })} aria-label={s.hidden ? 'Koʻrsatish' : 'Yashirish'} title={s.hidden ? 'Koʻrsatish' : 'Yashirish'}><Icon name={s.hidden ? 'lock' : 'eye'} size={18} /></button>
    <button type="button" onClick={() => remove(s.id)} aria-label="Olib tashlash" title="Olib tashlash"><Icon name="trash" size={18} /></button>
  </div>

  return <div className="ed" data-side={side}>
    <header className="ed-bar">
      <Link href="/ustoz" className="icon" aria-label="Kabinetga qaytish" title="Kabinetga qaytish"><Icon name="left" /></Link>
      <strong>{school.name}</strong>
      <span className="ed-gap" />
      <button type="button" className="icon" disabled={!h.past.length} onClick={undo} aria-label="Bekor qilish" title="Bekor qilish (Ctrl Z)"><Icon name="undo" /></button>
      <button type="button" className="icon" disabled={!h.future.length} onClick={redo} aria-label="Qaytarish" title="Qaytarish (Ctrl Shift Z)"><Icon name="redo" /></button>
      <div className="ed-seg" role="group" aria-label="Qurilma">{(['desktop', 'phone'] as const).map(d => <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)}>{d === 'desktop' ? 'Kompyuter' : 'Telefon'}</button>)}</div>
      <a className="icon" href={`/u/${school.handle}${page.slug ? `/${page.slug}` : ''}`} target="_blank" rel="noopener" aria-label="Saytni ochish" title="Saytni ochish"><Icon name="eye" /></a>
      <button type="button" className="btn" disabled={!dirty || busy} onClick={save}>{busy ? 'Chiqarilmoqda' : dirty ? 'Saytga chiqarish' : 'Chiqarilgan'}</button>
    </header>

    <aside className="ed-panel">
      <div className="ed-tabs" role="tablist">{([['page', 'Boʻlimlar'], ['look', 'Dizayn']] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setPicked(null) }}>{l}</button>)}</div>
      {tab === 'look' ? <Look doc={h.now} school={school} change={change} usePreset={k => { setSections(preset(k, school).map(s => ({ ...s, id: newId() }))); setTab('page'); toast('Andoza qoʻyildi. Yoqmasa, bekor qiling.') }} />
        : section ? <div className="ed-form" key={section.id}>
          <button type="button" className="crumb" onClick={() => setPicked(null)}><Icon name="left" size={16} />Hamma boʻlimlar</button>
          <h2>{KINDS[section.kind].name}</h2>
          <Fields section={section} courses={courses} links={[...site.pages.map(p => [`/u/${school.handle}${p.slug ? `/${p.slug}` : ''}`, p.title]), ...courses.map(c => [`/k/${c.slug}`, c.title])]} edit={(patch, tag) => edit(section.id, patch, tag && `${section.id}.${tag}`)} />
          <button type="button" className="link bad small" onClick={() => remove(section.id)}>Boʻlimni olib tashlash</button>
        </div>
          : <div className="ed-form">
            <Pages pages={site.pages} at={pageAt} go={i => { setAt(i); setPicked(null) }} set={setPages} />
            <List sections={page.sections} open={id => open(id)} move={move} toggle={s => edit(s.id, { hidden: !s.hidden })} copy={copy} remove={remove} />
            <button type="button" className="btn wide" onClick={() => setAdding(page.sections.length)}><Icon name="plus" size={18} />Boʻlim qoʻshish</button>
          </div>}
    </aside>

    <Stage device={device}>
      <SchoolView school={{ ...school, palette }} site={site} page={page} courses={courses.map(c => ({ ...c, palette }))} reviews={reviews} editing
        wrap={(s, node, i) => <div id={`b-${s.id}`} className={`ed-block${picked === s.id ? ' on' : ''}${s.hidden ? ' off' : ''}`} onClick={() => { open(s.id, false); setSide('edit') }}>
          {node}{tools(s, i)}
          <button type="button" className="ed-plus" onClick={e => { e.stopPropagation(); setAdding(i + 1) }} aria-label="Shu yerga boʻlim qoʻshish" title="Shu yerga boʻlim qoʻshish"><Icon name="plus" size={20} /></button>
        </div>} />
      {!page.sections.length && <div className="ed-none"><p>Bu sahifa hali boʻsh.</p><button type="button" className="btn" onClick={() => setAdding(0)}>Birinchi boʻlimni qoʻshish</button></div>}
    </Stage>

    <nav className="ed-switch">{([['edit', 'Tahrir'], ['see', 'Koʻrinish']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={side === k} onClick={() => setSide(k)}>{l}</button>)}</nav>
    {adding !== null && <Gallery close={() => setAdding(null)} pick={add} />}
  </div>
}

/** Sahifa haqiqiy kengligida chiziladi va joyiga sig'adigan qilib kichraytiriladi. */
function Stage({ device, children }: { device: keyof typeof WIDTHS; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(.5)
  useLayoutEffect(() => {
    const el = box.current!
    const fit = () => setScale(Math.min(1, (el.clientWidth - 32) / WIDTHS[device]))
    fit()
    const watch = new ResizeObserver(fit); watch.observe(el)
    return () => watch.disconnect()
  }, [device])
  return <div className="ed-stage" ref={box} data-preview onClickCapture={e => { if ((e.target as Element).closest('.school a, .school summary')) e.preventDefault() }}>
    <div className="ed-screen" data-device={device} style={{ width: WIDTHS[device], zoom: scale }}>{children}</div>
  </div>
}

function List({ sections, open, move, toggle, copy, remove }: { sections: Section[]; open: (id: string) => void; move: (id: string, to: number) => void; toggle: (s: Section) => void; copy: (id: string) => void; remove: (id: string) => void }) {
  const [drag, setDrag] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  return <ol className="ed-list">{sections.map((s, i) => <li key={s.id} className={`${s.hidden ? 'off' : ''}${over === s.id && drag !== s.id ? ' over' : ''}${drag === s.id ? ' lifted' : ''}`}
    onDragOver={e => { if (drag) { e.preventDefault(); setOver(s.id) } }} onDrop={e => { e.preventDefault(); if (drag) move(drag, i); setDrag(null); setOver(null) }}>
    <span className="grip" draggable onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; setDrag(s.id) }} onDragEnd={() => { setDrag(null); setOver(null) }} title="Sudrab koʻchiring"><Icon name="drag" /></span>
    <button type="button" className="ed-item" onClick={() => open(s.id)}><Icon name={ICONS[s.kind]} /><span><strong>{KINDS[s.kind].name}</strong>{typeof s.title === 'string' && s.title && <span className="mute small">{s.title}</span>}</span></button>
    <Menu label={`${KINDS[s.kind].name}: amallar`}>
      <button type="button" disabled={!i} onClick={() => move(s.id, i - 1)}><Icon name="up" size={18} />Yuqoriga</button>
      <button type="button" disabled={i === sections.length - 1} onClick={() => move(s.id, i + 1)}><Icon name="down" size={18} />Pastga</button>
      <button type="button" onClick={() => toggle(s)}><Icon name={s.hidden ? 'eye' : 'lock'} size={18} />{s.hidden ? 'Koʻrsatish' : 'Yashirish'}</button>
      <button type="button" onClick={() => copy(s.id)}><Icon name="copy" size={18} />Nusxa olish</button>
      <button type="button" className="bad" onClick={() => remove(s.id)}><Icon name="trash" size={18} />Olib tashlash</button>
    </Menu></li>)}</ol>
}

function Pages({ pages, at, go, set }: { pages: Page[]; at: number; go: (i: number) => void; set: (p: Page[], tag?: string) => void }) {
  const page = pages[at]
  return <div className="stack tight">
    <div className="ed-pages">{pages.map((p, i) => <button key={i} type="button" aria-pressed={i === at} onClick={() => go(i)}>{p.title || 'Nomsiz'}</button>)}
      {pages.length < 8 && <button type="button" onClick={() => { const n = pages.length + 1; set([...pages, { slug: `sahifa-${n}`, title: `${n}-sahifa`, sections: [fresh('hero', { title: `${n}-sahifa`, media: 'plain', button: '' }), fresh('text')] }]); go(pages.length) }} aria-label="Sahifa qoʻshish" title="Sahifa qoʻshish"><Icon name="plus" size={16} /></button>}</div>
    <label className="field"><span className="small">Sahifa nomi (menyuda koʻrinadi)</span>
      <input className="in" value={page.title} maxLength={40} onChange={e => set(pages.map((p, i) => i === at ? { ...p, title: e.target.value, slug: i ? slugify(e.target.value) || p.slug : '' } : p), `page${at}`)} /></label>
    {at > 0 && <p className="row between small"><span className="mute">Manzili: /{page.slug}</span><button type="button" className="link bad" onClick={async () => { if (await confirmBox(`“${page.title}” sahifasi oʻchirilsinmi?`, 'Oʻchirish')) { set(pages.filter(p => p !== page)); go(0) } }}>Oʻchirish</button></p>}
  </div>
}

function Look({ doc, school, change, usePreset }: { doc: Doc; school: Props['school']; change: (d: Partial<Doc> | ((d: Doc) => Partial<Doc>), tag?: string) => void; usePreset: (k: keyof typeof PRESETS) => void }) {
  const { theme } = doc.site
  const set = (patch: Partial<Site['theme']>) => change(d => ({ site: { ...d.site, theme: { ...d.site.theme, ...patch } } }))
  const own = !Object.hasOwn(PALETTES, doc.palette)
  return <div className="ed-form">
    <fieldset><legend>Rang</legend><div className="ed-dyes">
      {Object.entries(PALETTES).map(([key, p]) => <button key={key} type="button" aria-pressed={key === doc.palette} onClick={() => change({ palette: key })}><img src={adrasUrl(key, school.name)} alt="" /><span>{p.name}</span></button>)}
      <label data-on={own || undefined}><img src={adrasUrl(own ? doc.palette : 'x-2f9e5b', school.name)} alt="" /><span>Oʻz rangim</span>
        <input type="color" value={own ? `#${doc.palette.slice(2)}` : colorsOf(doc.palette).main} onChange={e => { const key = `x-${e.target.value.slice(1).toLowerCase()}`; if (isPalette(key)) change({ palette: key }, 'dye') }} aria-label="Oʻz rangingizni tanlang" /></label></div></fieldset>
    <Choice label="Sarlavha shrifti" value={theme.font} options={FONTS} onPick={v => set({ font: v as typeof theme.font })} show={k => <b className={`f-${k}`} style={{ fontFamily: 'var(--display)' }}>Aa</b>} />
    <Choice label="Burchaklar" value={theme.shape} options={SHAPES} onPick={v => set({ shape: v as typeof theme.shape })} show={k => <i className={`corner c-${k}`} />} />
    <Choice label="Fon" value={theme.tone} options={TONES} onPick={v => set({ tone: v as typeof theme.tone })} show={k => <i className="tone" style={{ background: k === 'light' ? '#fff' : k === 'tint' ? `color-mix(in oklab, ${colorsOf(doc.palette).main}, #fff 84%)` : colorsOf(doc.palette).deep }} />} />
    <fieldset><legend>Tayyor andozalar</legend><div className="stack tight">{Object.entries(PRESETS).map(([k, p]) => <button key={k} type="button" className="ed-preset" onClick={() => usePreset(k as keyof typeof PRESETS)}><strong>{p.name}</strong><span className="small mute">{p.about}</span></button>)}</div>
      <p className="small mute">Shu sahifadagi boʻlimlar oʻrniga qoʻyiladi.</p></fieldset>
    <p className="small">Logotip va maktab nomi <Link className="link" href="/ustoz/maktab">sozlamalarda</Link>.</p>
  </div>
}

function Choice({ label, value, options, onPick, show }: { label: string; value: string; options: Record<string, string>; onPick: (k: string) => void; show?: (k: string) => ReactNode }) {
  return <fieldset><legend>{label}</legend><div className={show ? 'ed-choice pics' : 'ed-choice'}>{Object.entries(options).map(([k, l]) => <button key={k} type="button" aria-pressed={k === value} onClick={() => onPick(k)}>{show?.(k)}{l}</button>)}</div></fieldset>
}

function Fields({ section: s, courses, links, edit }: { section: Section; courses: SchoolCourse[]; links: string[][]; edit: (patch: Patch, tag?: string) => void }) {
  return defOf(s.kind).fields.map(f => {
    const v = s[f.key]
    if (s.kind === 'hero' && f.key === 'image' && s.media !== 'image') return null
    switch (f.type) {
      case 'text': case 'video': case 'url': return <label key={f.key} className="field"><span>{f.label}</span><input className="in" value={String(v ?? '')} maxLength={f.max} list={f.type === 'url' && f.key === 'link' ? 'ed-links' : undefined} onChange={e => edit({ [f.key]: e.target.value }, f.key)} placeholder={f.type === 'video' ? 'https://youtu.be/…' : f.type === 'url' ? 'https://…' : undefined} />
        {f.hint && <small className="small">{f.hint}</small>}{f.key === 'link' && <datalist id="ed-links">{links.map(([href, label]) => <option key={href} value={href}>{label}</option>)}</datalist>}</label>
      case 'long': return <label key={f.key} className="field"><span>{f.label}</span><textarea className="in" value={String(v ?? '')} maxLength={f.max} onChange={e => edit({ [f.key]: e.target.value }, f.key)} />{f.max > 1000 && <small className="small">**qalin**, *qiya*, qator boshida “- ” roʻyxat</small>}</label>
      case 'choice': return <Choice key={f.key} label={f.label} value={String(v)} options={f.options} onPick={k => edit({ [f.key]: k })} />
      case 'image': return <Pic key={f.key} label={f.label} value={String(v || '')} set={id => edit({ [f.key]: id })} />
      case 'images': { const list = (v ?? []) as string[]; return <fieldset key={f.key}><legend>{f.label}</legend>
        {list.length > 0 && <div className="ed-pics">{list.map((id, i) => <span key={id}><img src={`/f/${id}`} alt="" />{i > 0 && <button type="button" onClick={() => edit({ [f.key]: list.map((x, k) => k === i - 1 ? id : k === i ? list[i - 1] : x) })} aria-label="Oldinga"><Icon name="left" size={16} /></button>}<button type="button" onClick={() => edit({ [f.key]: list.filter(x => x !== id) })} aria-label="Olib tashlash"><Icon name="cross" size={16} /></button></span>)}</div>}
        {list.length < 24 && <FileDrop key={list.length} access="public" accept="image/*" label="Rasm qoʻshish" hint="JPG, PNG yoki WEBP" onUploaded={f2 => edit(x => ({ [f.key]: [...((x[f.key] ?? []) as string[]), f2.id] }))} />}</fieldset> }
      case 'courses': return <Courses key={f.key} all={courses} ids={(v ?? []) as number[]} set={ids => edit({ [f.key]: ids })} />
      case 'items': return <Items key={f.key} f={f} list={(v ?? []) as Item[]} set={(fn, tag) => edit(x => ({ [f.key]: fn((x[f.key] ?? []) as Item[]) }), tag)} />
    }
  })
}
const Pic = ({ label, value, set }: { label: string; value: string; set: (id: string) => void }) => <div className="field"><span>{label}</span>
  <FileDrop key={value} access="public" accept="image/*" initial={value || null} label="Rasm yuklang" hint="JPG, PNG yoki WEBP" onUploaded={f => set(f.id)} />
  {value && <button type="button" className="link bad small" onClick={() => set('')}>Rasmni olib tashlash</button>}</div>

/** Bo'sh ro'yxat "hamma kurslar" degani: yangi kurs ham o'zi qo'shiladi. */
function Courses({ all, ids, set }: { all: SchoolCourse[]; ids: number[]; set: (ids: number[]) => void }) {
  const chosen = ids.flatMap(id => all.filter(c => c.id === id)), rest = all.filter(c => !ids.includes(c.id))
  return <fieldset><legend>Qaysi kurslar</legend>
    <label className="check"><input type="checkbox" checked={!ids.length} disabled={!all.length} onChange={e => set(e.target.checked ? [] : all.map(c => c.id))} /><span>Hammasi, yangilari oldin</span></label>
    {ids.length > 0 && <ul className="ed-courses">{chosen.map((c, i) => <li key={c.id}><span>{c.title}</span>
      <button type="button" className="icon" disabled={!i} onClick={() => set(ids.map((x, k) => k === i - 1 ? ids[i] : k === i ? ids[i - 1] : x))} aria-label={`${c.title}: yuqoriga`}><Icon name="up" size={16} /></button>
      <button type="button" className="icon" disabled={ids.length === 1} onClick={() => set(ids.filter(x => x !== c.id))} aria-label={`${c.title}: olib tashlash`}><Icon name="cross" size={16} /></button></li>)}
      {rest.map(c => <li key={c.id} className="off"><span>{c.title}</span><button type="button" className="icon" onClick={() => set([...ids, c.id])} aria-label={`${c.title}: qoʻshish`}><Icon name="plus" size={16} /></button></li>)}</ul>}
    {!all.length && <p className="small mute">Sotuvga chiqarilgan kurs hali yoʻq.</p>}
  </fieldset>
}

function Items({ f, list, set }: { f: { label: string; names: [string, string]; image?: boolean; max: number }; list: Item[]; set: (fn: (l: Item[]) => Item[], tag?: string) => void }) {
  const put = (i: number, patch: Partial<Item>, tag?: string) => set(l => l.map((x, k) => k === i ? { ...x, ...patch } : x), tag && `${tag}${i}`)
  return <fieldset><legend>{f.label}</legend><div className="stack">
    {list.map((x, i) => <div key={i} className="ed-card">
      <div className="row between"><span className="small mute">{i + 1}</span><span className="row" style={{ gap: 0 }}>
        <button type="button" className="icon" disabled={!i} onClick={() => set(l => l.map((y, k) => k === i - 1 ? l[i] : k === i ? l[i - 1] : y))} aria-label="Yuqoriga"><Icon name="up" size={16} /></button>
        <button type="button" className="icon" onClick={() => set(l => l.filter((_, k) => k !== i))} aria-label="Olib tashlash"><Icon name="cross" size={16} /></button></span></div>
      <input className="in" value={x.title} maxLength={160} placeholder={f.names[0]} aria-label={f.names[0]} onChange={e => put(i, { title: e.target.value }, 'title')} />
      <textarea className="in" value={x.text} maxLength={1500} placeholder={f.names[1]} aria-label={f.names[1]} onChange={e => put(i, { text: e.target.value }, 'text')} />
      {f.image && <Pic label="Rasm" value={x.image ?? ''} set={id => put(i, { image: id })} />}
    </div>)}
    {list.length < f.max && <button type="button" className="btn line sm" onClick={() => set(l => [...l, { title: '', text: '', ...(f.image ? { image: '' } : {}) }])}>Yana qoʻshish</button>}
  </div></fieldset>
}

function Gallery({ close, pick }: { close: () => void; pick: (k: Kind) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} className="wide" aria-label="Boʻlim qoʻshish" onClose={close} onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div className="modal"><header><h2>Qanday boʻlim kerak?</h2><button type="button" className="icon" onClick={close} aria-label="Yopish"><Icon name="cross" /></button></header>
      <div className="ed-kinds">{(Object.keys(KINDS) as Kind[]).map(k => <button key={k} type="button" onClick={() => pick(k)}><Icon name={ICONS[k]} size={24} /><strong>{KINDS[k].name}</strong><span className="small mute">{KINDS[k].about}</span></button>)}</div></div>
  </dialog>
}
