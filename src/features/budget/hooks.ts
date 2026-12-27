import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useData } from '../../data/store'
import { newId } from '../../lib/id'
import { buildDefaultCategories, MAX_NAME_LENGTH, type ValidationError } from './forms'

const COMMON_ERRORS: Partial<Record<ValidationError, string>> = {
  required: 'common:validation.required',
  tooLong: 'common:validation.tooLong',
  amount: 'common:validation.amount',
  amountPositive: 'common:validation.amountPositive',
  amountTooLarge: 'common:validation.amountTooLarge',
  date: 'common:validation.date',
}

export function useErrorText(): (error: ValidationError | undefined | null) => string | null {
  const { t } = useTranslation('budget')
  return useCallback(
    (error) => (error ? t(COMMON_ERRORS[error] ?? `validation.${error}`, { max: MAX_NAME_LENGTH }) : null),
    [t],
  )
}

export function useEnsureDefaultCategories(): void {
  const { data, status, space, save } = useData()
  const { i18n } = useTranslation()
  const started = useRef(false)
  const empty = data.categories.length === 0
  useEffect(() => {
    if (started.current || !space || status !== 'ready' || !empty) return
    started.current = true
    const sk = i18n.getFixedT('sk', 'common')
    save('categories', buildDefaultCategories((key) => sk(`categories.${key}`), newId)).catch(() => {
      started.current = false
    })
  }, [empty, status, space, save, i18n])
}

export function useReportDirty(onDirty: ((dirty: boolean) => void) | undefined, dirty: boolean): void {
  useEffect(() => {
    onDirty?.(dirty)
  }, [onDirty, dirty])
  useEffect(() => () => onDirty?.(false), [onDirty])
}

type FieldEvent = ChangeEvent<HTMLInputElement | HTMLSelectElement>

export function useFormState<F extends Record<string, string>>(initial: F) {
  const [start] = useState(initial)
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState<Partial<Record<keyof F, ValidationError>>>({})
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const setField = <K extends keyof F>(key: K, value: F[K]) => {
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }
  const bind = <K extends keyof F>(key: K) => ({
    name: String(key),
    value: values[key],
    onChange: (e: FieldEvent) => setField(key, e.target.value as F[K]),
  })
  const dirty = (Object.keys(start) as (keyof F)[]).some((k) => values[k] !== start[k])

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setFailed(false)
    try {
      await action()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return { values, setField, bind, errors, setErrors, busy, failed, dirty, run }
}
