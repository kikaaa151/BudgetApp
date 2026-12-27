const STOPWORDS = new Set([
  'a', 'v', 'vo', 'na', 'do', 'za', 'z', 'zo', 's', 'so', 'pre', 'od', 'po', 'k', 'ku', 'o', 'u', 'pri',
  'the', 'and', 'of', 'for',
  'sk', 'sr', 'sro', 'as', 'spol', 'eur', 'pos', 'platba', 'kartou', 'nakup', 'transakcia', 'karta',
  'slovakia', 'slovensko', 'slovenska', 'republika', 'bratislava', 'kosice', 'zilina', 'nitra', 'trnava', 'presov',
])

const PREFIX_LENGTH = 5

const stripDiacritics = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '')

export function normalizeText(text: string): string {
  return stripDiacritics(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

export function tokenize(text: string): string[] {
  const tokens: string[] = []
  for (const word of stripDiacritics(text).toLowerCase().replace(/\b(\p{L})&(\p{L})\b/gu, '$1$2').split(/[^\p{L}]+/u)) {
    if (word.length < 2 || STOPWORDS.has(word)) continue
    tokens.push(word)
    if (word.length > PREFIX_LENGTH) tokens.push(`p:${word.slice(0, PREFIX_LENGTH)}`)
  }
  return tokens
}
