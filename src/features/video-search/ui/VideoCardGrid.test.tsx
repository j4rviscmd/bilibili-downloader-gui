import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { renderWithProviders } from '@/test/test-utils'
import type { VideoSearchEntry } from '../types'
import { VideoCardGrid } from './VideoCardGrid'

const entry: VideoSearchEntry = {
  bvid: 'BV1De411p77r',
  title: 'Search hit',
  cover: 'https://i0.hdslb.com/bfs/archive/x.jpg',
  author: 'up主',
  play: 1037655,
  duration: 287,
  typeid: '193',
  typename: 'MV',
}

const NOON_UTC = 1589976000

describe('VideoCardGrid', () => {
  it.each(['default', 'featured'] as const)(
    'renders the upload date in the %s card meta row',
    (variant) => {
      renderWithProviders(
        <VideoCardGrid
          entries={[{ ...entry, pubdate: NOON_UTC }]}
          variant={variant}
        />,
      )

      const metaRow = screen.getByText('up主').parentElement!
      expect(within(metaRow).getByText('2020/05/20')).toBeVisible()
    },
  )

  it('omits the date when pubdate is missing, null or zero', () => {
    renderWithProviders(
      <VideoCardGrid
        entries={[
          entry,
          { ...entry, bvid: 'BV1zero', pubdate: 0 },
          { ...entry, bvid: 'BV1null', pubdate: null },
        ]}
      />,
    )

    expect(screen.queryByText(/^\d{4}\/\d{2}\/\d{2}$/)).toBeNull()
    expect(screen.getAllByText('up主')).toHaveLength(3)
  })
})
