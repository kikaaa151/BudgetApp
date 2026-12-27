import type { NaiveBayesClassifier, TrainingExample } from './naiveBayes'
import { SEED_EXAMPLES, type SeedExample } from './seed'

export interface EvalResult {
  accuracy: number
  correct: number
  total: number
  perLabel: Record<string, { correct: number; total: number }>
}

export function splitSeed(examples: readonly SeedExample[] = SEED_EXAMPLES): {
  train: SeedExample[]
  test: SeedExample[]
} {
  const seen = new Map<string, number>()
  const train: SeedExample[] = []
  const test: SeedExample[] = []
  for (const example of examples) {
    const index = seen.get(example.label) ?? 0
    seen.set(example.label, index + 1)
    ;(index % 4 === 3 ? test : train).push(example)
  }
  return { train, test }
}

export function evaluate(classifier: NaiveBayesClassifier, test: readonly TrainingExample[]): EvalResult {
  const perLabel: EvalResult['perLabel'] = {}
  let correct = 0
  for (const { text, label } of test) {
    const stats = (perLabel[label] ??= { correct: 0, total: 0 })
    stats.total++
    if (classifier.predict(text)?.label === label) {
      stats.correct++
      correct++
    }
  }
  return { accuracy: test.length ? correct / test.length : 0, correct, total: test.length, perLabel }
}
