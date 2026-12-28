import { describe, expect, it } from 'vitest'
import { parseStoredStep, STEPS } from './steps'

describe('stored onboarding step', () => {
  it('reads step names', () => {
    expect(STEPS[parseStoredStep('balances')]).toBe('balances')
    expect(STEPS[parseStoredStep('categories')]).toBe('categories')
  })

  it('maps indexes stored before the balances step existed', () => {
    expect(['0', '1', '2', '3', '4'].map((raw) => STEPS[parseStoredStep(raw)])).toEqual(['income', 'fixed', 'savings', 'goals', 'categories'])
  })

  it('falls back to the first step for missing or broken values', () => {
    expect([null, '', '9', '-1', '1.5', 'nope'].map(parseStoredStep)).toEqual([0, 0, 0, 0, 0, 0])
  })
})
