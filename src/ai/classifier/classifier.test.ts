import { describe, expect, it } from 'vitest'
import { DEFAULT_CATEGORY_KEYS, type DefaultCategoryKey } from '../../core/types'
import { evaluate, splitSeed } from './evaluate'
import { buildClassifier, LOW_CONFIDENCE } from './index'
import { NaiveBayesClassifier } from './naiveBayes'
import { SEED_EXAMPLES } from './seed'
import { tokenize } from './tokenize'

const categoryIdByKey = Object.fromEntries(DEFAULT_CATEGORY_KEYS.map((k) => [k, `cat-${k}`])) as Record<
  DefaultCategoryKey,
  string
>

describe('tokenize', () => {
  it('strips diacritics, lowercases and adds prefix features', () => {
    expect(tokenize('Benzín cestou do Žiliny')).toEqual(['benzin', 'p:benzi', 'cestou', 'p:cesto', 'ziliny', 'p:zilin'])
  })

  it('drops digits, short tokens and bank-statement noise', () => {
    expect(tokenize('PLATBA KARTOU 12.03. POS LIDL SK s.r.o. a.s. Nákup 4,50 EUR')).toEqual(['lidl'])
  })
})

describe('NaiveBayesClassifier', () => {
  const model = new NaiveBayesClassifier().train([
    { text: 'Lidl potraviny', label: 'food' },
    { text: 'Tesco chlieb mlieko', label: 'food' },
    { text: 'Shell benzín', label: 'transport' },
    { text: 'OMV nafta', label: 'transport', weight: 2 },
  ])

  it('predicts the most likely label with a normalized ranking', () => {
    const p = model.predict('nafta Shell Trnava')
    expect(p?.label).toBe('transport')
    expect(p?.confidence).toBeGreaterThan(0.5)
    expect(p?.ranking.reduce((s, r) => s + r.probability, 0)).toBeCloseTo(1)
  })

  it('returns null for unknown text or an untrained model', () => {
    expect(model.predict('xyzzy qwerty')).toBeNull()
    expect(model.predict('')).toBeNull()
    expect(new NaiveBayesClassifier().predict('Lidl')).toBeNull()
  })

  it('survives a JSON round-trip', () => {
    const restored = NaiveBayesClassifier.fromJSON(JSON.parse(JSON.stringify(model)))
    expect(restored.predict('Lidl chlieb')).toEqual(model.predict('Lidl chlieb'))
  })
})

describe('buildClassifier', () => {
  it('reaches at least 75 % accuracy on the held-out seed split', () => {
    const { train, test } = splitSeed()
    expect(train.length + test.length).toBe(SEED_EXAMPLES.length)
    const trainTexts = new Set(train.map((e) => e.text))
    expect(test.some((e) => trainTexts.has(e.text))).toBe(false)

    const result = evaluate(new NaiveBayesClassifier().train(train), test)
    console.log(`accuracy ${(result.accuracy * 100).toFixed(1)} % (${result.correct}/${result.total})`, result.perLabel)
    expect(result.accuracy).toBeGreaterThanOrEqual(0.75)

    const built = buildClassifier({ categoryIdByKey, corrections: [] })
    expect(built.evaluation.accuracy).toBe(result.accuracy)
    expect(Object.keys(built.evaluation.perLabel)).toContain('cat-food')
  })

  it('classifies typical descriptions into mapped category ids', () => {
    const c = buildClassifier({ categoryIdByKey, corrections: [] })
    expect(c.trainingSize).toBe(SEED_EXAMPLES.length)
    expect(c.classify('PLATBA KARTOU BILLA KOSICE')?.categoryId).toBe('cat-food')
    expect(c.classify('tankovanie OMV')?.categoryId).toBe('cat-transport')
    expect(c.classify('lekáreň Dr.Max')?.categoryId).toBe('cat-health')
    expect(c.classify('qwerty')).toBeNull()
    const r = c.classify('Zalando topánky')
    expect(r?.categoryId).toBe('cat-clothing')
    expect(r?.needsConfirmation).toBe((r?.confidence ?? 0) < LOW_CONFIDENCE)
    expect(r?.alternatives.length).toBeGreaterThan(0)
  })

  it('skips categories without an id', () => {
    const c = buildClassifier({ categoryIdByKey: { food: 'f' }, corrections: [] })
    expect(c.classify('Shell nafta Lidl')?.categoryId).toBe('f')
  })

  it('learns from corrections, including custom categories', () => {
    const novel = 'Kvetinárstvo Margaréta'
    const before = buildClassifier({ categoryIdByKey, corrections: [] }).classify(novel)
    expect(before?.categoryId).not.toBe('flowers')

    const c = buildClassifier({
      categoryIdByKey,
      corrections: [
        { description: 'Kvetinárstvo Ruža', categoryId: 'flowers' },
        { description: 'kytica z kvetinárstva Flóra', categoryId: 'flowers' },
        { description: 'Zumba kurz', categoryId: 'cat-health' },
        { description: 'Zumba kurz', categoryId: 'cat-entertainment' },
      ],
    })
    expect(c.classify(novel)?.categoryId).toBe('flowers')
    expect(c.classify('  KVETINARSTVO ruza ')).toEqual({
      categoryId: 'flowers',
      confidence: 1,
      needsConfirmation: false,
      alternatives: [],
    })
    expect(c.classify('zumba-kurz')?.categoryId).toBe('cat-entertainment')
  })

  it('builds quickly', () => {
    const start = performance.now()
    buildClassifier({ categoryIdByKey, corrections: [{ description: 'x', categoryId: 'y' }] })
    expect(performance.now() - start).toBeLessThan(50)
  })
})
