import { expect } from 'chai'

import { saveScreenshot, waitForMainUI } from '../helpers/app.helpers'

describe('local real app: last-opened startup page (restart)', () => {
  before(async function () {
    this.timeout(180_000)
    await waitForMainUI()
  })

  it('boots on the page that was open last', async () => {
    const currentUrl = await browser.getUrl()
    expect(currentUrl).to.include('/downloads')
    await saveScreenshot('startup-last-page', '02-restarted')
  })
})
