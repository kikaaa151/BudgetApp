import { ArrowLeftRight, CircleAlert, CircleCheck, Info, LoaderCircle, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'

export type Tone = 'ok' | 'warning' | 'danger' | 'info' | 'move'

const TONE_CLASS: Record<Tone, string> = {
  ok: 'text-ok',
  warning: 'text-warn',
  danger: 'text-danger',
  info: 'text-muted',
  move: 'text-muted',
}
const TONE_ICON = { ok: CircleCheck, warning: TriangleAlert, danger: CircleAlert, info: Info, move: ArrowLeftRight }

export function StatusNote({ tone, children, className = '' }: { tone: Tone; children: ReactNode; className?: string }) {
  const Icon = TONE_ICON[tone]
  return (
    <p className={`flex items-start gap-1.5 text-sm ${TONE_CLASS[tone]} ${className}`}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  )
}

export function ProgressBar({ value, tone, label }: { value: number; tone?: 'warning' | 'danger'; label: string }) {
  const clamped = Math.max(0, Math.min(100, value))
  const color = tone === 'danger' ? 'bg-danger' : tone === 'warning' ? 'bg-warn' : 'bg-bar'
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      className="mt-1.5 h-1 overflow-hidden rounded-[2px] bg-track"
    >
      <div className={`h-full ${color}`} style={{ width: `${clamped}%` }} />
    </div>
  )
}

export function Section({ title, action, children, className = '' }: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`border-t border-line py-6 ${className}`}>
      <div className="mb-2 flex min-h-11 items-center justify-between gap-4">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function PageTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 pt-2 pb-6">
      <h1 className="text-lg font-semibold">{children}</h1>
      {action}
    </div>
  )
}

export function LoadingState({ label }: { label?: string }) {
  const { t } = useTranslation()
  return (
    <div role="status" className="flex items-center gap-2 py-12 text-muted">
      <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" aria-hidden />
      <span>{label ?? t('states.loading')}</span>
    </div>
  )
}

export function EmptyState({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="py-10">
      <p className="font-medium">{title}</p>
      {children ? <div className="mt-1 text-sm text-muted">{children}</div> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

export function ErrorState({ title, children, onRetry }: { title?: ReactNode; children?: ReactNode; onRetry?: () => void }) {
  const { t } = useTranslation()
  return (
    <div role="alert" className="py-10">
      <StatusNote tone="danger">
        <span className="font-medium">{title ?? t('states.errorTitle')}</span>
      </StatusNote>
      <div className="mt-1 text-sm text-muted">{children ?? t('states.errorBody')}</div>
      {onRetry ? (
        <Button className="mt-4" onClick={onRetry}>
          {t('actions.retry')}
        </Button>
      ) : null}
    </div>
  )
}

export function Rows({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-line">{children}</ul>
}
