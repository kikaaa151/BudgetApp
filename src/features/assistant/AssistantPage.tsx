import { ChevronDown, Download, LoaderCircle, Send } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { answer, type AssistantContext } from '../../ai/assistant/assistant'
import { buildClassifier } from '../../ai/classifier'
import { hasWebGPU, isLlmReady, LLM_DOWNLOAD_MB, loadLlm, rephrase, unloadLlm, type LlmLanguage } from '../../ai/llm/rephrase'
import type { DefaultCategoryKey } from '../../core/types'
import { useDashboard, useData } from '../../data/store'
import { LANGUAGES } from '../../i18n'
import { categoryLabel } from '../../lib/categories'
import { useFormat } from '../../lib/format'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/Field'
import { PageTitle, ProgressBar, StatusNote } from '../../ui/primitives'

const CONSENT_KEY = 'budgetapp.llmConsent'
const EXAMPLES = ['screen.example1', 'help.example1', 'screen.example2', 'screen.example3'] as const

type Message =
  | { id: number; role: 'user'; text: string }
  | { id: number; role: 'assistant'; text: string; original?: string; showOriginal?: boolean; rephrasing?: boolean }
  | { id: number; role: 'error' }

type LlmStatus = 'checking' | 'unsupported' | 'idle' | 'loading' | 'ready' | 'error'

function readConsent(): boolean {
  try {
    return localStorage.getItem(CONSENT_KEY) === 'true'
  } catch {
    return false
  }
}

function writeConsent(value: boolean): void {
  try {
    if (value) localStorage.setItem(CONSENT_KEY, 'true')
    else localStorage.removeItem(CONSENT_KEY)
  } catch {
    // storage unavailable
  }
}

function useLlm() {
  const [status, setStatus] = useState<LlmStatus>(() => (isLlmReady() ? 'ready' : 'checking'))
  const [progress, setProgress] = useState(0)
  const generation = useRef(0)

  const start = useCallback(() => {
    const gen = ++generation.current
    writeConsent(true)
    setProgress(0)
    setStatus('loading')
    loadLlm((pct) => setProgress(pct)).then(
      () => {
        if (generation.current === gen) setStatus('ready')
        else if (!readConsent()) void unloadLlm()
      },
      () => {
        if (generation.current === gen) setStatus('error')
      },
    )
  }, [])

  const stop = useCallback(() => {
    generation.current++
    writeConsent(false)
    setProgress(0)
    setStatus('idle')
    void unloadLlm()
  }, [])

  useEffect(() => {
    if (isLlmReady()) return
    let alive = true
    void hasWebGPU().then((supported) => {
      if (!alive) return
      if (!supported) setStatus('unsupported')
      else if (readConsent()) start()
      else setStatus('idle')
    })
    return () => {
      alive = false
    }
  }, [start])

  return { status, progress, start, stop }
}

function LlmSection({ llm }: { llm: ReturnType<typeof useLlm> }) {
  const { t } = useTranslation('assistant')
  const { status, progress, start, stop } = llm
  return (
    <details className="group mt-8 border-t border-line pt-2">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-sm font-semibold [&::-webkit-details-marker]:hidden">
        {t('screen.llm.title')}
        <ChevronDown className="size-5 shrink-0 text-muted group-open:rotate-180" aria-hidden />
      </summary>
      <div className="grid gap-3 pt-2 pb-4 text-sm">
        <p>{t('screen.llm.description', { mb: LLM_DOWNLOAD_MB })}</p>
        <p className="text-muted">{t('screen.llm.source')}</p>
        <div aria-live="polite" className="grid gap-3">
          {status === 'checking' ? (
            <p className="flex items-center gap-2 text-muted">
              <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
              {t('screen.llm.checking')}
            </p>
          ) : null}
          {status === 'unsupported' ? <StatusNote tone="info">{t('screen.llm.unsupported')}</StatusNote> : null}
          {status === 'loading' ? (
            <div>
              <p className="num">{t('screen.llm.downloading', { pct: progress })}</p>
              <ProgressBar value={progress} label={t('screen.llm.progressLabel')} />
            </div>
          ) : null}
          {status === 'ready' ? <StatusNote tone="ok">{t('screen.llm.ready')}</StatusNote> : null}
          {status === 'error' ? <StatusNote tone="danger">{t('screen.llm.error')}</StatusNote> : null}
        </div>
        <div>
          {status === 'idle' ? (
            <Button icon={Download} onClick={start}>
              {t('screen.llm.download', { mb: LLM_DOWNLOAD_MB })}
            </Button>
          ) : null}
          {status === 'loading' ? <Button onClick={stop}>{t('screen.llm.cancel')}</Button> : null}
          {status === 'ready' ? <Button onClick={stop}>{t('screen.llm.unload')}</Button> : null}
          {status === 'error' ? <Button onClick={start}>{t('screen.llm.retry')}</Button> : null}
        </div>
      </div>
    </details>
  )
}

