export function newId(): string {
  return crypto.randomUUID()
}

export function deterministicId(seed: string): string {
  const hex = [0, 1, 2, 3]
    .map((salt) => {
      let h = 0x811c9dc5 ^ salt
      for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 0x01000193)
      return (h >>> 0).toString(16).padStart(8, '0')
    })
    .join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16)}${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

export function nowStamp(): string {
  return new Date().toISOString()
}
