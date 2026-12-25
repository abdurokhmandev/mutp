'use client'
import { useState, type ReactNode } from 'react'
import { byTeacher, type Answer, type Answers, type PublicQuestion } from '@/lib/quiz'
import { FileDrop } from './form'
import { Icon } from './icons'

export type QuizResult = { results: Record<string, boolean | null>; summary: ReactNode; passed?: boolean; why?: Record<string, string> }

export function Quiz({ questions, submit, retry = true, lessonId }: {
  questions: PublicQuestion[]; submit: (a: Answers) => Promise<QuizResult | { error: string }>; retry?: boolean; lessonId?: number
}) {
  const initial = () => Object.fromEntries(questions.filter(q => q.kind === 'order').map(q => [q.id, q.options.map(o => o.id)])) as Answers
  const [answers, setAnswers] = useState<Answers>(initial)
  const [result, setResult] = useState<QuizResult | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (id: string, a: Answer) => setAnswers(s => ({ ...s, [id]: a }))

  return (
    <form className="quiz" method="post" onSubmit={async e => {
      e.preventDefault()
      setBusy(true); setError('')
      try {
        const r = await submit(answers)
        if ('error' in r) setError(r.error)
        else setResult(r)
      } catch { setError('Javob yuborilmadi. Internetni tekshirib, qayta urining.') }
      setBusy(false)
    }}>
      {questions.map((q, i) => {
        const verdict = result?.results[q.id]
        return (
          <fieldset key={q.id} className="q" disabled={!!result}>
            {q.kind !== 'blank' && <legend>{questions.length > 1 && `${i + 1}. `}{q.text}</legend>}
            <Field q={q} lessonId={lessonId} n={questions.length > 1 ? `${i + 1}. ` : ''} value={answers[q.id]} set={a => set(q.id, a)} />
            {typeof verdict === 'boolean' && <p className={`verdict ${verdict ? 'ok' : 'bad'}`}>{verdict ? 'Toʻgʻri' : 'Notoʻgʻri'}</p>}
            {result?.why?.[q.id] && <p className="why"><Icon name="bulb" size={18} /><span>{result.why[q.id]}</span></p>}
          </fieldset>
        )
      })}
      {error && <p className="note bad" role="alert">{error}</p>}
      {result ? (
        <div className="stack" role="status">
          {result.summary}
          {retry && !result.passed && <div><button type="button" className="btn line" onClick={() => { setResult(null); setAnswers(initial()) }}>Qayta urinish</button></div>}
        </div>
      ) : <div><button className="btn" disabled={busy}>{busy ? 'Yuborilmoqda' : questions.some(q => byTeacher(q.kind)) ? 'Ustozga yuborish' : 'Javobni tekshirish'}</button></div>}
    </form>
  )
}

function Field({ q, n, value, set, lessonId }: { q: PublicQuestion; lessonId?: number; n: string; value?: Answer; set: (a: Answer) => void }) {
  const list = Array.isArray(value) ? value : []
  const map = value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  switch (q.kind) {
    case 'single': case 'multiple': return (
      <div className="opts">{q.options.map(o => (
        <label key={o.id} className="choice">
          <input type={q.kind === 'single' ? 'radio' : 'checkbox'} name={q.id} required={q.kind === 'single'}
            checked={q.kind === 'single' ? value === o.id : list.includes(o.id)}
            onChange={e => set(q.kind === 'single' ? o.id : e.target.checked ? [...list, o.id] : list.filter(x => x !== o.id))} />
          <span>{o.text}</span>
        </label>))}
      </div>)
    case 'short': return <input className="in" aria-label="Javobingiz" required value={(value as string) ?? ''} onChange={e => set(e.target.value)} />
    case 'long': return <textarea className="in" aria-label="Javobingiz" required rows={6} value={(value as string) ?? ''} onChange={e => set(e.target.value)} placeholder="Javobingizni yozing. Uni ustoz tekshiradi." />
    case 'file': return <FileDrop access="work" lesson={lessonId} accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.txt,image/*,audio/*,video/*" label="Faylni tanlang" hint="Rasm, hujjat, audio yoki video. Video 100 MB gacha" onUploaded={f => set(f.id)} />
    case 'match': return (
      <div className="pairs">{q.options.map(o => (
        <label key={o.id}><span>{o.text}</span>
          <select className="in" required value={(map as Record<string, string>)[o.id] ?? ''} onChange={e => set({ ...(map as Record<string, string>), [o.id]: e.target.value })}>
            <option value="" disabled>Juftini tanlang</option>
            {q.pairs.map((p, i) => <option key={i}>{p}</option>)}
          </select>
        </label>))}
      </div>)
    case 'order': {
      const rows = list.map(id => q.options.find(o => o.id === id)!)
      const move = (i: number, by: number) => { const next = [...list];[next[i], next[i + by]] = [next[i + by], next[i]]; set(next) }
      return (
        <ol className="orders">{rows.map((o, i) => (
          <li key={o.id}><span>{o.text}</span>
            <button type="button" className="icon" disabled={!i} onClick={() => move(i, -1)} aria-label={`${o.text}: yuqoriga`}><Arrow up /></button>
            <button type="button" className="icon" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label={`${o.text}: pastga`}><Arrow /></button>
          </li>))}
        </ol>)
    }
    case 'blank': {
      const parts = q.text.split(/_{3,}/)
      return (
        <p style={{ lineHeight: 2.1 }}>{n}{parts.map((part, i) => (
          <span key={i}>{part}{i < parts.length - 1 && <input className="gap" aria-label={`${i + 1}-boʻsh joy`} required autoCapitalize="off" autoComplete="off"
            value={list[i] ?? ''} onChange={e => { const next = Array.from({ length: q.blanks }, (_, k) => list[k] ?? ''); next[i] = e.target.value; set(next) }} />}</span>
        ))}</p>)
    }
  }
}

const Arrow = ({ up }: { up?: boolean }) => <Icon name={up ? 'up' : 'down'} size={18} />
