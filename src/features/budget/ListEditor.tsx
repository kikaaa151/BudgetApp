import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button'
import { Panel } from '../../ui/layout'
import { StatusNote } from '../../ui/primitives'

export interface EditorProps {
  onDraftChange?: (dirty: boolean) => void
  openAddWhenEmpty?: boolean
}

export interface RowView {
  title: ReactNode
  meta?: ReactNode
  amount?: ReactNode
}

export interface FormSlot<T> {
  item: T | null
  close: () => void
  onDirty: (dirty: boolean) => void
}

interface ListEditorProps<T extends { id: string }> extends EditorProps {
  items: readonly T[]
  listLabel: string
  addLabel: string
  empty?: ReactNode
  header?: { name: string; amount: string }
  footer?: { label: ReactNode; amount: ReactNode }
  canAdd?: boolean
  renderRow: (item: T) => RowView
  renderForm: (slot: FormSlot<T>) => ReactNode
}

export function ListEditor<T extends { id: string }>({
  items,
  listLabel,
  addLabel,
  empty,
  header,
  footer,
  canAdd = true,
  renderRow,
  renderForm,
  onDraftChange,
  openAddWhenEmpty = false,
}: ListEditorProps<T>) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState<string | null>(() => (openAddWhenEmpty && items.length === 0 ? 'new' : null))
  const [dirty, setDirty] = useState(false)
  const close = useCallback(() => setEditing(null), [])
  const onDirty = useCallback((d: boolean) => setDirty(d), [])

  useEffect(() => {
    onDraftChange?.(editing !== null && dirty)
  }, [onDraftChange, editing, dirty])

  return (
    <div>
      {items.length === 0 && editing !== 'new' && empty ? <p className="pb-3 text-sm text-muted">{empty}</p> : null}
      {items.length > 0 ? (
        <Panel className="overflow-hidden">
          {header ? (
            <div className="flex justify-between gap-3 border-b border-line px-4 py-2 text-xs text-muted" aria-hidden>
              <span>{header.name}</span>
              <span className="pr-7">{header.amount}</span>
            </div>
          ) : null}
          <ul className="divide-y divide-line" aria-label={listLabel}>
            {items.map((item) => {
              if (editing === item.id)
                return (
                  <li key={item.id} className="p-4">
                    {renderForm({ item, close, onDirty })}
                  </li>
                )
              const row = renderRow(item)
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setEditing(item.id)}
                    className="grid min-h-14 w-full grid-cols-[minmax(0,1fr)_auto_16px] items-center gap-x-3 px-4 py-3 text-left hover:bg-accent-soft focus-visible:-outline-offset-2"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium break-words">{row.title}</span>
                      {row.meta ? <span className="block text-sm text-muted">{row.meta}</span> : null}
                    </span>
                    <span className="text-right num">{row.amount}</span>
                    <Pencil className="size-4 text-muted" aria-hidden />
                    <span className="sr-only">{t('actions.edit')}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          {footer ? (
            <div className="flex justify-between gap-3 border-t border-line-strong px-4 py-3 font-semibold">
              <span>{footer.label}</span>
              <span className="pr-7 num">{footer.amount}</span>
            </div>
          ) : null}
        </Panel>
      ) : null}
      {editing === 'new' ? (
        <Panel className={`p-4 ${items.length ? 'mt-3' : ''}`}>{renderForm({ item: null, close, onDirty })}</Panel>
      ) : canAdd ? (
        <Button icon={Plus} className="mt-3" onClick={() => setEditing('new')}>
          {addLabel}
        </Button>
      ) : null}
    </div>
  )
}

interface EntryFormProps {
  title: ReactNode
  submitLabel: string
  busy: boolean
  failed: boolean
  onSubmit: () => void
  onCancel: () => void
  onDelete?: () => void
  deleteDisabled?: boolean
  children: ReactNode
}

export function EntryForm({ title, submitLabel, busy, failed, onSubmit, onCancel, onDelete, deleteDisabled, children }: EntryFormProps) {
  const { t } = useTranslation()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSubmit()
  }
  return (
    <form noValidate onSubmit={submit} className="grid gap-4">
      <p className="font-semibold">{title}</p>
      {children}
      {failed ? <StatusNote tone="danger">{t('states.saveError')}</StatusNote> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy}>
          {submitLabel}
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          {t('actions.cancel')}
        </Button>
        {onDelete ? (
          <Button variant="danger" icon={Trash2} className="ml-auto" onClick={onDelete} disabled={busy || deleteDisabled}>
            {t('actions.delete')}
          </Button>
        ) : null}
      </div>
    </form>
  )
}
