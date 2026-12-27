export type Cents = number

export function percentOf(cents: Cents, pct: number): Cents {
  if (cents <= 0 || pct <= 0) return 0
  return Math.floor((cents * pct + 50) / 100)
}

export function sum(values: readonly Cents[]): Cents {
  let total = 0
  for (const v of values) total += v
  return total
}

export function allocateByWeights(total: Cents, weights: readonly number[]): Cents[] {
  const result = weights.map(() => 0)
  const weightSum = weights.reduce((a, w) => a + Math.max(0, w), 0)
  if (total <= 0 || weightSum <= 0) return result
  const remainders: { index: number; rem: number }[] = []
  let allocated = 0
  weights.forEach((w, index) => {
    const scaled = total * Math.max(0, w)
    const base = Math.floor(scaled / weightSum)
    result[index] = base
    allocated += base
    remainders.push({ index, rem: scaled - base * weightSum })
  })
  remainders.sort((a, b) => b.rem - a.rem || a.index - b.index)
  for (let i = 0; allocated < total; i++, allocated++) {
    result[remainders[i]!.index]! += 1
  }
  return result
}

export function parseAmount(input: string): Cents | null {
  let s = input.replace(/[\s\u00a0\u202f€]|eur/gi, '')
  const negative = s.startsWith('-')
  if (negative || s.startsWith('+')) s = s.slice(1)
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null

  let intPart: string
  let frac = ''
  const lastSep = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','))
  const tail = lastSep >= 0 ? s.slice(lastSep + 1) : ''
  if (lastSep >= 0 && tail.length <= 2 && tail.length > 0) {
    intPart = s.slice(0, lastSep)
    frac = tail
    if (/[.,]/.test(intPart) && !isThousands(intPart, s[lastSep]!)) return null
  } else {
    intPart = s
  }
  if (/[.,]/.test(intPart)) {
    if (!isThousands(intPart)) return null
    intPart = intPart.replace(/[.,]/g, '')
  }
  if (intPart === '') intPart = '0'
  const cents = Number(intPart) * 100 + Number(frac.padEnd(2, '0'))
  if (!Number.isSafeInteger(cents)) return null
  return negative ? -cents : cents
}

function isThousands(intPart: string, decimalSep?: string): boolean {
  const seps = intPart.match(/[.,]/g) ?? []
  if (new Set(seps).size !== 1 || seps[0] === decimalSep) return false
  return /^\d{1,3}([.,]\d{3})+$/.test(intPart)
}

export function formatMoney(cents: Cents, locale = 'sk-SK', currency = 'EUR'): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(cents / 100)
}
