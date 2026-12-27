import { z } from 'zod'
import { DEFAULT_CATEGORY_KEYS } from '../core/types'
import { DEFAULT_WINDFALL_SAVINGS_PCT } from '../core/windfall'
import { EXPORT_SCHEMA_VERSION } from './export'
import { TABLES, type AppData, type TableName } from './types'

const MAX_CENTS = 100_000_000_000
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const stamp = z.string().min(1).max(40)
const id = z.string().min(1).max(100)
const cents = z.number().int().min(0).max(MAX_CENTS)
const positiveCents = z.number().int().min(1).max(MAX_CENTS)
const frequency = z.enum(['monthly', 'yearly'])
const row = { id, updatedAt: stamp }
const balanceLink = { accountId: id.nullable(), balanceAt: stamp.nullable() }

const profile = z.object({
  payday: z.number().int().min(1).max(31),
  savingsPct: z.number().int().min(0).max(80),
  windfallSavingsPct: z.number().int().min(0).max(100),
  onboardingDone: z.boolean(),
  language: z.enum(['sk', 'en', 'de']),
  createdAt: stamp,
  updatedAt: stamp,
})

const tables = {
  income_sources: z.object({ ...row, name: z.string().min(1).max(100), amountCents: cents, frequency, kind: z.enum(['regular', 'irregular']) }),
  income_receipts: z.object({ ...row, ...balanceLink, sourceId: id, amountCents: positiveCents, receivedOn: isoDate, note: z.string().max(200) }),
  accounts: z.object({ ...row, name: z.string().min(1).max(100), kind: z.enum(['bank', 'cash', 'savings']), balanceCents: z.number().int().min(-MAX_CENTS).max(MAX_CENTS), asOf: stamp, createdAt: stamp.optional() }),
  fixed_payments: z.object({ ...row, ...balanceLink, fixedId: id, dueDate: isoDate, amountCents: cents, paidOn: isoDate }),
  fixed_expenses: z.object({
    ...row,
    name: z.string().min(1).max(100),
    amountCents: cents,
    frequency,
    dueDay: z.number().int().min(1).max(31),
    dueMonth: z.number().int().min(1).max(12).nullable(),
  }),
  categories: z.object({
    ...row,
    key: z.enum(DEFAULT_CATEGORY_KEYS).optional(),
    name: z.string().min(1).max(50),
    priority: z.enum(['low', 'medium', 'high']),
    minCents: cents,
    baseShare: z.number().int().min(0).max(1000),
  }),
  goals: z.object({
    ...row,
    kind: z.enum(['goal', 'reserve']),
    name: z.string().min(1).max(100),
    targetCents: cents,
    savedCents: cents,
    targetDate: isoDate.nullable(),
    reserveMonths: z.union([z.literal(1), z.literal(3), z.literal(6)]).nullable(),
  }),
  expenses: z.object({
    ...row,
    ...balanceLink,
    amountCents: positiveCents,
    description: z.string().max(200),
    categoryId: id,
    spentOn: isoDate,
    source: z.enum(['manual', 'import', 'recurring']),
    recurringId: id.nullable(),
    importHash: z.string().max(100).nullable(),
  }),
  recurring_payments: z.object({
    ...row,
    amountCents: positiveCents,
    description: z.string().max(200),
    categoryId: id,
    frequency: z.enum(['weekly', 'monthly', 'yearly']),
    startDate: isoDate,
    endDate: isoDate.nullable(),
    occurrences: z.number().int().min(0),
    active: z.boolean(),
  }),
  classifier_corrections: z.object({ ...row, description: z.string().min(1).max(200), categoryId: id }),
  period_closures: z.object({
    ...row,
    periodStart: isoDate,
    periodEnd: isoDate,
    limitCents: cents,
    spentCents: cents,
    savingsCents: cents,
    carryoverCents: cents,
  }),
} satisfies Record<TableName, z.ZodType>

const backupSchema = z.object({
  schemaVersion: z.number().int(),
  exportedAt: stamp,
  data: z.object({
    profile: profile.nullable(),
    income_sources: z.array(tables.income_sources),
    income_receipts: z.array(tables.income_receipts),
    accounts: z.array(tables.accounts),
    fixed_payments: z.array(tables.fixed_payments),
    fixed_expenses: z.array(tables.fixed_expenses),
    categories: z.array(tables.categories),
    goals: z.array(tables.goals),
    expenses: z.array(tables.expenses),
    recurring_payments: z.array(tables.recurring_payments),
    classifier_corrections: z.array(tables.classifier_corrections),
    period_closures: z.array(tables.period_closures),
  }),
})

