import { store } from '@/app/store'
import { useVideoInfo } from '@/features/video'
import { expandShortUrl } from '@/features/video/api/expandShortUrl'
import type { VideoInfoContextValue } from '@/features/video/context/VideoInfoContext'
import { setInput, setUrl } from '@/features/video/model/inputSlice'
import { renderWithProviders, resetQueue, seedSession } from '@/test/test-utils'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter, useNavigate } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import VideoForm1 from './VideoForm1'

// The context hook is covered by its own tests; mock it so this suite
// drives the URL form directly. Validation rules live in formSchema.test.
vi.mock('@/features/video', () => ({
  useVideoInfo: vi.fn(),
}))
vi.mock('@/features/video/api/expandShortUrl', () => ({
  expandShortUrl: vi.fn(),
}))

const VALID_URL = 'https://www.bilibili.com/video/BV1xx411c7XD'

function GoTo({
  target,
  children = 'go',
}: {
  target: string
  children?: string
}) {
  const navigate = useNavigate()
  return <button onClick={() => navigate(target)}>{children}</button>
}

/** Renders the form on initialRoute with a nav button per target. */
function setupAt(initialRoute: string, targets: string[]) {
  const onValid1 = vi.fn()
  store.dispatch(
    setInput({
      url: '',
      partInputs: [],
      pendingDownload: null,
      batchSettings: {
        videoQuality: null,
        audioQuality: null,
        subtitle: null,
        danmaku: null,
      },
    }),
  )
  vi.mocked(useVideoInfo).mockReturnValue({
    input: store.getState().input,
    onValid1,
    isFetching: false,
    isSilentFetching: false,
  } as unknown as VideoInfoContextValue)
  return {
    ...renderWithProviders(
      <>
        <VideoForm1 />
        {targets.map((target) => (
          <GoTo key={target} target={target}>
            {target}
          </GoTo>
        ))}
      </>,
      { route: initialRoute },
    ),
    onValid1,
  }
}

/** Renders the form with a fresh store input and a spied onValid1. */
function setup(isFetching = false, isSilentFetching = false, initialUrl = '') {
  const onValid1 = vi.fn()
  store.dispatch(
    setInput({
      url: initialUrl,
      partInputs: [],
      pendingDownload: null,
      batchSettings: {
        videoQuality: null,
        audioQuality: null,
        subtitle: null,
        danmaku: null,
      },
    }),
  )
  vi.mocked(useVideoInfo).mockReturnValue({
    input: store.getState().input,
    onValid1,
    isFetching,
    isSilentFetching,
  } as unknown as ReturnType<typeof useVideoInfo>)
  return {
    ...renderWithProviders(<VideoForm1 />, { route: '/search' }),
    onValid1,
  }
}