export default function AssistantPage() {
  const { t, i18n } = useTranslation('assistant')
  const { t: tc } = useTranslation()
  const { data } = useData()
  const d = useDashboard()
  const f = useFormat()
  const llm = useLlm()
  const [messages, setMessages] = useState<Message[]>([])
  const [question, setQuestion] = useState('')
  const [error, setError] = useState<string | null>(null)
  const nextId = useRef(1)
  const formRef = useRef<HTMLFormElement>(null)

  const language = i18n.language
  const classifier = useMemo(() => {
    const categoryIdByKey: Partial<Record<DefaultCategoryKey, string>> = {}
    for (const c of data.categories) if (c.key) categoryIdByKey[c.key] = c.id
    return buildClassifier({ categoryIdByKey, corrections: data.classifier_corrections })
  }, [data.categories, data.classifier_corrections])

  const ctx = useMemo<AssistantContext>(() => {
    const fixedT = i18n.getFixedT(language, 'assistant')
    return {
      input: d.input,
      budget: d.budget,
      pace: d.pace,
      categories: data.categories.map((c) => ({ id: c.id, name: categoryLabel(c, tc), key: c.key })),
      savedTotalCents: data.goals.reduce((sum, g) => sum + g.savedCents, 0),
      classify: (text) => classifier.classify(text),
      t: (key, vars) => String(fixedT(key, vars ?? {})),
      money: f.money,
    }
  }, [i18n, language, d, data.categories, data.goals, classifier, tc, f])

  useEffect(() => {
    if (messages.length) formRef.current?.scrollIntoView({ block: 'nearest' })
  }, [messages.length])

  const update = (id: number, patch: Partial<Extract<Message, { role: 'assistant' }>>) =>
    setMessages((list) => list.map((m) => (m.id === id && m.role === 'assistant' ? { ...m, ...patch } : m)))

  const ask = (raw: string) => {
    const text = raw.trim()
    if (!text) {
      setError(t('screen.emptyError'))
      formRef.current?.querySelector('input')?.focus()
      return
    }
    const userMsg: Message = { id: nextId.current++, role: 'user', text }
    const id = nextId.current++
    let reply: Message
    try {
      reply = { id, role: 'assistant', text: answer(text, ctx).text }
    } catch {
      reply = { id, role: 'error' }
    }
    const rephraseNow = reply.role === 'assistant' && isLlmReady()
    if (reply.role === 'assistant' && rephraseNow) reply.rephrasing = true
    setMessages((list) => [...list, userMsg, reply])
    setQuestion('')
    setError(null)
    if (reply.role === 'assistant' && rephraseNow) {
      const original = reply.text
      const lng: LlmLanguage = (LANGUAGES as readonly string[]).includes(language) ? (language as LlmLanguage) : 'sk'
      void rephrase(original, lng)
        .then((result) => update(id, result !== original ? { text: result, original, rephrasing: false } : { rephrasing: false }))
        .catch(() => update(id, { rephrasing: false }))
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    ask(question)
  }

  return (
    <div className="max-w-[720px]">
      <PageTitle>{t('screen.title')}</PageTitle>
      <StatusNote tone="info" className="-mt-4 mb-6">
        {t('screen.disclaimer')}
      </StatusNote>

      <div role="log" aria-live="polite" aria-label={t('screen.logLabel')} className="grid gap-2 border-t border-line pt-6">
        {messages.map((m) =>
          m.role === 'user' ? (
            <p key={m.id} className="ml-auto max-w-[85%] text-right font-medium not-first:mt-4">
              <span className="sr-only">{t('screen.you')}: </span>
              {m.text}
            </p>
          ) : m.role === 'error' ? (
            <StatusNote key={m.id} tone="danger">
              {t('screen.answerError')}
            </StatusNote>
          ) : (
            <div key={m.id} className="rounded-lg border border-line bg-surface px-4 py-3">
              <p className="whitespace-pre-line">
                <span className="sr-only">{t('screen.title')}: </span>
                {m.showOriginal && m.original ? m.original : m.text}
              </p>
              {m.rephrasing ? <p className="mt-1 text-xs text-muted">{t('screen.rephrasing')}</p> : null}
              {m.original ? (
                <div className="mt-1 flex flex-wrap items-center gap-x-3">
                  <span className="text-xs text-muted">{t('screen.rephrased')}</span>
                  <Button variant="link" aria-pressed={Boolean(m.showOriginal)} onClick={() => update(m.id, { showOriginal: !m.showOriginal })}>
                    {m.showOriginal ? t('screen.showRephrased') : t('screen.showOriginal')}
                  </Button>
                </div>
              ) : null}
            </div>
          ),
        )}
      </div>

      {messages.length === 0 ? (
        <div>
          <p className="text-muted">{t('screen.empty')}</p>
          <h2 className="mt-4 text-sm font-semibold">{t('screen.examplesTitle')}</h2>
          <ul className="mt-1 divide-y divide-line">
            {EXAMPLES.map((key) => (
              <li key={key}>
                <button
                  type="button"
                  className="-mx-2 flex min-h-11 w-[calc(100%+16px)] items-center rounded-sm px-2 text-left font-medium text-accent hover:bg-accent-soft"
                  onClick={() => {
                    ask(t(key))
                    formRef.current?.querySelector('input')?.focus()
                  }}
                >
                  {t(key)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <form ref={formRef} onSubmit={submit} noValidate className="mt-6 grid scroll-mb-[calc(var(--nav-h)+var(--safe-b)+16px)] grid-cols-[minmax(0,1fr)_auto] items-start gap-2 lg:scroll-mb-4">
        <TextField
          label={t('screen.inputLabel')}
          value={question}
          maxLength={300}
          autoComplete="off"
          enterKeyHint="send"
          error={error}
          onChange={(e) => {
            setQuestion(e.target.value)
            if (error) setError(null)
          }}
        />
        <Button type="submit" variant="primary" icon={Send} className="mt-6">
          {t('screen.send')}
        </Button>
      </form>

      <LlmSection llm={llm} />
    </div>
  )
}
