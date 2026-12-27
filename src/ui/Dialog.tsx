import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

interface DialogProps {
  open: boolean
  title: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}

export function Dialog({ open, title, onClose, children, footer }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const { t } = useTranslation()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-lg bg-surface p-0 text-text lg:m-auto lg:max-w-[480px] lg:rounded-lg"
    >
      {open ? (
        <div className="px-4 pt-4 pb-[calc(24px+var(--safe-b))] lg:p-6">
          <header className="flex items-center justify-between pb-4">
            <h2 id={titleId} className="text-lg font-semibold">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex size-11 items-center justify-center rounded-sm hover:bg-accent-soft"
              aria-label={t('actions.close')}
            >
              <X className="size-5" aria-hidden />
            </button>
          </header>
          {children}
          {footer ? <div className="mt-2 grid grid-cols-[auto_1fr] gap-2">{footer}</div> : null}
        </div>
      ) : null}
    </dialog>
  )
}
