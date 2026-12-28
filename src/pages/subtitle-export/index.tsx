import { SubtitleExportForm } from '@/features/subtitle-export'
import { usePageTitle } from '@/shared/hooks/usePageTitle'
import { PageTemplate } from '@/shared/layout'
import { useTranslation } from 'react-i18next'

export function SubtitleExportContent() {
  const { t } = useTranslation()

  usePageTitle('subtitleExport.title')

  return (
    <PageTemplate
      title={t('subtitleExport.title')}
      description={t('subtitleExport.description')}
      bodyScroll
    >
      <div className="pt-2 pb-4 sm:pt-3 sm:pb-6">
        <SubtitleExportForm />
      </div>
    </PageTemplate>
  )
}

export default SubtitleExportContent
