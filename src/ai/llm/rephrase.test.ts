import { describe, expect, it } from 'vitest'
import { isLlmReady, numbersPreserved, rephrase } from './rephrase'

const original = 'Áno, 60,00 € si môžeš dovoliť. Potom ti zostane 1 234,50 € a denne budeš mať 45,10 €.'

describe('numbersPreserved', () => {
  it('accepts a rephrasing that keeps the numbers in the same order', () => {
    expect(
      numbersPreserved(original, 'Môžeš si dovoliť 60,00 €. Ostane ti 1 234,50 €, čiže 45,10 € na deň.'),
    ).toBe(true)
  })

  it('rejects swapped numbers even when the set is identical', () => {
    expect(numbersPreserved(original, 'Áno, 60,00 € si môžeš dovoliť. Potom ti zostane 45,10 € a denne budeš mať 1 234,50 €.')).toBe(false)
  })

  it('treats different spacing of thousands and percent as equal', () => {
    expect(numbersPreserved(original, 'Áno, 60,00 € je v poriadku, zostane 1\u00a0234,50 € a 45,10 € denne.')).toBe(true)
    expect(numbersPreserved('Sporenie 30 % je v poriadku.', 'Sporiť 30% je v poriadku.')).toBe(true)
  })

  it('rejects changed, missing or added numbers', () => {
    expect(numbersPreserved(original, 'Áno, 60 € si môžeš dovoliť, zostane 1 234,50 € a 45,10 € denne.')).toBe(false)
    expect(numbersPreserved(original, 'Áno, 60,00 € si môžeš dovoliť.')).toBe(false)
    expect(numbersPreserved(original, `${original} Ušetríš 10 €.`)).toBe(false)
    expect(numbersPreserved('Sporenie 30 % je v poriadku.', 'Sporenie 30 je v poriadku.')).toBe(false)
  })

  it('rejects empty or overly long candidates', () => {
    expect(numbersPreserved(original, '   ')).toBe(false)
    expect(numbersPreserved('Máš 10 €.', 'Máš 10 €. ' + 'a'.repeat(30))).toBe(false)
  })
})

describe('rephrase', () => {
  it('returns the original text when no model is loaded', async () => {
    expect(isLlmReady()).toBe(false)
    await expect(rephrase(original, 'sk')).resolves.toBe(original)
  })
})
