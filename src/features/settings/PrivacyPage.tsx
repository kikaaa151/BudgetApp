import { ArrowLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useData } from '../../data/store'

const SECTIONS = ['what', 'where', 'tracking', 'llm', 'control', 'advice', 'contact'] as const

export default function PrivacyPage() {
  const { t } = useTranslation('settings')
  const { space } = useData()

  return (
    <main className="mx-auto min-h-dvh max-w-[640px] px-4 pt-4 pb-[calc(24px+var(--safe-b))] lg:pt-12">
      <Link
        to={space ? '/settings' : '/start'}
        className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-sm px-2 text-sm font-medium text-accent hover:bg-accent-soft"
      >
        <ArrowLeft className="size-5" aria-hidden />
        {t('privacy.back')}
      </Link>
      <h1 className="mt-4 text-lg font-semibold">{t('privacy.title')}</h1>
      <p className="mt-1 pb-6 text-sm text-muted">{t('privacy.updated')}</p>
      {SECTIONS.map((key) => (
        <section key={key} className="border-t border-line py-6">
          <h2 className="font-semibold">{t(`privacy.${key}Title`)}</h2>
          {key === 'where' ? (
            <>
              <p className="mt-2">{t('privacy.whereNow')}</p>
              <p className="mt-2">{t('privacy.whereAccount')}</p>
            </>
          ) : (
            <p className="mt-2">{t(`privacy.${key}`)}</p>
          )}
        </section>
      ))}
    </main>
  )
}
