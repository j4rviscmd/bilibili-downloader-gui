import { DelogoForm } from '@/features/delogo'
import { usePageTitle } from '@/shared/hooks/usePageTitle'
import { PageTemplate } from '@/shared/layout'
import { useTranslation } from 'react-i18next'

export function DelogoContent() {
  const { t } = useTranslation()

  usePageTitle('delogo.title')

  return (
    <PageTemplate
      title={t('delogo.title')}
      description={t('delogo.description')}
      bodyScroll
    >
      <div className="pt-2 pb-4 sm:pt-3 sm:pb-6">
        <DelogoForm />
      </div>
    </PageTemplate>
  )
}

export default DelogoContent
