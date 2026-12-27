import { describe, expect, it } from 'vitest'
import { deterministicId } from './id'

describe('deterministicId', () => {
  it('produces a stable RFC 4122 shaped UUID per seed', () => {
    const id = deterministicId('9b2f6c1e-0000-4000-8000-000000000001:2026-12-15')
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(deterministicId('9b2f6c1e-0000-4000-8000-000000000001:2026-12-15')).toBe(id)
    expect(deterministicId('9b2f6c1e-0000-4000-8000-000000000001:2027-01-15')).not.toBe(id)
  })

  it('has no collisions across many recurring occurrences', () => {
    const ids = new Set<string>()
    for (let r = 0; r < 50; r++) for (let d = 0; d < 400; d++) ids.add(deterministicId(`rule-${r}:${d}`))
    expect(ids.size).toBe(20_000)
  })
})
