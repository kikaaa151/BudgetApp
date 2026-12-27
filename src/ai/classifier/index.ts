import type { DefaultCategoryKey } from '../../core/types'
import { evaluate, splitSeed, type EvalResult } from './evaluate'
import { NaiveBayesClassifier, type TrainingExample } from './naiveBayes'
import { SEED_EXAMPLES, type SeedExample } from './seed'
import { normalizeText } from './tokenize'

export const LOW_CONFIDENCE = 0.6
const CORRECTION_WEIGHT = 3
const MAX_ALTERNATIVES = 3

export interface Classification {
  categoryId: string
  confidence: number
  needsConfirmation: boolean
  alternatives: { categoryId: string; probability: number }[]
}

export interface CategoryClassifier {
  classify(text: string): Classification | null
  evaluation: EvalResult
  trainingSize: number
}

export interface BuildClassifierOptions {
  categoryIdByKey: Partial<Record<DefaultCategoryKey, string>>
  corrections: readonly { description: string; categoryId: string }[]
}

export function buildClassifier({ categoryIdByKey, corrections }: BuildClassifierOptions): CategoryClassifier {
  const toExamples = (seed: readonly SeedExample[]): TrainingExample[] =>
    seed.flatMap(({ text, label }) => {
      const id = categoryIdByKey[label]
      return id ? [{ text, label: id }] : []
    })
  const correctionExamples: TrainingExample[] = corrections.map((c) => ({
    text: c.description,
    label: c.categoryId,
    weight: CORRECTION_WEIGHT,
  }))

  const { train, test } = splitSeed(SEED_EXAMPLES)
  const evalModel = new NaiveBayesClassifier().train([...toExamples(train), ...correctionExamples])
  const evaluation = evaluate(evalModel, toExamples(test))

  const all = [...toExamples(SEED_EXAMPLES), ...correctionExamples]
  const model = new NaiveBayesClassifier().train(all)

  const exact = new Map<string, string>()
  for (const c of corrections) {
    const key = normalizeText(c.description)
    if (key) exact.set(key, c.categoryId)
  }

  return {
    evaluation,
    trainingSize: all.length,
    classify(text) {
      const exactId = exact.get(normalizeText(text))
      if (exactId) return { categoryId: exactId, confidence: 1, needsConfirmation: false, alternatives: [] }
      const prediction = model.predict(text)
      if (!prediction) return null
      return {
        categoryId: prediction.label,
        confidence: prediction.confidence,
        needsConfirmation: prediction.confidence < LOW_CONFIDENCE,
        alternatives: prediction.ranking
          .slice(1, 1 + MAX_ALTERNATIVES)
          .map(({ label, probability }) => ({ categoryId: label, probability })),
      }
    },
  }
}

export { NaiveBayesClassifier } from './naiveBayes'
export type { Prediction, TrainingExample } from './naiveBayes'
export type { EvalResult } from './evaluate'
export { tokenize } from './tokenize'
