import { useId, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Panel } from '../../ui/layout'

const ACTION_LINK = 'inline-flex min-h-11 items-center text-sm font-medium text-accent underline-offset-4 hover:underline'

export function ActionLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className={ACTION_LINK}>
      {children}
    </Link>
  )
}

interface DashSectionProps {
  title: ReactNode
  action?: ReactNode
  footer?: ReactNode
  className?: string
  children: ReactNode
}

export function DashSection({ title, action, footer, className = '', children }: DashSectionProps) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={className}>
      <div className="mb-2 flex min-h-11 items-center justify-between gap-4">
        <h2 id={id} className="text-base font-semibold lg:text-lg">
          {title}
        </h2>
        {action}
      </div>
      <Panel>{children}</Panel>
      {footer ? <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 text-sm text-muted">{footer}</div> : null}
    </section>
  )
}