export type BackupError = 'json' | 'version' | 'schema' | 'references' | 'duplicates'

export interface ParsedBackup {
  exportedAt: string
  data: AppData
  counts: Record<TableName, number>
}

export type BackupResult = { ok: true; backup: ParsedBackup } | { ok: false; error: BackupError; detail?: string }

type Json = Record<string, unknown>

function migrateV2(raw: Json): Json {
  const data = (raw.data ?? {}) as Json
  const payday = ((data.profile as Json | null | undefined)?.payday as number | undefined) ?? 1
  const unlinked = (rows: unknown) => (Array.isArray(rows) ? rows.map((r: Json) => ({ accountId: null, balanceAt: null, ...r })) : rows)
  return {
    ...raw,
    schemaVersion: 3,
    data: {
      ...data,
      accounts: data.accounts ?? [],
      fixed_payments: data.fixed_payments ?? [],
      fixed_expenses: Array.isArray(data.fixed_expenses)
        ? data.fixed_expenses.map((f: Json) => ({ dueDay: payday, dueMonth: f.frequency === 'yearly' ? 1 : null, ...f }))
        : data.fixed_expenses,
      expenses: unlinked(data.expenses),
      income_receipts: unlinked(data.income_receipts),
    },
  }
}

function migrateV1(raw: Json): Json {
  const data = (raw.data ?? {}) as Json
  const profile = data.profile as Json | null | undefined
  return {
    ...raw,
    schemaVersion: 2,
    data: {
      ...data,
      profile: profile ? { windfallSavingsPct: DEFAULT_WINDFALL_SAVINGS_PCT, ...profile } : profile,
      income_receipts: data.income_receipts ?? [],
      goals: Array.isArray(data.goals) ? data.goals.map((g: Json) => ({ reserveMonths: null, ...g })) : data.goals,
    },
  }
}

export function parseBackup(text: string): BackupResult {
  let raw: unknown
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    return { ok: false, error: 'json' }
  }
  const version = (raw as { schemaVersion?: unknown } | null)?.schemaVersion
  if (version === 1) raw = migrateV2(migrateV1(raw as Json))
  else if (version === 2) raw = migrateV2(raw as Json)
  else if (version !== EXPORT_SCHEMA_VERSION) return { ok: false, error: 'version', detail: String(version ?? '') }

  const parsed = backupSchema.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    return { ok: false, error: 'schema', detail: issue ? issue.path.join('.') : undefined }
  }
  const data = parsed.data.data as AppData

  for (const table of TABLES) {
    const ids = data[table].map((r) => r.id)
    if (new Set(ids).size !== ids.length) return { ok: false, error: 'duplicates', detail: table }
  }
  const categoryIds = new Set(data.categories.map((c) => c.id))
  const recurringIds = new Set(data.recurring_payments.map((r) => r.id))
  const incomeIds = new Set(data.income_sources.map((s) => s.id))
  const fixedIds = new Set(data.fixed_expenses.map((f) => f.id))
  const accountIds = new Set(data.accounts.map((a) => a.id))
  const badAccount = (r: { id: string; accountId: string | null }) => r.accountId !== null && !accountIds.has(r.accountId)
  const broken =
    data.expenses.find((e) => !categoryIds.has(e.categoryId) || (e.recurringId !== null && !recurringIds.has(e.recurringId))) ??
    data.recurring_payments.find((r) => !categoryIds.has(r.categoryId)) ??
    data.classifier_corrections.find((c) => !categoryIds.has(c.categoryId)) ??
    data.income_receipts.find((r) => !incomeIds.has(r.sourceId)) ??
    data.fixed_payments.find((p) => !fixedIds.has(p.fixedId)) ??
    [...data.expenses, ...data.income_receipts, ...data.fixed_payments].find(badAccount)
  if (broken) return { ok: false, error: 'references', detail: broken.id }

  const counts = Object.fromEntries(TABLES.map((t) => [t, data[t].length])) as Record<TableName, number>
  return { ok: true, backup: { exportedAt: parsed.data.exportedAt, data, counts } }
}
