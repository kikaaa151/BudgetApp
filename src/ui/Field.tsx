import { CircleAlert } from 'lucide-react'
import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'

const CONTROL =
  'min-h-11 w-full rounded-sm border bg-surface px-3 py-2 text-base text-text placeholder:text-muted disabled:opacity-60'

interface FieldShellProps {
  label: ReactNode
  hint?: ReactNode
  error?: string | null
  className?: string
  children: (ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode
}

export function FieldShell({ label, hint, error, className = '', children }: FieldShellProps) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined
  return (
    <div className={`grid gap-1 ${className}`}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {hint && !error ? (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="flex items-start gap-1.5 text-sm text-danger" role="alert">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  )
}

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: ReactNode
  hint?: ReactNode
  error?: string | null
  suffix?: ReactNode
  large?: boolean
}

export function TextField({ label, hint, error, suffix, large, className = '', ...input }: TextFieldProps) {
  return (
    <FieldShell label={label} hint={hint} error={error} className={className}>
      {({ id, describedBy, invalid }) => (
        <div className="relative">
          <input
            id={id}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            className={`${CONTROL} ${invalid ? 'border-danger' : 'border-line-strong'} ${suffix ? 'pr-10' : ''} ${
              large ? 'min-h-16 text-right text-xl font-semibold num' : ''
            }`}
            {...input}
          />
          {suffix ? (
            <span className={`pointer-events-none absolute right-3 text-muted ${large ? 'bottom-3.5 text-lg' : 'top-1/2 -translate-y-1/2'}`}>
              {suffix}
            </span>
          ) : null}
        </div>
      )}
    </FieldShell>
  )
}

export function MoneyField(props: Omit<TextFieldProps, 'inputMode' | 'suffix'>) {
  return <TextField inputMode="decimal" autoComplete="off" suffix="€" {...props} className={`${props.className ?? ''}`} />
}

interface SelectFieldProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> {
  label: ReactNode
  hint?: ReactNode
  error?: string | null
  options: readonly { value: string; label: string }[]
}

export function SelectField({ label, hint, error, options, className = '', ...select }: SelectFieldProps) {
  return (
    <FieldShell label={label} hint={hint} error={error} className={className}>
      {({ id, describedBy, invalid }) => (
        <select
          id={id}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          className={`${CONTROL} ${invalid ? 'border-danger' : 'border-line-strong'}`}
          {...select}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  )
}

interface ChoiceGroupProps<T extends string> {
  legend: ReactNode
  name: string
  value: T | null
  options: readonly { value: T; label: ReactNode }[]
  onChange: (value: T) => void
  error?: string | null
  columns?: 1 | 2 | 3
}

export function ChoiceGroup<T extends string>({ legend, name, value, options, onChange, error, columns = 2 }: ChoiceGroupProps<T>) {
  const errorId = useId()
  const cols = columns === 1 ? 'grid-cols-1' : columns === 3 ? 'grid-cols-3' : 'grid-cols-2'
  return (
    <fieldset aria-describedby={error ? errorId : undefined}>
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      <div className={`grid ${cols} gap-px overflow-hidden rounded-sm border bg-line ${error ? 'border-danger' : 'border-line-strong'}`}>
        {options.map((o) => (
          <label
            key={o.value}
            className={`flex min-h-11 cursor-pointer items-center gap-2 px-3 text-sm has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-accent ${
              value === o.value ? 'bg-accent-soft font-medium' : 'bg-surface'
            }`}
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="size-4 accent-[var(--c-accent)] focus-visible:outline-none"
            />
            {o.label}
          </label>
        ))}
        {Array.from({ length: (columns - (options.length % columns)) % columns }, (_, i) => (
          <span key={`filler-${i}`} className="bg-surface" aria-hidden />
        ))}
      </div>
      {error ? (
        <p id={errorId} className="mt-1 flex items-start gap-1.5 text-sm text-danger" role="alert">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      ) : null}
    </fieldset>
  )
}
