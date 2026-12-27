import { tokenize } from './tokenize'

export interface TrainingExample {
  text: string
  label: string
  weight?: number
}

export interface Prediction {
  label: string
  confidence: number
  ranking: { label: string; probability: number }[]
}

interface ClassStats {
  docWeight: number
  tokenTotal: number
  counts: Map<string, number>
}

export interface NaiveBayesJSON {
  alpha: number
  classes: { label: string; docWeight: number; tokenTotal: number; counts: Record<string, number> }[]
}

export class NaiveBayesClassifier {
  private classes = new Map<string, ClassStats>()
  private vocabulary = new Set<string>()
  private totalDocWeight = 0
  private readonly alpha: number

  constructor(alpha = 0.3) {
    this.alpha = alpha
  }

  train(examples: readonly TrainingExample[]): this {
    for (const { text, label, weight = 1 } of examples) {
      if (weight <= 0) continue
      let stats = this.classes.get(label)
      if (!stats) {
        stats = { docWeight: 0, tokenTotal: 0, counts: new Map() }
        this.classes.set(label, stats)
      }
      stats.docWeight += weight
      this.totalDocWeight += weight
      for (const token of tokenize(text)) {
        stats.counts.set(token, (stats.counts.get(token) ?? 0) + weight)
        stats.tokenTotal += weight
        this.vocabulary.add(token)
      }
    }
    return this
  }

  predict(text: string): Prediction | null {
    if (this.classes.size === 0) return null
    const tokens = tokenize(text).filter((t) => this.vocabulary.has(t))
    if (tokens.length === 0) return null

    const vocabSize = this.vocabulary.size
    const scores = [...this.classes].map(([label, stats]) => {
      let score = Math.log(stats.docWeight / this.totalDocWeight)
      const denominator = Math.log(stats.tokenTotal + this.alpha * vocabSize)
      for (const token of tokens) {
        score += Math.log((stats.counts.get(token) ?? 0) + this.alpha) - denominator
      }
      return { label, score }
    })

    const max = Math.max(...scores.map((s) => s.score))
    const exps = scores.map((s) => Math.exp(s.score - max))
    const sum = exps.reduce((a, b) => a + b, 0)
    const ranking = scores
      .map((s, i) => ({ label: s.label, probability: (exps[i] ?? 0) / sum }))
      .sort((a, b) => b.probability - a.probability || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0))

    const top = ranking[0]
    return top ? { label: top.label, confidence: top.probability, ranking } : null
  }

  toJSON(): NaiveBayesJSON {
    return {
      alpha: this.alpha,
      classes: [...this.classes].map(([label, s]) => ({
        label,
        docWeight: s.docWeight,
        tokenTotal: s.tokenTotal,
        counts: Object.fromEntries(s.counts),
      })),
    }
  }

  static fromJSON(json: NaiveBayesJSON): NaiveBayesClassifier {
    const model = new NaiveBayesClassifier(json.alpha)
    for (const c of json.classes) {
      const counts = new Map(Object.entries(c.counts))
      model.classes.set(c.label, { docWeight: c.docWeight, tokenTotal: c.tokenTotal, counts })
      model.totalDocWeight += c.docWeight
      for (const token of counts.keys()) model.vocabulary.add(token)
    }
    return model
  }
}