describe('VideoForm1', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetQueue()
  })

  it('resyncs the field from the store when the page becomes active again', () => {
    const onValid1 = vi.fn()
    store.dispatch(
      setInput({
        url: VALID_URL,
        partInputs: [],
        pendingDownload: null,
        batchSettings: {
          videoQuality: null,
          audioQuality: null,
          subtitle: null,
          danmaku: null,
        },
      }),
    )
    vi.mocked(useVideoInfo).mockReturnValue({
      input: store.getState().input,
      onValid1,
      isFetching: false,
      isSilentFetching: false,
    } as unknown as ReturnType<typeof useVideoInfo>)
    renderWithProviders(
      <>
        <VideoForm1 />
        <GoTo target="/search" />
      </>,
      { route: '/playlist' },
    )

    fireEvent.change(screen.getByRole('textbox'), {
      target: {
        value: 'https://space.bilibili.com/37737161/lists?sid=587216',
      },
    })
    fireEvent.click(screen.getByText('go'))

    expect(screen.getByRole('textbox')).toHaveValue(VALID_URL)
  })
  it('preserves unfinished input when navigating away and back', () => {
    setupAt('/search', ['/settings', '/search'])

    const unfinished = 'https://www.bilibili.com/video/BVunfinished'
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: unfinished },
    })
    fireEvent.click(screen.getByText('/settings'))
    fireEvent.click(screen.getByText('/search'))

    expect(screen.getByRole('textbox')).toHaveValue(unfinished)
  })

  it('cancels the pending auto action when the search page deactivates', async () => {
    const { onValid1 } = setupAt('/search', ['/settings'])

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: VALID_URL },
    })
    fireEvent.click(screen.getByText('/settings'))
    await new Promise((resolve) => setTimeout(resolve, 700))

    expect(onValid1).not.toHaveBeenCalled()
  })

  it('drops an in-flight short-URL expansion when the search page deactivates', async () => {
    let resolveExpand: (url: string) => void = () => {}
    vi.mocked(expandShortUrl).mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          resolveExpand = resolve
        }),
    )
    const { onValid1 } = setupAt('/search', ['/settings'])

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'https://b23.tv/abc123' },
    })
    await new Promise((resolve) => setTimeout(resolve, 700))
    fireEvent.click(screen.getByText('/settings'))
    await act(async () => {
      resolveExpand('https://space.bilibili.com/37737161/lists?sid=587216')
    })

    expect(onValid1).not.toHaveBeenCalled()
    expect(screen.getByRole('textbox')).toHaveValue('https://b23.tv/abc123')
  })

  it('resubmits the same playlist URL instead of deduping it away', async () => {
    const utils = setup()
    const input = screen.getByPlaceholderText('video.url_placeholder_example')
    const playlistUrl = 'https://space.bilibili.com/37737161/lists?sid=587216'

    await utils.user.type(input, `${playlistUrl}{Enter}`)
    expect(utils.onValid1).toHaveBeenCalledTimes(1)

    await utils.user.type(input, '{Enter}')
    expect(utils.onValid1).toHaveBeenCalledTimes(2)
  })

  it('renders the URL input with its example placeholder', () => {
    setup()

    expect(
      screen.getByPlaceholderText('video.url_placeholder_example'),
    ).toBeInTheDocument()
  })

  it('assigns the stable id "url" so the hero label can target the input', () => {
    setup()

    // The search page's hero command bar renders <label htmlFor="url">;
    // this id ties that external label to the input (a11y +
    // click-to-focus). See index.test.tsx for the label side.
    expect(
      screen.getByPlaceholderText('video.url_placeholder_example'),
    ).toHaveAttribute('id', 'url')
  })

  it('submits a valid URL to onValid1', async () => {
    const { user: actor, onValid1 } = setup()

    const input = screen.getByPlaceholderText('video.url_placeholder_example')
    await actor.type(input, `${VALID_URL}{Enter}`)

    expect(onValid1).toHaveBeenCalledTimes(1)
    expect(onValid1).toHaveBeenCalledWith(VALID_URL)
  })

  it('rejects a non-bilibili domain with an inline error and no fetch', async () => {
    const { user: actor, onValid1 } = setup()

    const input = screen.getByPlaceholderText('video.url_placeholder_example')
    await actor.type(input, 'https://example.com/video/x{Enter}')

    expect(onValid1).not.toHaveBeenCalled()
    expect(screen.getByText('validation.video.url.domain')).toBeInTheDocument()
  })

  it('disables the input while video info is fetching', () => {
    setup(true)

    expect(
      screen.getByPlaceholderText('video.url_placeholder_example'),
    ).toBeDisabled()
  })

  it('keeps the input enabled during a silent auto-fetch', () => {
    setup(true, true)

    expect(
      screen.getByPlaceholderText('video.url_placeholder_example'),
    ).toBeEnabled()
  })

  it('shows no validation error after clearing a previously invalid input', async () => {
    const { user: actor } = setup()
    const input = screen.getByPlaceholderText('video.url_placeholder_example')

    // Fail a submit so the field re-validates on change, then clear it:
    // an empty field must not flash "enter a valid URL".
    await actor.type(input, 'not-a-url{Enter}')
    expect(screen.getByText('validation.video.url.invalid')).toBeInTheDocument()

    await actor.click(screen.getByRole('button'))
    expect(screen.queryByText('validation.video.url.invalid')).toBeNull()
  })

  it('clears the input via the clear button', async () => {
    const { user: actor } = setup()

    const input = screen.getByPlaceholderText(
      'video.url_placeholder_example',
    ) as HTMLInputElement
    await actor.type(input, VALID_URL)
    expect(input.value).toBe(VALID_URL)

    // The clear control is the only icon-only button in the field
    await actor.click(screen.getByRole('button'))
    expect(input.value).toBe('')
  })

  it('resubmits the same URL after clearing', async () => {
    const { user: actor, onValid1 } = setup()
    const input = screen.getByPlaceholderText('video.url_placeholder_example')

    await actor.type(input, `${VALID_URL}{Enter}`)
    expect(onValid1).toHaveBeenCalledTimes(1)

    await actor.click(screen.getByRole('button'))
    await actor.type(input, VALID_URL)
    await actor.click(document.body)

    // lastFetchedUrl was reset by clear, so the resubmission is not skipped
    expect(onValid1).toHaveBeenCalledTimes(2)
  })

  it('does not resubmit a store-synced URL on blur', async () => {
    // RecentUrls / fetch CTA / ?url= paths call onValid1 directly and only
    // sync input.url into the field. Blur must not submit that value again:
    // after one failed fetch (deleted video) every unrelated click re-toasts
    // the error. Typed input still blurs into a submit (see the silent-fetch
    // describe below).
    const { user: actor, onValid1 } = setup(false, false, VALID_URL)
    const input = screen.getByPlaceholderText(
      'video.url_placeholder_example',
    ) as HTMLInputElement
    expect(input.value).toBe(VALID_URL)

    input.focus()
    await actor.click(document.body) // blur the input

    expect(onValid1).not.toHaveBeenCalled()
  })

  it('does not resubmit on blur after clear and a store re-sync of the same URL', async () => {
    // Regression for the lastTypedUrlRef reset in handleClear: typing set
    // the ref to this URL, clear must drop it. When the store later
    // re-syncs the same URL into the field (RecentUrls re-click → setUrl
    // in onValid1's flow), blur must not submit it again. lastFetchedUrl
    // cannot save us here — clear resets it too (a re-typed URL must
    // resubmit), so only the typed-ref reset blocks this path.
    const { user: actor, onValid1, rerender } = setup()
    const input = screen.getByPlaceholderText(
      'video.url_placeholder_example',
    ) as HTMLInputElement

    await actor.type(input, VALID_URL)
    await actor.click(document.body) // blur submits the typed URL (call 1)
    expect(onValid1).toHaveBeenCalledTimes(1)

    await actor.click(screen.getByRole('button')) // clear (×)
    expect(input.value).toBe('')

    store.dispatch(setUrl(VALID_URL))
    vi.mocked(useVideoInfo).mockReturnValue({
      input: store.getState().input,
      onValid1,
      isFetching: false,
      isSilentFetching: false,
    } as unknown as ReturnType<typeof useVideoInfo>)
    // Re-supply the same provider wrapper renderWithProviders used: a bare
    // rerender(<VideoForm1 />) would replace the tree and remount the form,
    // losing the very ref state this regression pins.
    rerender(
      <Provider store={store}>
        <MemoryRouter>
          <VideoForm1 />
        </MemoryRouter>
      </Provider>,
    )
    expect(input.value).toBe(VALID_URL)

    input.focus()
    await actor.click(document.body) // blur the re-synced input

    expect(onValid1).toHaveBeenCalledTimes(1)
  })

  describe('short-URL expansion', () => {
    const SHORT = 'https://b23.tv/abc123'

    // Real timers: the 500ms debounce elapses naturally, which keeps the
    // shared userEvent instance (no advanceTimers wiring) usable.
    const debounce = () => new Promise((resolve) => setTimeout(resolve, 700))

    /** Types a short URL without submitting (the change handler drives expansion). */
    async function typeShortUrl(url: string) {
      const utils = setup()
      const input = screen.getByPlaceholderText('video.url_placeholder_example')
      await utils.user.type(input, url)
      return { ...utils, input }
    }

    it('expands a b23.tv URL after the 500ms debounce and fetches it', async () => {
      vi.mocked(expandShortUrl).mockResolvedValue(VALID_URL)
      const { onValid1 } = await typeShortUrl(SHORT)

      await debounce()
      expect(expandShortUrl).toHaveBeenCalledWith(SHORT)
      expect(onValid1).toHaveBeenCalledWith(VALID_URL)
    })

    it('keeps the last keystroke: an earlier debounce timer is cancelled', async () => {
      vi.mocked(expandShortUrl).mockResolvedValue(VALID_URL)
      const { user, input } = await typeShortUrl(SHORT)

      // Extra keystroke before the first 500ms window closes: only the
      // final value may expand
      await user.type(input, '4')
      await debounce()

      expect(expandShortUrl).toHaveBeenCalledTimes(1)
      expect(expandShortUrl).toHaveBeenCalledWith(`${SHORT}4`)
    })

    it('shows the inline error when expansion fails', async () => {
      vi.mocked(expandShortUrl).mockRejectedValue(new Error('no redirect'))
      await typeShortUrl(SHORT)

      await debounce()

      expect(
        screen.getByText('validation.video.url.short_url_expand_failed'),
      ).toBeInTheDocument()
    })

    it('resumes expansion when the search page becomes active again', async () => {
      vi.mocked(expandShortUrl).mockResolvedValue(VALID_URL)
      const { onValid1 } = setupAt('/search', ['/settings', '/search'])

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: SHORT },
      })
      fireEvent.click(screen.getByText('/settings'))
      fireEvent.click(screen.getByText('/search'))

      await waitFor(() => expect(expandShortUrl).toHaveBeenCalledWith(SHORT))
      await waitFor(() => expect(onValid1).toHaveBeenCalledWith(VALID_URL))
    })

    it('reuses an in-flight expansion instead of starting a second one on reactivation', async () => {
      let resolveExpand: (url: string) => void = () => {}
      vi.mocked(expandShortUrl).mockImplementation(
        () =>
          new Promise<string>((resolve) => {
            resolveExpand = resolve
          }),
      )
      const { onValid1 } = setupAt('/search', ['/settings', '/search'])

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: SHORT },
      })
      await debounce()
      expect(expandShortUrl).toHaveBeenCalledTimes(1)
      fireEvent.click(screen.getByText('/settings'))
      fireEvent.click(screen.getByText('/search'))
      expect(expandShortUrl).toHaveBeenCalledTimes(1)
      await act(async () => {
        resolveExpand(VALID_URL)
      })
      expect(onValid1).toHaveBeenCalledTimes(1)
    })

    it('does not re-expand a failed short URL while the search page stays active', async () => {
      vi.mocked(expandShortUrl).mockRejectedValue(new Error('no redirect'))
      const { onValid1 } = setupAt('/search', ['/settings', '/search'])

      fireEvent.change(screen.getByRole('textbox'), {
        target: { value: SHORT },
      })
      fireEvent.click(screen.getByText('/settings'))
      fireEvent.click(screen.getByText('/search'))

      await waitFor(() =>
        expect(
          screen.getByText('validation.video.url.short_url_expand_failed'),
        ).toBeInTheDocument(),
      )
      // A failed resume must not retry on the state updates it caused
      await debounce()
      expect(expandShortUrl).toHaveBeenCalledTimes(1)
      expect(onValid1).not.toHaveBeenCalled()
    })

    it('expands a short URL on explicit submit without waiting for the debounce', async () => {
      vi.mocked(expandShortUrl).mockResolvedValue(VALID_URL)
      const { user, onValid1 } = setup()
      const input = screen.getByPlaceholderText('video.url_placeholder_example')
      fireEvent.change(input, { target: { value: SHORT } })

      await user.type(input, '{Enter}')

      // Already expanded before the 500ms debounce elapses
      expect(expandShortUrl).toHaveBeenCalledTimes(1)
      expect(onValid1).toHaveBeenCalledWith(VALID_URL)
      // The typing-armed debounce timer must not expand it a second time
      await debounce()
      expect(expandShortUrl).toHaveBeenCalledTimes(1)
    })
  })

  describe('debounced silent auto-fetch', () => {
    // Note: 700ms is a safety margin over the production AUTO_ACTION_DELAY_MS
    // (500ms in VideoForm1.tsx) — exactly 500ms would race the debounce and
    // flake.
    // Real timers: the 500ms debounce elapses naturally, which keeps the
    // shared userEvent instance (no advanceTimers wiring) usable.
    const debounce = () => new Promise((resolve) => setTimeout(resolve, 700))

    /** Types a URL without submitting (the debounce drives the fetch). */
    async function typeUrl(url: string) {
      const utils = setup()
      const input = screen.getByPlaceholderText('video.url_placeholder_example')
      await utils.user.type(input, url)
      return { ...utils, input }
    }

    it('silently fetches a valid URL after the 500ms debounce', async () => {
      const { onValid1 } = await typeUrl(VALID_URL)

      await debounce()
      expect(onValid1).toHaveBeenCalledTimes(1)
      expect(onValid1).toHaveBeenCalledWith(VALID_URL, { silent: true })
    })

    it('ignores an invalid URL without any feedback', async () => {
      const { onValid1 } = await typeUrl('https://example.com/video/x')

      await debounce()
      expect(onValid1).not.toHaveBeenCalled()
    })

    it('does not double-fetch when blur lands during the silent fetch', async () => {
      const { onValid1, user } = await typeUrl(VALID_URL)
      // Never-resolving promise: the silent fetch stays in flight.
      onValid1.mockReturnValue(new Promise(() => {}))

      await debounce()
      await user.click(document.body) // blur the input

      expect(onValid1).toHaveBeenCalledTimes(1)
    })

    it('does not refetch on blur after a successful silent fetch', async () => {
      const { onValid1, user } = await typeUrl(VALID_URL)
      onValid1.mockResolvedValue(true)

      await debounce()
      await user.click(document.body) // blur the input

      expect(onValid1).toHaveBeenCalledTimes(1)
    })

    it('retries visibly on blur after a failed silent fetch', async () => {
      const { onValid1, user } = await typeUrl(VALID_URL)
      onValid1.mockResolvedValue(false) // silent fetch fails

      await debounce()
      await user.click(document.body) // blur the input

      // Second call is the explicit (non-silent) submit
      expect(onValid1).toHaveBeenCalledTimes(2)
      expect(onValid1).toHaveBeenLastCalledWith(VALID_URL)
    })

    it('cancels the pending debounce on explicit submit (no refetch)', async () => {
      // Regression: the typing-armed debounce timer survived an explicit
      // Enter/blur submit and re-fetched the same URL 500ms later. Submit
      // must cancel the timer.
      const { onValid1, user, input } = await typeUrl(VALID_URL)
      onValid1.mockResolvedValue(true)

      // Submit before the typing-armed debounce fires
      await user.type(input, '{Enter}')
      expect(onValid1).toHaveBeenCalledTimes(1)

      await debounce()
      expect(onValid1).toHaveBeenCalledTimes(1)
    })

    it('keeps the input enabled while a queue session is active (issue #691)', async () => {
      // Downloads no longer freeze the search UI — typing into the URL
      // field must remain possible mid-session.
      const { input } = await typeUrl(VALID_URL)
      seedSession('BVform1', [{ partIndex: 1, cid: 1, status: 'running' }])
      await waitFor(() => expect(input).toBeEnabled())
    })
  })
})
