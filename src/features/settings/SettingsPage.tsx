import {
  Banknote,
  CalendarClock,
  DatabaseBackup,
  FileUp,
  Palette,
  PiggyBank,
  Repeat,
  ShieldCheck,
  Tags,
  Target,
  UserRound,
  Wallet,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useData } from '../../data/store'
import { useFormat } from '../../lib/format'
import { useTheme } from '../../lib/useTheme'
import { ListGroup, ListRow } from '../../ui/layout'
import { PageTitle } from '../../ui/primitives'
import { useSettingsOverview } from './overview'

const APP_VERSION = (import.meta.env.VITE_APP_VERSION as string | undefined) ?? '0.1.0'

/** "main · extra" on one line from 640 px, two lines below so a long value never squeezes the row title. */
function TwoPart({ main, extra, warn = false }: { main: ReactNode; extra?: ReactNode; warn?: boolean }) {
  if (!extra) return <>{main}</>
  return (
    <>
      {main}
      <span className="hidden sm:inline"> · </span>
      <br className="sm:hidden" />
      <span className={warn ? 'text-warn' : undefined}>{extra}</span>
    </>
  )
}

export default function SettingsPage() {
  const { t, i18n } = useTranslation('settings')
  const theme = useTheme()
  const { space, user } = useData()
  const f = useFormat()
  const o = useSettingsOverview()

  const account =
    space === 'cloud' ? (
      <span className="inline-block max-w-40 truncate align-bottom sm:max-w-xs">{user?.email ?? '—'}</span>
    ) : space === 'demo' ? (
      t('rows.demo')
    ) : (
      t('rows.local')
    )

  return (
    <div className="max-w-[720px]">
      <PageTitle>{t('title')}</PageTitle>

      <ListGroup title={t('groups.money')}>
        <ListRow
          icon={Wallet}
          title={t('rows.accounts')}
          to="/settings/accounts"
          value={
            o.balanceCents === null ? (
              t('rows.notSet')
            ) : (
              <>
                {f.signedMoney(o.balanceCents)}
                {o.savingsBalanceCents > 0 ? (
                  <>
                    <span className="hidden sm:inline"> </span>
                    <br className="sm:hidden" />
                    {t('rows.plusSavings', { amount: f.money(o.savingsBalanceCents) })}
                  </>
                ) : null}
              </>
            )
          }
        />
        <ListRow
          icon={Banknote}
          title={t('rows.income')}
          to="/settings/income"
          value={o.hasIncome ? t('rows.perMonth', { amount: f.money(o.incomeCents) }) : t('rows.notSet')}
        />
        <ListRow
          icon={CalendarClock}
          title={t('rows.fixed')}
          to="/settings/fixed"
          value={
            o.fixedCount ? (
              <TwoPart
                main={t('rows.perMonth', { amount: f.money(o.fixedCents) })}
                extra={o.unpaidCount ? t('rows.unpaid', { count: o.unpaidCount }) : undefined}
                warn
              />
            ) : (
              t('rows.none')
            )
          }
        />
        <ListRow
          icon={PiggyBank}
          title={t('rows.savings')}
          to="/settings/savings"
          value={
            o.savingsCents === null
              ? f.pct(o.savingsPct)
              : t('rows.savingsValue', { pct: f.pct(o.savingsPct), amount: f.money(o.savingsCents) })
          }
        />
        <ListRow icon={Target} title={t('rows.goals')} to="/settings/goals" value={o.goalCount ? String(o.goalCount) : t('rows.none')} />
        <ListRow icon={Tags} title={t('rows.categories')} to="/settings/categories" value={String(o.categoryCount)} />
      </ListGroup>

      <ListGroup title={t('groups.expenses')}>
        <ListRow
          icon={Repeat}
          title={t('rows.recurring')}
          to="/expenses/recurring"
          value={o.recurringCount ? String(o.recurringCount) : t('rows.none')}
        />
        <ListRow icon={FileUp} title={t('rows.import')} to="/expenses/import" hint={t('rows.importHint')} />
      </ListGroup>

      <ListGroup title={t('groups.app')}>
        <ListRow
          icon={Palette}
          title={t('rows.appearance')}
          to="/settings/appearance"
          value={<TwoPart main={t(`appearance.${theme}`)} extra={t(`common:languages.${i18n.language}`)} />}
        />
        <ListRow icon={UserRound} title={t('rows.account')} to="/settings/account" value={account} />
        <ListRow icon={DatabaseBackup} title={t('rows.data')} to="/settings/data" hint={t('rows.dataHint')} />
        <ListRow icon={ShieldCheck} title={t('rows.privacy')} to="/privacy" />
      </ListGroup>

      <footer className="grid gap-1 px-1 text-sm text-muted">
        <p>{t('footer.notAdvice')}</p>
        <p>{t('footer.version', { version: APP_VERSION })}</p>
      </footer>
    </div>
  )
}
