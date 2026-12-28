export const STEPS = ['income', 'fixed', 'balances', 'savings', 'goals', 'categories'] as const
export type StepName = (typeof STEPS)[number]
export const OPTIONAL = new Set<StepName>(['balances', 'goals', 'categories'])
export const SKIPPABLE = new Set<StepName>(['balances', 'goals'])
export const STEP_KEY = 'budgetapp.onboardingStep'
/** Older versions stored the step index of this list. */
const LEGACY_STEPS: readonly StepName[] = ['income', 'fixed', 'savings', 'goals', 'categories']

export function parseStoredStep(raw: string | null): number {
  if (!raw) return 0
  const byName = STEPS.indexOf(raw as StepName)
  if (byName >= 0) return byName
  const n = Number(raw)
  const legacy = Number.isInteger(n) ? LEGACY_STEPS[n] : undefined
  return legacy ? STEPS.indexOf(legacy) : 0
}
