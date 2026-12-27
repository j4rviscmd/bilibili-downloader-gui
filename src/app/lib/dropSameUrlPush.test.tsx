import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  unstable_HistoryRouter as HistoryRouter,
  UNSAFE_createMemoryHistory,
  useNavigate,
  useSearchParams,
} from 'react-router'
import { describe, expect, it } from 'vitest'

import { dropSameUrlPush } from './dropSameUrlPush'

describe('dropSameUrlPush', () => {
  it('drops a push to the exact current URL', () => {
    const history = dropSameUrlPush(
      UNSAFE_createMemoryHistory({ initialEntries: ['/settings'] }),
    )
    const initial = history.location

    history.push('/settings')

    expect(history.location).toBe(initial)
  })

  it('drops a push given as a path object matching the current URL', () => {
    const history = dropSameUrlPush(
      UNSAFE_createMemoryHistory({ initialEntries: ['/search?url=a'] }),
    )
    const initial = history.location

    history.push({ pathname: '/search', search: '?url=a' })

    expect(history.location).toBe(initial)
  })

  it('lets a push to a different search through', () => {
    const history = dropSameUrlPush(
      UNSAFE_createMemoryHistory({ initialEntries: ['/settings'] }),
    )

    history.push('/settings?category=download')

    expect(history.location.search).toBe('?category=download')
    expect(history.action).toBe('PUSH')
  })

  it('keeps replace and go intact', () => {
    const history = dropSameUrlPush(
      UNSAFE_createMemoryHistory({ initialEntries: ['/downloads'] }),
    )

    history.push('/settings')
    history.replace('/settings?category=download')

    expect(history.location.search).toBe('?category=download')

    history.go(-1)

    expect(history.location.pathname).toBe('/downloads')
  })

  it('drops navigate() to the same URL inside a router', async () => {
    const history = dropSameUrlPush(
      UNSAFE_createMemoryHistory({
        initialEntries: ['/settings'],
        v5Compat: true,
      }),
    )
    const initial = history.location

    function Buttons() {
      const navigate = useNavigate()
      return (
        <>
          <button onClick={() => navigate('/settings')}>same</button>
          <button onClick={() => navigate('/downloads')}>other</button>
        </>
      )
    }
    render(
      <HistoryRouter history={history}>
        <Buttons />
      </HistoryRouter>,
    )
    const user = userEvent.setup()

    await user.click(screen.getByText('same'))
    await user.click(screen.getByText('same'))

    expect(history.location).toBe(initial)

    await user.click(screen.getByText('other'))

    expect(history.location.pathname).toBe('/downloads')
  })

  it('keeps the query-string pushes the pages rely on, so back walks them', async () => {
    const base = UNSAFE_createMemoryHistory({
      initialEntries: ['/search'],
      v5Compat: true,
    })
    const history = dropSameUrlPush(base)

    function SearchPage() {
      const navigate = useNavigate()
      const [searchParams, setSearchParams] = useSearchParams()
      return (
        <>
          <output data-testid="url">{searchParams.get('url') ?? 'hero'}</output>
          <button onClick={() => setSearchParams({ url: 'a' })}>open</button>
          <button onClick={() => setSearchParams({})}>close</button>
          <button onClick={() => navigate(-1)}>back</button>
        </>
      )
    }
    render(
      <HistoryRouter history={history}>
        <SearchPage />
      </HistoryRouter>,
    )
    const user = userEvent.setup()

    await user.click(screen.getByText('open'))
    expect(history.location.search).toBe('?url=a')
    expect(base.index).toBe(1)

    await user.click(screen.getByText('close'))
    expect(history.location.search).toBe('')
    expect(base.index).toBe(2)

    await user.click(screen.getByText('back'))
    expect(await screen.findByTestId('url')).toHaveTextContent('a')
    expect(base.index).toBe(1)
  })
})
