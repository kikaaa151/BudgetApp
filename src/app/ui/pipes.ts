import { inject, Pipe, type PipeTransform } from '@angular/core'
import type { Cents } from '../../core/money'
import type { IsoDate } from '../../core/period'
import { I18n, type TParams } from '../services/i18n.service'

function sameParams(a: TParams | undefined, b: TParams | undefined): boolean {
  if (a === b) return true
  if (!a || !b) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k])
}

/**
 * `{{ 'dashboard:todayTitle' | t }}`, `{{ 'actions.showMore' | t: { count: 3 } }}`.
 * Impure so it follows language changes; the result is memoized per instance.
 */
@Pipe({ name: 't', pure: false })
export class TPipe implements PipeTransform {
  private readonly i18n = inject(I18n)
  private last: { lang: string; key: string; params?: TParams; value: string } | null = null

  transform(key: string, params?: TParams): string {
    const lang = this.i18n.lang()
    const last = this.last
    if (last && last.lang === lang && last.key === key && sameParams(last.params, params)) return last.value
    const value = this.i18n.t(key, params)
    this.last = { lang, key, params: params ? { ...params } : undefined, value }
    return value
  }
}

/** `{{ cents | money }}` → "12,40 €"; `{{ cents | money: 'signed' }}` → "−12,40 €" for negatives. */
@Pipe({ name: 'money', pure: false })
export class MoneyPipe implements PipeTransform {
  private readonly i18n = inject(I18n)

  transform(cents: Cents | null | undefined, mode: 'plain' | 'signed' = 'plain'): string {
    if (cents === null || cents === undefined) return ''
    const f = this.i18n.format()
    return mode === 'signed' ? f.signedMoney(cents) : f.money(cents)
  }
}

/** `{{ iso | day }}` → "2. 1."; styles: 'dayMonth' (default), 'date' (with year), 'monthShort'. */
@Pipe({ name: 'day', pure: false })
export class DayPipe implements PipeTransform {
  private readonly i18n = inject(I18n)

  transform(date: IsoDate | null | undefined, style: 'dayMonth' | 'date' | 'monthShort' = 'dayMonth'): string {
    if (!date) return ''
    return this.i18n.format()[style](date)
  }
}

/** `{{ 85 | pct }}` → "85 %" (value in percent, not a fraction). */
@Pipe({ name: 'pct', pure: false })
export class PctPipe implements PipeTransform {
  private readonly i18n = inject(I18n)

  transform(value: number | null | undefined): string {
    if (value === null || value === undefined) return ''
    return this.i18n.format().pct(value)
  }
}

export const I18N_PIPES = [TPipe, MoneyPipe, DayPipe, PctPipe] as const
