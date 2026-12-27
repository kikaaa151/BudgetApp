import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { LOCALES } from '../i18n'
import type { Cents } from '../core/money'
import type { IsoDate } from '../core/period'
import type { Language } from '../data/types'

export interface Formatters {
  locale: string
  money: (cents: Cents) => string
  signedMoney: (cents: Cents) => string
  pct: (value: number) => string
  dayMonth: (date: IsoDate) => string
  date: (date: IsoDate) => string
  monthShort: (date: IsoDate) => string
  amountInput: (cents: Cents) => string
}

export function formatters(language: string): Formatters {
  const locale = LOCALES[language as Language] ?? LOCALES.sk
  const currency = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' })
  const plain = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false })
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 })
  const utc = (d: IsoDate) => new Date(`${d}T00:00:00Z`)
  const safe = (format: Intl.DateTimeFormat) => (d: IsoDate) => {
    const date = utc(d)
    return Number.isNaN(date.getTime()) ? '–' : format.format(date)
  }
  const dm = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric', timeZone: 'UTC' })
  const dmy = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' })
  const mon = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
  return {
    locale,
    money: (c) => currency.format(c / 100),
    signedMoney: (c) => (c < 0 ? '−' : '') + currency.format(Math.abs(c) / 100),
    pct: (v) => percent.format(v / 100),
    dayMonth: safe(dm),
    date: safe(dmy),
    monthShort: (d) => safe(mon)(d).replace('.', ''),
    amountInput: (c) => plain.format(c / 100),
  }
}

export function useFormat(): Formatters {
  const { i18n } = useTranslation()
  return useMemo(() => formatters(i18n.language), [i18n.language])
}
