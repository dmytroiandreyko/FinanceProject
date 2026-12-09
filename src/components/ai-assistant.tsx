'use client'

import { Fragment, useEffect, useId, useRef, useState, useTransition } from 'react'
import { askAssistantAction } from '../actions/ai.ts'
import type { DictKey } from '../i18n/index.ts'
import { useI18n } from './i18n.tsx'

type Turn = { role: 'user' | 'assistant'; content: string }

const QUICK: DictKey[] = ['ai.quick.analyze', 'ai.quick.explain', 'ai.quick.whatif', 'ai.quick.cut']

/** **жирний** усередині рядка — без HTML-ін'єкцій (React екранує текст) */
function Inline({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
        part.startsWith('**') && part.endsWith('**') ? <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>,
      )}
    </>
  )
}

/** Мінімальний Markdown: абзаци та списки «- » / «1. » */
function Answer({ text }: { text: string }) {
  const blocks: { list: boolean; lines: string[] }[] = []
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line) {
      blocks.push({ list: false, lines: [] })
      continue
    }
    const item = /^([-*•]|\d+[.)])\s+/.exec(line)
    const last = blocks[blocks.length - 1]
    if (item) {
      if (last?.list) last.lines.push(line.slice(item[0].length))
      else blocks.push({ list: true, lines: [line.slice(item[0].length)] })
    } else if (last && !last.list && last.lines.length) last.lines.push(line.replace(/^#+\s*/, ''))
    else blocks.push({ list: false, lines: [line.replace(/^#+\s*/, '')] })
  }
  return (
    <div className="space-y-2">
      {blocks
        .filter((b) => b.lines.length)
        .map((b, i) =>
          b.list ? (
            <ul key={i} className="list-disc space-y-1 pl-4">
              {b.lines.map((l, j) => (
                <li key={j}>
                  <Inline text={l} />
                </li>
              ))}
            </ul>
          ) : (
            <p key={i}>
              <Inline text={b.lines.join(' ')} />
            </p>
          ),
        )}
    </div>
  )
}

function SparkIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
      <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z" />
    </svg>
  )
}

export function AiAssistant({ projectId, projectName, enabled }: { projectId: string; projectName: string; enabled: boolean }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [turns, setTurns] = useState<Turn[]>([])
  const [input, setInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const panelId = useId()

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [turns, pending])

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const send = (text: string) => {
    const content = text.trim()
    if (!content || pending) return
    const next: Turn[] = [...turns, { role: 'user', content }]
    setTurns(next)
    setInput('')
    setError(null)
    start(async () => {
      // надсилаємо лише останні 12 реплік — досить для контексту й не впираємось у ліміти
      const r = await askAssistantAction(projectId, next.slice(-12))
      if (r.ok) setTurns((cur) => [...cur, { role: 'assistant', content: r.data }])
      else setError(r.error)
    })
  }

  return (
    <>
      {open && (
        <section
          id={panelId}
          role="dialog"
          aria-label={t('ai.title')}
          className="fixed right-4 bottom-24 z-40 flex h-[min(600px,calc(100dvh-8rem))] w-[min(400px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-surface shadow-2xl shadow-slate-900/10 sm:right-6 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/40"
        >
          <header className="flex items-start gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-lilac-50 text-lilac-700 dark:bg-lilac-500/15 dark:text-lilac-300">
              <SparkIcon className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">{t('ai.title')}</h2>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">{projectName}</p>
            </div>
            {turns.length > 0 && (
              <button type="button" onClick={() => (setTurns([]), setError(null))} className="rounded-full px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100">
                {t('ai.clear')}
              </button>
            )}
            <button type="button" onClick={() => setOpen(false)} aria-label={t('ai.close')} className="rounded-full p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100">
              <svg viewBox="0 0 20 20" className="h-5 w-5" fill="currentColor" aria-hidden="true"><path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" /></svg>
            </button>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4 text-sm leading-relaxed" aria-live="polite">
            {!enabled ? (
              <p className="rounded-lg bg-peach-50 p-3 text-peach-700 dark:bg-peach-500/12 dark:text-peach-300">{t('ai.disabled')}</p>
            ) : turns.length === 0 ? (
              <div>
                <p className="text-slate-600 dark:text-slate-300">{t('ai.hello')}</p>
                <div className="mt-4 flex flex-col items-start gap-2">
                  {QUICK.map((k) => (
                    <button key={k} type="button" onClick={() => send(t(k))} className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-left text-xs font-medium text-indigo-800 transition hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200 dark:hover:bg-indigo-500/20">
                      {t(k)}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              turns.map((m, i) =>
                m.role === 'user' ? (
                  <div key={i} className="ml-8 rounded-2xl rounded-br-md bg-indigo-600 px-3.5 py-2 whitespace-pre-wrap text-white dark:bg-indigo-500/25 dark:text-indigo-50">
                    {m.content}
                  </div>
                ) : (
                  <div key={i} className="mr-4 rounded-2xl rounded-bl-md bg-slate-100 px-3.5 py-2.5 text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                    <Answer text={m.content} />
                  </div>
                ),
              )
            )}
            {pending && (
              <div className="mr-4 inline-flex items-center gap-1.5 rounded-2xl rounded-bl-md bg-slate-100 px-3.5 py-3 dark:bg-slate-800" aria-label={t('ai.thinking')}>
                {[0, 150, 300].map((d) => (
                  <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: `${d}ms` }} />
                ))}
              </div>
            )}
            {error && <p className="rounded-lg bg-red-50 p-3 text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
          </div>

          {enabled && (
            <form
              className="border-t border-slate-200 p-3 dark:border-slate-800"
              onSubmit={(e) => {
                e.preventDefault()
                send(input)
              }}
            >
              <div className="flex items-end gap-2">
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={input}
                  maxLength={1000}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      send(input)
                    }
                  }}
                  placeholder={t('ai.placeholder')}
                  aria-label={t('ai.placeholder')}
                  className="input max-h-32 min-h-10 resize-none rounded-2xl"
                />
                <button type="submit" disabled={pending || !input.trim()} aria-label={t('ai.send')} className="btn-primary h-10 w-10 shrink-0 p-0">
                  <svg viewBox="0 0 20 20" className="h-4.5 w-4.5" fill="currentColor" aria-hidden="true"><path d="M3.1 2.3a.75.75 0 0 0-.98.97l2.3 5.98a1 1 0 0 0 .78.63l5.55.87c.17.03.17.27 0 .3l-5.55.88a1 1 0 0 0-.78.62l-2.3 5.98a.75.75 0 0 0 .98.97l14.5-6.98a.75.75 0 0 0 0-1.35L3.1 2.3Z" /></svg>
                </button>
              </div>
              <p className="mt-2 px-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">{t('ai.note')}</p>
            </form>
          )}
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={open ? t('ai.close') : t('ai.open')}
        title={t('ai.title')}
        className="fixed right-4 bottom-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-indigo-600 text-white shadow-lg shadow-indigo-900/20 transition hover:scale-105 hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 sm:right-6 dark:bg-indigo-400 dark:text-slate-950 dark:hover:bg-indigo-300"
      >
        {open ? (
          <svg viewBox="0 0 20 20" className="h-6 w-6" fill="currentColor" aria-hidden="true"><path d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z" /></svg>
        ) : (
          <SparkIcon />
        )}
      </button>
    </>
  )
}
