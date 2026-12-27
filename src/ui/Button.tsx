import { LoaderCircle, type LucideIcon } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'link'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent hover:bg-accent-hover',
  secondary: 'border border-line-strong bg-surface text-text hover:bg-accent-soft',
  ghost: 'text-text hover:bg-accent-soft',
  danger: 'border border-danger text-danger hover:bg-accent-soft',
  link: 'px-0 text-sm text-accent underline-offset-4 hover:underline',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  icon?: LucideIcon
  loading?: boolean
  block?: boolean
  children?: ReactNode
}

export function buttonClass(variant: Variant = 'secondary', block = false): string {
  return [
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-sm px-4 font-medium transition-colors',
    'disabled:cursor-not-allowed disabled:opacity-60',
    VARIANTS[variant],
    block ? 'w-full' : '',
  ].join(' ')
}

export function Button({ variant = 'secondary', icon: Icon, loading, block, children, disabled, className = '', type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={`${buttonClass(variant, block)} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" aria-hidden />
      ) : Icon ? (
        <Icon className="size-5" aria-hidden />
      ) : null}
      {children}
    </button>
  )
}
