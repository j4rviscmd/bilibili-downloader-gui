/**
 * LOCAL-REAL E2E: the startup sweep of abandoned staging files (issues
 * #560/#595) inside playlist download folders (issue #1065) — record half.
 * Staging leftovers are planted in a subfolder of the download dir and
 * dlOutputPath is pointed at it; the next app launch
 * (zz-staging-sweep-restart) runs init's cleanup_part_files against it.
 *
 * Why: the zz- prefix keeps the pair last — every download spec repatches
 * dlOutputPath, so planting earlier would be undone. The pair must run in
 * file order (suite convention).
 */

import fs from 'node:fs'
import path from 'node:path'

import {
  dismissThemeOnboardingIfPresent,
  E2E_DOWNLOAD_DIR,
  tauriInvoke,
  waitForMainUI,
} from '../helpers/app.helpers'

describe('local real app: staging sweep in playlist folders (record)', () => {
  before(async function () {
    this.timeout(180_000)
    await waitForMainUI()
    // Why: onPrepare seeds the pre-preset theme user, so the theme
    // onboarding overlay would block WebDriver clicks in a standalone run
    // (see .claude/skills/local-e2e/SKILL.md)
    await dismissThemeOnboardingIfPresent()
  })

  it('plants staging leftovers in a subfolder of the download dir', async () => {
    const settings = await tauriInvoke<{ dlOutputPath?: string | null }>(
      'get_settings',
    )
    fs.rmSync(E2E_DOWNLOAD_DIR, { recursive: true, force: true })
    const sub = path.join(E2E_DOWNLOAD_DIR, '合集 leftover')
    fs.mkdirSync(sub, { recursive: true })
    fs.writeFileSync(path.join(sub, 'video.part.mp4'), 'partial')
    fs.writeFileSync(path.join(sub, 'video.mp4.lock'), '')
    fs.writeFileSync(path.join(sub, 'done.mp4'), 'done')
    fs.writeFileSync(path.join(E2E_DOWNLOAD_DIR, 'root.part.mp4'), 'partial')
    fs.writeFileSync(
      path.join(E2E_DOWNLOAD_DIR, 'previous.json'),
      JSON.stringify({ dlOutputPath: settings.dlOutputPath ?? null }),
    )
    await tauriInvoke('patch_settings', {
      patch: { dlOutputPath: E2E_DOWNLOAD_DIR },
    })
  })
})
