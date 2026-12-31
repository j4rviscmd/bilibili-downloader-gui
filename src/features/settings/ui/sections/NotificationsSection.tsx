import {
  TOAST_POSITIONS,
  parseToastPosition,
} from '@/features/settings/lib/toastPosition'
import { SettingRow } from '@/features/settings/ui/SettingRow'
import { useSettings } from '@/features/settings/useSettings'
import { Button } from '@/shared/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select'
import { Switch } from '@/shared/ui/switch'
import { toast } from '@/shared/ui/toast'
import { useTranslation } from 'react-i18next'
import type { ToastPosition } from 'react-toastify'

const POSITION_LABEL_KEYS = {
  'top-left': 'settings.toast_position_top_left',
  'top-center': 'settings.toast_position_top_center',
  'top-right': 'settings.toast_position_top_right',
  'bottom-left': 'settings.toast_position_bottom_left',
  'bottom-center': 'settings.toast_position_bottom_center',
  'bottom-right': 'settings.toast_position_bottom_right',
} satisfies Record<ToastPosition, string>

/**
 * Notifications category: download-completion feedback shown by the OS
 * taskbar/dock, plus where in-app toasts appear.
 */
export function NotificationsSection() {
  const { t } = useTranslation()
  const { settings, saveByForm } = useSettings()

  return (
    <div className="space-y-6">
      <SettingRow label={t('settings.toast_position_label')}>
        <Select
          value={parseToastPosition(settings.toastPosition)}
          onValueChange={(value) => {
            void saveByForm({ toastPosition: value as ToastPosition })
          }}
        >
          <SelectTrigger
            aria-label={t('settings.toast_position_label')}
            data-testid="toast-position-select"
            className="w-48"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TOAST_POSITIONS.map((position) => (
              <SelectItem
                key={position}
                value={position}
                data-testid={`toast-position-option-${position}`}
              >
                {t(POSITION_LABEL_KEYS[position])}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingRow>
      <SettingRow
        label={t('settings.toast_test_label')}
        description={t('settings.toast_test_description')}
      >
        <Button
          type="button"
          variant="outline"
          data-testid="toast-test-button"
          onClick={() => {
            toast.info(t('settings.toast_test_message'))
          }}
        >
          {t('settings.toast_test_button')}
        </Button>
      </SettingRow>
      <SettingRow
        label={t('settings.taskbar_progress_label')}
        description={t('settings.taskbar_progress_description')}
      >
        <Switch
          checked={settings.showTaskbarProgress ?? true}
          onCheckedChange={(checked) => {
            saveByForm({ showTaskbarProgress: checked })
          }}
        />
      </SettingRow>
      <SettingRow
        label={t('settings.flash_taskbar_on_complete_label')}
        description={t('settings.flash_taskbar_on_complete_description')}
      >
        <Switch
          checked={settings.flashTaskbarOnComplete ?? true}
          onCheckedChange={(checked) => {
            saveByForm({ flashTaskbarOnComplete: checked })
          }}
        />
      </SettingRow>
      <SettingRow
        label={t('settings.os_notify_complete_label')}
        description={t('settings.os_notify_complete_description')}
        htmlFor="os-notify-complete-switch"
      >
        <Switch
          id="os-notify-complete-switch"
          data-testid="os-notify-complete-switch"
          checked={settings.notifyOnDownloadComplete ?? true}
          onCheckedChange={(checked) => {
            saveByForm({ notifyOnDownloadComplete: checked })
          }}
        />
      </SettingRow>
      <SettingRow
        label={t('settings.os_notify_error_label')}
        description={t('settings.os_notify_error_description')}
        htmlFor="os-notify-error-switch"
      >
        <Switch
          id="os-notify-error-switch"
          data-testid="os-notify-error-switch"
          checked={settings.notifyOnError ?? true}
          onCheckedChange={(checked) => {
            saveByForm({ notifyOnError: checked })
          }}
        />
      </SettingRow>
    </div>
  )
}
