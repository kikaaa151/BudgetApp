import { ChevronDown, ChevronRight, type LucideIcon } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { Link } from 'react-router'

export function Panel({ children, className = '', as: Tag = 'div' }: { children: ReactNode; className?: string; as?: 'div' | 'section' | 'ul' }) {
  return <Tag className={`rounded-lg border border-line bg-surface ${className}`}>{children}</Tag>
}

interface ListRowProps {
  title: ReactNode
  hint?: ReactNode
  value?: ReactNode
  icon?: LucideIcon
  to?: string
  onClick?: () => void
}

export function ListRow({ title, hint, value, icon: Icon, to, onClick }: ListRowProps) {
  const body = (
    <>
      {Icon ? <Icon className="size-5 shrink-0 text-muted" aria-hidden /> : null}
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        {hint ? <span className="block truncate text-sm text-muted">{hint}</span> : null}
      </span>
      {value !== undefined ? <span className="shrink-0 text-right text-sm text-muted num">{value}</span> : null}
      {to || onClick ? <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden /> : null}
    </>
  )
  const cls = 'flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left'
  if (to)
    return (
      <li>
        <Link to={to} className={`${cls} hover:bg-accent-soft focus-visible:-outline-offset-2`}>
          {body}
        </Link>
      </li>
    )
  if (onClick)
    return (
      <li>
        <button type="button" onClick={onClick} className={`${cls} hover:bg-accent-soft focus-visible:-outline-offset-2`}>
          {body}
        </button>
      </li>
    )
  return <li className={cls}>{body}</li>
}

export function ListGroup({ title, children, footer }: { title?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={title ? id : undefined} className="mb-6">
      {title ? (
        <h2 id={id} className="mb-2 px-1 text-xs font-semibold tracking-wide text-muted uppercase">
          {title}
        </h2>
      ) : null}
      <Panel as="ul" className="divide-y divide-line overflow-hidden">
        {children}
      </Panel>
      {footer ? <div className="mt-2 px-1 text-sm text-muted">{footer}</div> : null}
    </section>
  )
}

export function Disclosure({ summary, children, defaultOpen = false }: { summary: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  return (
    <details open={defaultOpen} className="group">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-medium text-accent [&::-webkit-details-marker]:hidden">
        <ChevronDown className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
        {summary}
      </summary>
      <div className="pt-2">{children}</div>
    </details>
  )
}

interface RangeFieldProps {
  label: ReactNode
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
  valueText: string
  minLabel?: ReactNode
  maxLabel?: ReactNode
  display?: ReactNode
}

export function RangeField({ label, value, min, max, step = 1, onChange, valueText, minLabel, maxLabel, display }: RangeFieldProps) {
  const id = useId()
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <span className="text-lg font-semibold num">{display ?? valueText}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={valueText}
        onChange={(e) => onChange(Number(e.target.value))}
        className="range-input h-11 w-full cursor-pointer appearance-none bg-transparent"
        style={{ ['--range-fill' as string]: `${pct}%` }}
      />
      {minLabel || maxLabel ? (
        <div className="flex justify-between text-xs text-muted">
          <span>{minLabel}</span>
          <span>{maxLabel}</span>
        </div>
      ) : null}
    </div>
  )
}
