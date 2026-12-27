import { describe, expect, it } from 'vitest'
import { allocateByWeights, parseAmount, percentOf, sum } from './money'

describe('percentOf', () => {
  it('rounds half up on whole cents', () => {
    expect(percentOf(1050, 15)).toBe(158)
    expect(percentOf(333, 10)).toBe(33)
    expect(percentOf(0, 30)).toBe(0)
    expect(percentOf(1000, 0)).toBe(0)
  })
})

describe('allocateByWeights', () => {
  it('sums exactly to the total', () => {
    const parts = allocateByWeights(100, [1, 1, 1])
    expect(sum(parts)).toBe(100)
    expect(parts).toEqual([34, 33, 33])
  })

  it('is deterministic and handles zero weights', () => {
    expect(allocateByWeights(7, [0, 2, 0, 1])).toEqual([0, 5, 0, 2])
    expect(allocateByWeights(10, [0, 0])).toEqual([0, 0])
  })

  it('never loses a cent across many totals', () => {
    for (let total = 0; total < 2000; total += 7) {
      expect(sum(allocateByWeights(total, [90, 30, 20, 30, 15, 10, 10]))).toBe(total)
    }
  })
})

describe('parseAmount', () => {
  it.each([
    ['60', 6000],
    ['60 €', 6000],
    ['12,5', 1250],
    ['12.50', 1250],
    ['1 234,56', 123456],
    ['1.234,56', 123456],
    ['1,234.56', 123456],
    ['-8,90', -890],
    ['0,05', 5],
  ])('%s → %d', (input, cents) => {
    expect(parseAmount(input)).toBe(cents)
  })

  it.each(['', 'abc', '1,2,3', '12.345,6,7', '€'])('rejects %j', (input) => {
    expect(parseAmount(input)).toBeNull()
  })
})
