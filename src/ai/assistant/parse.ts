import { parseAmount, type Cents } from '../../core/money'
import type { DefaultCategoryKey } from '../../core/types'

export type Intent =
  | { type: 'afford'; amountCents: Cents; categoryId?: string }
  | { type: 'category_left'; categoryId: string }
  | { type: 'today' }
  | { type: 'week' }
  | { type: 'total_left' }
  | { type: 'whatif_savings'; pct: number }
  | { type: 'whatif_income'; deltaCents?: Cents; incomeCents?: Cents }
  | { type: 'savings_status' }
  | { type: 'help' }

export interface CategoryRef {
  id: string
  name: string
  key?: DefaultCategoryKey
}

export type Classifier = (text: string) => { categoryId: string; confidence: number } | null

export const MIN_CLASSIFY_CONFIDENCE = 0.6

const SYNONYMS: Record<DefaultCategoryKey, readonly string[]> = {
  food: ['jedlo', 'potraviny', 'nákup', 'obed', 'večera', 'reštaurácia', 'food', 'groceries', 'essen', 'lebensmittel'],
  transport: ['doprava', 'benzín', 'nafta', 'auto', 'mhd', 'vlak', 'taxi', 'transport', 'fuel', 'verkehr', 'tanken'],
  housing_other: ['domácnosť', 'byt', 'nábytok', 'household', 'haushalt'],
  health: ['zdravie', 'lekáreň', 'lieky', 'lekár', 'health', 'pharmacy', 'gesundheit', 'apotheke'],
  entertainment: ['zábava', 'kino', 'koncert', 'fun', 'entertainment', 'unterhaltung', 'freizeit'],
  clothing: ['oblečenie', 'topánky', 'šaty', 'clothes', 'kleidung', 'schuhe'],
  other: ['iné', 'ostatné', 'other', 'sonstiges'],
}

export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u00a0\u202f]/g, ' ')
    .toLowerCase()
}

const NUMBER_RE = /(?<![\d.,])(?:\d{1,3}(?:[ .]\d{3})+(?!\d)|\d+)(?:[.,]\d{1,2}(?!\d))?/g
const PERCENT_AFTER_RE = /^\s*(?:%|perc|prozent)/
const CURRENCY_AFTER_RE = /^\s*(?:€|eur)/
const PRICE_BEFORE_RE = /(?:\b(?:za|for|fur|um|o|by)\s*|€\s*)$/

export function extractAmount(text: string): Cents | null {
  const n = normalize(text)
  let fallback: Cents | null = null
  for (const m of n.matchAll(NUMBER_RE)) {
    const end = m.index + m[0].length
    const after = n.slice(end)
    if (PERCENT_AFTER_RE.test(after)) continue
    const cents = parseAmount(m[0])
    if (cents === null) continue
    if (CURRENCY_AFTER_RE.test(after) || PRICE_BEFORE_RE.test(n.slice(0, m.index))) return cents
    fallback ??= cents
  }
  return fallback
}

export function extractPercent(text: string): number | null {
  const m = /(\d+(?:[.,]\d+)?)\s*(?:%|percent|perc|prozent)/.exec(normalize(text))
  return m ? Number(m[1]!.replace(',', '.')) : null
}

function words(n: string): string[] {
  return n.split(/[^a-z0-9]+/).filter(Boolean)
}

function stemMatch(word: string, term: string): boolean {
  if (term.length >= 5) return word.startsWith(term.slice(0, 5))
  if (word.startsWith(term)) return word.length <= term.length + 2
  return /[aeiouy]$/.test(term) && word.length >= term.length && word.length <= term.length + 1 && word.startsWith(term.slice(0, -1))
}

export function detectCategory(text: string, categories: readonly CategoryRef[]): string | undefined {
  const n = normalize(text)
  const ws = words(n)
  for (const c of categories) {
    const name = normalize(c.name).trim()
    const first = words(name)[0]
    if (!first) continue
    if ((name.includes(' ') && n.includes(name)) || ws.some((w) => stemMatch(w, first))) return c.id
  }
  for (const c of categories) {
    if (!c.key) continue
    const terms = SYNONYMS[c.key].map(normalize)
    if (ws.some((w) => terms.some((t) => stemMatch(w, t)))) return c.id
  }
  return undefined
}

const WHATIF_RE = /\b(?:co ak|co keby|keby|ak by|ak budem|what if|suppose|was ware wenn|was wenn|wenn ich|angenommen)\b/
const SAVE_RE = /setr|spor|\bsav|\bspar/
const INCOME_RE = /zarab|prijem|prijm|\bplat(?:u|om|e)?\b|\bmzd|vyplat|\bearn|income|salary|verdien|einkommen|gehalt|\blohn/
const DELTA_RE =
  /\b(?:viac|menej|more|less|mehr|weniger|navyse|extra|plus|minus)\b|\b(?:zvys|zniz|raise|increase|decrease|drop)|\b(?:o|by|um)\s+[+-]?\d|[+-]\s*\d/
const NEGATIVE_RE = /\b(?:menej|less|weniger|minus)\b|\b(?:zniz|decrease|drop)|-\s*\d/
const SAVINGS_STATUS_RE =
  /usetril|usetrila|nasporil|sporeni|setreni|odlozen|\bsaved\b|\bsavings\b|gespart|erspar|\bsparen\b|sparst/
const TODAY_RE = /\bdnes|\btoday\b|\bheute\b|\bna den\b|\bdenne\b|\bdaily\b|\bper day\b|\bpro tag\b|\btaglich\b/
const WEEK_RE = /tyzd|\bweek|\bwoche/
const LEFT_RE = /ostal|ostava|zostal|zostava|zvys|\bleft\b|remain|bleibt|ubrig|\brest\b|mesiac|\bmonth|\bmonat|celkom|spolu|\btotal/

export function detectIntent(text: string, categories: readonly CategoryRef[], classify?: Classifier): Intent {
  const n = normalize(text)
  const pct = extractPercent(n)
  const amount = extractAmount(n)
  const whatIf = WHATIF_RE.test(n)

  if (pct !== null && (whatIf || SAVE_RE.test(n)) && !INCOME_RE.test(n)) return { type: 'whatif_savings', pct }
  if (amount !== null && INCOME_RE.test(n)) {
    if (!DELTA_RE.test(n)) return { type: 'whatif_income', incomeCents: amount }
    return { type: 'whatif_income', deltaCents: NEGATIVE_RE.test(n) ? -amount : amount }
  }
  if (SAVINGS_STATUS_RE.test(n) && !whatIf) return { type: 'savings_status' }

  const categoryId = detectCategory(n, categories)
  if (amount !== null) {
    if (categoryId) return { type: 'afford', amountCents: amount, categoryId }
    const guess = classify?.(text)
    return guess && guess.confidence >= MIN_CLASSIFY_CONFIDENCE
      ? { type: 'afford', amountCents: amount, categoryId: guess.categoryId }
      : { type: 'afford', amountCents: amount }
  }
  if (categoryId) return { type: 'category_left', categoryId }
  if (TODAY_RE.test(n)) return { type: 'today' }
  if (WEEK_RE.test(n)) return { type: 'week' }
  if (LEFT_RE.test(n)) return { type: 'total_left' }
  return { type: 'help' }
}
