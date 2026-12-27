import { describe, expect, it } from 'vitest'

type Tree = { [key: string]: string | Tree }

const localeFiles = import.meta.glob<Tree>('./locales/*/*.json', { eager: true, import: 'default' })
const sourceFiles = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.{ts,tsx}'], {
  eager: true,
  query: '?raw',
  import: 'default',
})

const SOURCE = 'sk'
const TARGETS = ['en', 'de'] as const
const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/
const VAR = /\{\{\s*([\w.]+)\s*(?:,[^}]*)?\}\}/g

const locales: Record<string, Record<string, Tree>> = {}
for (const [path, content] of Object.entries(localeFiles)) {
  const [, lng, ns] = path.match(/\.\/locales\/(\w+)\/(\w+)\.json$/) ?? []
  if (lng && ns) (locales[lng] ??= {})[ns] = content
}
const namespaces = Object.keys(locales[SOURCE] ?? {}).sort()

function flatten(tree: Tree, prefix = ''): Map<string, string> {
  const out = new Map<string, string>()
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') out.set(path, value)
    else for (const [k, v] of flatten(value, path)) out.set(k, v)
  }
  return out
}

/** A key is a plural form only when it has a plural suffix and uses {{count}} (so e.g. `housing_other` stays as is). */
function pluralBase(key: string, value: string): string | null {
  return PLURAL_SUFFIX.test(key) && /\{\{\s*count\b/.test(value) ? key.replace(PLURAL_SUFFIX, '') : null
}

type Normalized = { values: Map<string, string[]>; plurals: Map<string, Set<string>> }

function normalize(tree: Tree): Normalized {
  const values = new Map<string, string[]>()
  const plurals = new Map<string, Set<string>>()
  for (const [key, value] of flatten(tree)) {
    const base = pluralBase(key, value)
    const k = base ?? key
    values.set(k, [...(values.get(k) ?? []), value])
    if (base) (plurals.get(base) ?? plurals.set(base, new Set()).get(base)!).add(key.slice(base.length + 1))
  }
  return { values, plurals }
}

const vars = (texts: string[]) => new Set(texts.flatMap((s) => [...s.matchAll(VAR)].map((m) => m[1])))

describe('locale files', () => {
  it('has source namespaces', () => {
    expect(namespaces.length).toBeGreaterThan(0)
  })

  for (const ns of namespaces) {
    const sk = normalize(locales[SOURCE]![ns]!)

    for (const lng of [SOURCE, ...TARGETS]) {
      describe(`${lng}/${ns}.json`, () => {
        const tree = locales[lng]?.[ns]

        it('exists', () => {
          expect(tree, `missing src/i18n/locales/${lng}/${ns}.json`).toBeDefined()
        })

        it('has no empty strings', () => {
          const empty = [...flatten(tree ?? {})].filter(([, v]) => v.trim() === '').map(([k]) => k)
          expect(empty).toEqual([])
        })

        it(`uses the plural forms required by ${lng}`, () => {
          const required = [...new Intl.PluralRules(lng).resolvedOptions().pluralCategories].sort()
          for (const [base, forms] of normalize(tree ?? {}).plurals) {
            expect([...forms].sort(), `${ns}:${base}`).toEqual(required)
          }
        })

        if (lng === SOURCE) return
        const target = normalize(tree ?? {})

        it('has the same keys as sk (plural suffixes normalized)', () => {
          expect([...target.values.keys()].sort()).toEqual([...sk.values.keys()].sort())
        })

        it('uses the same interpolation variables as sk', () => {
          const problems: string[] = []
          for (const [key, texts] of sk.values) {
            const other = target.values.get(key)
            if (!other) continue
            const want = vars(texts)
            const have = vars(other)
            const missing = [...want].filter((v) => !have.has(v))
            const extra = [...have].filter((v) => !want.has(v))
            if (missing.length || extra.length) problems.push(`${key}: missing [${missing}] extra [${extra}]`)
          }
          expect(problems).toEqual([])
        })
      })
    }
  }
})

describe('translation keys used in source', () => {
  const skKeys = new Map(namespaces.map((ns) => [ns, flatten(locales[SOURCE]![ns]!)]))

  function exists(ns: string, key: string): boolean {
    const keys = skKeys.get(ns)
    if (!keys) return false
    return keys.has(key) || [...keys.keys()].some((k) => k.startsWith(`${key}_`) && PLURAL_SUFFIX.test(k) && k.replace(PLURAL_SUFFIX, '') === key)
  }

  function referencedKeys(): { file: string; ns: string; key: string }[] {
    const refs: { file: string; ns: string; key: string }[] = []
    for (const [file, code] of Object.entries(sourceFiles)) {
      // const { t } = useTranslation('ns') / const { t: tc } = useTranslation()
      const bindings: { name: string; ns: string; at: number }[] = []
      for (const m of code.matchAll(/const\s*\{([^}]*)\}\s*=\s*useTranslation\(\s*(?:['"](\w+)['"])?/g)) {
        for (const part of m[1]!.split(',')) {
          const [prop, alias] = part.split(':').map((s) => s.trim())
          if (prop === 't') bindings.push({ name: alias || 't', ns: m[2] ?? 'common', at: m.index })
        }
      }
      const names = [...new Set(bindings.map((b) => b.name))]
      for (const name of names) {
        const call = new RegExp(`(?<![\\w.])${name}\\(\\s*(['"\`])((?:(?!\\1).)+)\\1`, 'g')
        for (const m of code.matchAll(call)) {
          const raw = m[2]!
          if (raw.includes('${')) continue
          const binding = bindings.filter((b) => b.name === name && b.at < m.index).at(-1)
          if (!binding) continue
          const [, prefix, key] = raw.match(/^(?:(\w+):)?(.+)$/)!
          refs.push({ file, ns: prefix ?? binding.ns, key: key! })
        }
      }
      // Namespaced keys kept in constants, e.g. 'common:validation.required'
      const nsList = namespaces.join('|')
      for (const m of code.matchAll(new RegExp(`['"](${nsList}):([A-Za-z_][\\w]*(?:\\.[\\w]+)*)['"]`, 'g'))) {
        refs.push({ file, ns: m[1]!, key: m[2]! })
      }
    }
    return refs
  }

  it('finds translation calls', () => {
    expect(referencedKeys().length).toBeGreaterThan(50)
  })

  it('every literal key exists in sk', () => {
    const missing = referencedKeys()
      .filter((r) => !exists(r.ns, r.key))
      .map((r) => `${r.file}: ${r.ns}:${r.key}`)
    expect([...new Set(missing)]).toEqual([])
  })
})
