export interface Segment {
  text: string
  num: boolean
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[\s\u00a0\u202f]+/g, '[\\s\\u00a0\\u202f]*')

/** Splits an answer into plain text and the computed numbers (money, percentages) so they can be emphasised. */
export function segments(text: string, numbers: readonly string[]): Segment[] {
  const tokens = numbers.filter(Boolean).sort((a, b) => b.length - a.length)
  if (!tokens.length) return [{ text, num: false }]
  const re = new RegExp(`(${tokens.map(escape).join('|')})`, 'g')
  // split() with a capture group puts the matched numbers at odd indexes
  return text
    .split(re)
    .map((part, i) => ({ text: part, num: i % 2 === 1 }))
    .filter((s) => s.text)
}
