import type { ReactNode } from 'react'
import { TONES, type Block } from '@/lib/blocks'
import { Cards } from './cards'
import { Icon } from './icons'
import { Player } from './player'

/** **qalin**, *qiya*, [matn](https://havola), "- " va "1. " ro'yxatlar. HTML sifatida hech narsa kiritilmaydi. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/).map((p, i) => {
    if (p.startsWith('**') && p.length > 4) return <strong key={i}>{p.slice(2, -2)}</strong>
    if (/^\*[^*]+\*$/.test(p)) return <em key={i}>{p.slice(1, -1)}</em>
    const link = p.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/)
    return link ? <a key={i} href={link[2]} target="_blank" rel="noopener noreferrer">{link[1]}</a> : p
  })
}
export function RichText({ text }: { text: string }) {
  return text.split(/\n{2,}/).map((para, i) => {
    const lines = para.split('\n')
    if (lines.every(l => /^- /.test(l))) return <ul key={i}>{lines.map((l, k) => <li key={k}>{inline(l.slice(2))}</li>)}</ul>
    if (lines.every(l => /^\d{1,3}[.)] /.test(l))) return <ol key={i} start={parseInt(lines[0], 10)}>{lines.map((l, k) => <li key={k}>{inline(l.replace(/^\d+[.)] /, ''))}</li>)}</ol>
    return <p key={i}>{lines.map((l, k) => <span key={k}>{k > 0 && <br />}{inline(l)}</span>)}</p>
  })
}

const TONE_ICON = { muhim: 'star', maslahat: 'bulb', xato: 'cross' } as const
export function LessonBody({ blocks, mark, lessonId, watched }: { blocks: Block[]; mark?: string; lessonId?: number; watched?: Record<string, number> }) {
  return <div className="body">{blocks.map((b, i) => {
    switch (b.type) {
      case 'heading': return <h2 key={i}>{b.text}</h2>
      case 'text': return <RichText key={i} text={b.text} />
      case 'image': return <img key={i} src={b.url} alt="" loading="lazy" />
      case 'audio': return <audio key={i} src={b.url} controls preload="metadata" />
      case 'video': return <Player key={b.url} url={b.url} mark={mark} chapters={b.chapters} lessonId={lessonId} from={watched?.[b.url]} />
      case 'file': return <a key={i} className="filelink" href={b.url} target="_blank" rel="noopener"><span>{b.text}</span><span className="mute">Ochish</span></a>
      case 'button': return <p key={i}><a className="btn" href={b.url} target="_blank" rel="noopener noreferrer">{b.text}</a></p>
      case 'note': return <aside key={i} className={`callout ${b.tone}`}><strong><Icon name={TONE_ICON[b.tone]} size={18} />{TONES[b.tone]}</strong><RichText text={b.text} /></aside>
      case 'fold': return <details key={i} className="foldbox"><summary>{b.text}<Icon name="down" size={18} /></summary><div className="body"><RichText text={b.body} /></div></details>
      case 'cards': return <Cards key={i} rows={b.rows} />
      case 'table': return <div key={i} className="scroll grid-tbl"><table><thead><tr>{b.rows[0].map((c, k) => <th key={k}>{inline(c)}</th>)}</tr></thead><tbody>{b.rows.slice(1).map((r, n) => <tr key={n}>{r.map((c, k) => <td key={k}>{inline(c)}</td>)}</tr>)}</tbody></table></div>
    }
  })}</div>
}
