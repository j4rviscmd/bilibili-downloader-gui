import type { RootState } from '@/app/store'
import { useAppDispatch, useSelector } from '@/app/store'
import { openDirectoryDialog } from '@/features/settings/lib/directoryDialog'
import { useSettings } from '@/features/settings/useSettings'
import {
  AudioQualityTargetSelect,
  BatchSelectAllButton,
  BatchSettingsShell,
  HARD_DEFAULT_LANS_UI,
  OutputDirPicker,
  PARTS_PER_PAGE,
  QUALITY_AUTO,
  SubtitleTargetSelect,
  useVideoInfo,
  VideoQualityTargetSelect,
} from '@/features/video'
import {} from '@/features/video/api/fetchVideoInfo'
import {
  deselectAll,
  selectAll,
  setBatchSettings,
  setOutputDirOverride,
  updatePartSelected,
} from '@/features/video/model/inputSlice'
import type { SubtitleConfig } from '@/shared/queue'
import { Button } from '@/shared/ui/button'
import { useCallback, useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

/**
 * Batch settings bar: quality / audio / subtitle targets applied to every
 * selected part at once.
 *
 * Data honesty rules (see the design spec):
 * - Options come from the static ladder, gated only by static platform
 *   rules: the login band (1080p+/1080p60) while logged out, and the VIP
 *   tiers (4K/HDR10/Dolby Vision/8K, Hi-Res/Dolby Atmos) without an
 *   active VIP (大会員) entitlement from the nav API. Per-video
 *   availability never disables a tier — the backend resolves each part
 *   best-effort and warns on adjustment.
 * - No-pick state is the QUALITY_AUTO sentinel: each part downloads at
 *   the highest quality its account allows, so the trigger never claims
 *   a fixed tier the selected videos may not have.
 * - Changing a value never writes to parts: batch targets apply at
 *   enqueue time (explicit per-part pick > batch > part default).
 *
 * @param currentPage Visible parts page (search page pager state) — the
 *   page-scoped select toggle only ever touches this slice.
 */
export function BatchSettingsBar({ currentPage }: { currentPage: number }) {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const { input } = useVideoInfo()
  const { pathname } = useLocation()
  // Why: hidden pages stay mounted (PersistentPageLayout), so this
  // window-wide keydown must be gated to the visible /search route
  // (same guard as src/shared/hooks/useListSelection.ts).
  const isActive = pathname === '/search'

  const selectedIndices = useMemo(
    () =>
      input.partInputs
        .map((pi, i) => (pi.selected ? i : -1))
        .filter((i) => i >= 0),
    [input.partInputs],
  )

  // Cmd+A on macOS / Ctrl+A elsewhere toggles whole-video selection —
  // the same dispatch as the button below, whose label swaps to Deselect
  // at full selection. While a text field is focused (URL, part titles)
  // the native select-all must survive, so the chord passes through
  // untouched there. Either modifier is accepted, matching
  // useListSelection and the font-size shortcuts.
  const allSelected =
    input.partInputs.length > 0 && input.partInputs.every((pi) => pi.selected)
  const toggleAllParts = useCallback(() => {
    dispatch(allSelected ? deselectAll() : selectAll())
  }, [dispatch, allSelected])
  // Page-scoped twin of the whole-video toggle: selecting just the parts
  // of the visible page (a PARTS_PER_PAGE slice) without disturbing other
  // pages' selections. Rendered only on multi-page videos — with a single
  // page the whole-video button already covers the exact same range.
  // Note: this slice math duplicates the pager's pageRange in
  // src/pages/search/index.tsx — only currentPage crosses the prop
  // boundary, so the two sites must stay in sync when paging changes.
  const pageStart = (currentPage - 1) * PARTS_PER_PAGE
  const pageEnd = Math.min(pageStart + PARTS_PER_PAGE, input.partInputs.length)
  const pageAllSelected = input.partInputs
    .slice(pageStart, pageEnd)
    .every((pi) => pi.selected)
  const togglePageParts = () => {
    const selected = !pageAllSelected
    for (let i = pageStart; i < pageEnd; i++) {
      dispatch(updatePartSelected({ index: i, selected }))
    }
  }
  useEffect(() => {
    if (!isActive) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || !/^a$/i.test(event.key)) return
      const target = event.target as HTMLElement | null
      if (
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable
      )
        return
      if (window.getSelection()?.toString()) return
      event.preventDefault()
      toggleAllParts()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isActive, toggleAllParts])
  // No eager per-part fetching: under the enqueue-resolution model
  // unfetched parts resolve best-effort in the backend, and subtitle
  // tracks are refetched there when the frontend passes none. Parts
  // fetch lazily when their own panel opens.

  // An explicit dropdown pick stores an override in redux; merely
  // changing the selection never dispatches. Per-part ladders must NOT
  // drive the options: select-all can span hundreds of parts and a
  // per-part fetch of all of them would trip rate limits.

  // Batch targets live in redux and are applied at ENQUEUE time to parts
  // without an explicit per-part choice (resolution: explicit per-part >
  // batch > part default). Changing them never writes to parts — which is
  // why the triggers stay enabled with zero parts selected.
  const batch = useSelector((state: RootState) => state.input.batchSettings)

  const applyVideo = useCallback(
    (id: number) =>
      dispatch(
        setBatchSettings({
          videoQuality: id === QUALITY_AUTO ? null : String(id),
        }),
      ),
    [dispatch],
  )
  const applyAudio = useCallback(
    (id: number) =>
      dispatch(
        setBatchSettings({
          audioQuality: id === QUALITY_AUTO ? null : String(id),
        }),
      ),
    [dispatch],
  )
  const applySubtitle = useCallback(
    (subtitle: SubtitleConfig) => dispatch(setBatchSettings({ subtitle })),
    [dispatch],
  )

  const { settings } = useSettings()
  const outputDirOverride = useSelector(
    (state: RootState) => state.input.outputDirOverride,
  )
  const outputDirLabel = outputDirOverride ?? settings.dlOutputPath ?? ''
  const pickOutputDir = useCallback(async () => {
    const dir = await openDirectoryDialog(
      'search.output_dir_picker',
      outputDirOverride ?? settings.dlOutputPath,
    )
    if (dir) dispatch(setOutputDirOverride(dir))
  }, [dispatch, outputDirOverride, settings.dlOutputPath])

  // Hard-mode seed: the settings' priority list (or the shared built-in
  // default) — same source as the settings picker, so the batch override
  // never starts from an empty (silently subtitle-less) selection.
  const hardDefaultLans = settings.defaultSubtitleHardLans?.length
    ? settings.defaultSubtitleHardLans
    : HARD_DEFAULT_LANS_UI

  return (
    <BatchSettingsShell
      applies={t('search.batch_applies', { count: selectedIndices.length })}
      overrideTitle={t('search.help_override_title')}
      overrideBody={t('search.help_override_body')}
      actions={
        <>
          {/* Page-scoped toggle (narrower range) before the whole-video
              one. */}
          {input.partInputs.length > PARTS_PER_PAGE && (
            <Button
              variant="secondary"
              size="sm"
              onClick={togglePageParts}
              data-testid="page-select-toggle"
            >
              {/* Same width-pinning stacked labels as the whole-video
                  toggle below. */}
              <span className="grid">
                <span aria-hidden="true" className="invisible [grid-area:1/1]">
                  {pageAllSelected
                    ? t('video.select_page')
                    : t('video.deselect_page')}
                </span>
                <span className="[grid-area:1/1]">
                  {pageAllSelected
                    ? t('video.deselect_page')
                    : t('video.select_page')}
                </span>
              </span>
            </Button>
          )}
          {/* Whole-video range, regardless of the visible page: the batch
              bar applies to every selected part, and paging through to
              select each page's parts first would defeat the point. */}
          {/* One toggle control: at full selection the label swaps to
              Deselect and the next press clears every part. */}
          <BatchSelectAllButton
            allSelected={allSelected}
            onClick={toggleAllParts}
          />
        </>
      }
    >
      <VideoQualityTargetSelect
        value={batch.videoQuality}
        onSelect={applyVideo}
      />
      <AudioQualityTargetSelect
        value={batch.audioQuality}
        onSelect={applyAudio}
      />
      <SubtitleTargetSelect
        value={batch.subtitle}
        fallbackMode={settings.defaultSubtitleMode ?? 'off'}
        hardDefaultLans={hardDefaultLans}
        onChange={applySubtitle}
      />
      <OutputDirPicker
        value={outputDirLabel}
        onPick={pickOutputDir}
        onReset={
          outputDirOverride
            ? () => dispatch(setOutputDirOverride(null))
            : undefined
        }
      />
    </BatchSettingsShell>
  )
}

export default BatchSettingsBar
