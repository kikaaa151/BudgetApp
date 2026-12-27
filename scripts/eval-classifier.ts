import { LOW_CONFIDENCE } from '../src/ai/classifier'
import { evaluate, splitSeed } from '../src/ai/classifier/evaluate'
import { NaiveBayesClassifier } from '../src/ai/classifier/naiveBayes'

const { train, test } = splitSeed()
const model = new NaiveBayesClassifier().train(train.map((e) => ({ text: e.text, label: e.label })))
const result = evaluate(model, test)
const predictions = test.map((e) => ({ label: e.label, prediction: model.predict(e.text) }))
const asks = predictions.filter((p) => !p.prediction || p.prediction.confidence < LOW_CONFIDENCE).length
const confidentWrong = predictions.filter((p) => p.prediction && p.prediction.label !== p.label && p.prediction.confidence >= LOW_CONFIDENCE).length
const pct = (a: number, b: number) => `${((a / b) * 100).toFixed(1).replace('.', ',')} %`

console.log(`train ${train.length}, test ${test.length}`)
console.log(`accuracy ${pct(result.correct, result.total)} (${result.correct}/${result.total})`)
console.log(`asks for confirmation ${pct(asks, test.length)} (${asks}/${test.length}), confident but wrong ${confidentWrong}`)
console.log('| kategória | správne | presnosť |\n|---|---|---|')
for (const [label, s] of Object.entries(result.perLabel)) console.log(`| ${label} | ${s.correct} / ${s.total} | ${pct(s.correct, s.total)} |`)
