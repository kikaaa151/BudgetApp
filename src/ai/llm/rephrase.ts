import type { MLCEngine } from '@mlc-ai/web-llm'

export const LLM_MODEL_ID = 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC'
export const LLM_DOWNLOAD_MB = 280

export type LlmLanguage = 'sk' | 'en' | 'de'

const LANGUAGE_NAMES: Record<LlmLanguage, string> = { sk: 'Slovak', en: 'English', de: 'German' }

let engine: MLCEngine | null = null
let loading: Promise<void> | null = null

interface GpuLike {
  requestAdapter(): Promise<unknown>
}

export async function hasWebGPU(): Promise<boolean> {
  const gpu = typeof navigator === 'undefined' ? undefined : (navigator as { gpu?: GpuLike }).gpu
  if (!gpu) return false
  try {
    return (await gpu.requestAdapter()) != null
  } catch {
    return false
  }
}

export function loadLlm(onProgress: (pct: number) => void): Promise<void> {
  if (engine) return Promise.resolve()
  loading ??= (async () => {
    try {
      const { CreateMLCEngine } = await import('@mlc-ai/web-llm')
      engine = await CreateMLCEngine(LLM_MODEL_ID, {
        initProgressCallback: (report) => onProgress(Math.round(report.progress * 100)),
      })
    } finally {
      loading = null
    }
  })()
  return loading
}

export function isLlmReady(): boolean {
  return engine !== null
}

export async function unloadLlm(): Promise<void> {
  const current = engine
  engine = null
  await current?.unload()
}

function systemPrompt(language: LlmLanguage): string {
  return [
    `Rephrase the user's text in ${LANGUAGE_NAMES[language]} so it sounds natural and friendly.`,
    'Keep every number, percentage and currency exactly as written.',
    'Do not add any new information, advice or numbers.',
    'Use at most 2 sentences. Reply with the rephrased text only.',
  ].join(' ')
}

export async function rephrase(text: string, language: LlmLanguage): Promise<string> {
  if (!engine) return text
  try {
    const reply = await engine.chat.completions.create({
      messages: [
        { role: 'system', content: systemPrompt(language) },
        { role: 'user', content: text },
      ],
      temperature: 0.2,
      max_tokens: 200,
    })
    const candidate = reply.choices[0]?.message.content?.trim() ?? ''
    return numbersPreserved(text, candidate) ? candidate : text
  } catch {
    return text
  }
}

const NUMBER_TOKEN_RE = /\d{1,3}(?:[ \u00a0\u202f.]\d{3})+(?:,\d+)?(?:\s*%)?|\d+(?:[.,]\d+)?(?:\s*%)?/g

function numberTokens(text: string): string[] {
  return (text.match(NUMBER_TOKEN_RE) ?? []).map((t) => t.replace(/[\s\u00a0\u202f]/g, '')).sort()
}

export function numbersPreserved(original: string, candidate: string): boolean {
  const trimmed = candidate.trim()
  if (!trimmed || trimmed.length > original.length * 2) return false
  const a = numberTokens(original)
  const b = numberTokens(trimmed)
  return a.length === b.length && a.every((t, i) => t === b[i])
}
