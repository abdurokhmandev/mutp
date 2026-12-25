'use client'
import { useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { sendQuiz } from '@/app/actions'
import type { PublicQuestion } from '@/lib/quiz'
import { cheer } from './cheer'
import { Quiz } from './quiz'

export function LessonQuiz({ lessonId, questions, passPercent, canTry, palette, seed, children }: { palette: string; seed: string; lessonId: number; questions: PublicQuestion[]; passPercent: number; canTry: boolean; children: ReactNode }) {
  const router = useRouter()
  // Javob yuborilgach sahifa yangilanadi; shu tashrifda chiqqan natija ekranda qolishi kerak
  const [sent, setSent] = useState(false)
  if (!canTry && !sent) return children
  return <Quiz lessonId={lessonId} questions={questions} retry={canTry} submit={async answers => {
    const r = await sendQuiz(lessonId, answers)
    if ('error' in r) return { error: r.error! }
    setSent(true)
    if (r.passed) cheer(palette, seed)
    router.refresh()
    return {
      results: r.results, why: r.why, passed: r.passed || r.pending,
      summary: r.pending ? <p className="note warn">Javobingiz ustozga yuborildi. Baholangach xabar keladi.</p>
        : <p className={`note ${r.passed ? 'ok' : 'warn'}`}>{r.total} tadan {r.correct} tasi toʻgʻri: {r.score}%. {r.passed ? 'Testdan oʻtdingiz.' : `Oʻtish uchun ${passPercent}% kerak.`}</p>,
    }
  }} />
}
