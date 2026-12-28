import { describe, expect, it } from 'vitest'
import { segments } from './segments'

describe('segments', () => {
  it('marks the computed numbers in an answer', () => {
    expect(segments('Zostane ti 12,40 € a denne 1,20 €.', ['12,40 €', '1,20 €'])).toEqual([
      { text: 'Zostane ti ', num: false },
      { text: '12,40 €', num: true },
      { text: ' a denne ', num: false },
      { text: '1,20 €', num: true },
      { text: '.', num: false },
    ])
  })

  it('prefers the longest match and tolerates different spaces after rephrasing', () => {
    expect(segments('Mas 1\u00a0200 € (20 %).', ['200 €', '1 200 €', '20 %']).filter((s) => s.num).map((s) => s.text)).toEqual([
      '1\u00a0200 €',
      '20 %',
    ])
  })

  it('returns the plain text when there are no numbers', () => {
    expect(segments('Ahoj', [])).toEqual([{ text: 'Ahoj', num: false }])
  })
})
