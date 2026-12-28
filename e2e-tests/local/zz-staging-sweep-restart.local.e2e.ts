/**
 * LOCAL-REAL E2E: the startup sweep of abandoned staging files (issues
 * #560/#595) inside playlist download folders (issue #1065) — restart half.
 * This fresh app launch reads the dlOutputPath zz-staging-sweep-record
 * pointed at the planted dir, so init's cleanup_part_files must sweep the
 * staging file and its sidecar from the subfolder (and the root) while the
 * finished files stay.
 */

import { expect } from 'chai'
import fs from 'node:fs'
import path from 'node:path'

import {
  dismissThemeOnboardingIfPresent,
  E2E_DOWNLOAD_DIR,
  tauriInvoke,
  waitForMainUI,
} from '../helpers/app.helpers'

describe('local real app: staging sweep in playlist folders (restart)', () => {
  before(async function () {
    this.timeout(180_000)
    await waitForMainUI()
    // Why: onPrepare seeds the pre-preset theme user, so the theme
    // onboarding overlay would block WebDriver clicks in a standalone run
    // (see .claude/skills/local-e2e/SKILL.md)
    await dismissThemeOnboardingIfPresent()
  })

  it('sweeps staging and sidecars from the playlist folder and keeps finished files', async () => {
    const sub = path.join(E2E_DOWNLOAD_DIR, '合集 leftover')
    await browser.waitUntil(
      async () => !fs.existsSync(path.join(sub, 'video.part.mp4')),
      {
        timeout: 30_000,
        timeoutMsg:
          'staging inside the playlist folder survived the startup sweep',
      },
    )
    expect(fs.existsSync(path.join(sub, 'video.mp4.lock'))).to.be.false
    expect(fs.existsSync(path.join(sub, 'done.mp4'))).to.be.true
    expect(fs.existsSync(path.join(E2E_DOWNLOAD_DIR, 'root.part.mp4'))).to.be
      .false
  })

  after(async () => {
    const statePath = path.join(E2E_DOWNLOAD_DIR, 'previous.json')
    if (fs.existsSync(statePath)) {
      const { dlOutputPath } = JSON.parse(
        fs.readFileSync(statePath, 'utf8'),
      ) as { dlOutputPath: string | null }
      if (dlOutputPath) {
        await tauriInvoke('patch_settings', {
          patch: { dlOutputPath },
        }).catch(() => undefined)
      }
    }
    fs.rmSync(E2E_DOWNLOAD_DIR, { recursive: true, force: true })
  })
})
