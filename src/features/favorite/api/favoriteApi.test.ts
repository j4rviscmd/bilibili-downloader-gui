import { mockInvoke } from '@/test/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  dealFavorite,
  fetchFavoriteFolders,
  fetchFavoriteVideos,
  fetchFavoritedVideoIds,
  fetchVideoFavoriteFolders,
  removeFavoriteVideos,
  reportFavoriteError,
} from './favoriteApi'

const toastMock = vi.hoisted(() => ({ error: vi.fn() }))

vi.mock('@/shared/ui/toast', () => ({ toast: toastMock }))

const mockFolders = [
  { id: 1, title: 'Default', mediaCount: 10, isDefault: true, upper: null },
  {
    id: 2,
    title: 'Tutorial',
    mediaCount: 3,
    isDefault: false,
    upper: { mid: 42, name: 'uploader', face: 'https://face.img' },
  },
]

describe('fetchFavoriteFolders', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should call invoke with fetch_favorite_folders command and mid', async () => {
    mockInvoke.mockResolvedValue(mockFolders)

    const result = await fetchFavoriteFolders(42)

    expect(mockInvoke).toHaveBeenCalledWith('fetch_favorite_folders', {
      mid: 42,
    })
    expect(result).toEqual(mockFolders)
  })

  it('should return empty array when user has no folders', async () => {
    mockInvoke.mockResolvedValue([])

    await expect(fetchFavoriteFolders(42)).resolves.toEqual([])
  })

  it('should propagate errors from backend', async () => {
    mockInvoke.mockRejectedValue('ERR::UNAUTHORIZED')

    await expect(fetchFavoriteFolders(42)).rejects.toBe('ERR::UNAUTHORIZED')
  })
})

describe('fetchFavoriteVideos', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should call invoke with fetch_favorite_videos command and pagination args', async () => {
    const response = {
      videos: [
        {
          id: 100,
          bvid: 'BV1xx411c7XD',
          title: 'Fav video',
          cover: 'https://cover.img',
          duration: 120,
          page: 1,
          upper: { mid: 1, name: 'up', face: 'https://face.img' },
          attr: 0,
          playCount: 1000,
          collectCount: 10,
          link: 'https://www.bilibili.com/video/BV1xx411c7XD',
        },
      ],
      hasMore: false,
      totalCount: 1,
    }
    mockInvoke.mockResolvedValue(response)

    const result = await fetchFavoriteVideos(2, 1, 20)

    expect(mockInvoke).toHaveBeenCalledWith('fetch_favorite_videos', {
      mediaId: 2,
      pageNum: 1,
      pageSize: 20,
    })
    expect(result).toEqual(response)
  })

  it('should return empty list when folder has no videos', async () => {
    const empty = { videos: [], hasMore: false, totalCount: 0 }
    mockInvoke.mockResolvedValue(empty)

    await expect(fetchFavoriteVideos(2, 1, 20)).resolves.toEqual(empty)
  })

  it('should propagate errors from backend', async () => {
    mockInvoke.mockRejectedValue(new Error('Cookie missing'))

    await expect(fetchFavoriteVideos(2, 1, 20)).rejects.toThrow(
      'Cookie missing',
    )
  })
})

describe('fetchVideoFavoriteFolders', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('fetches folders for a video', async () => {
    mockInvoke.mockResolvedValue([
      { id: 11, title: 'Default', mediaCount: 1, isDefault: true, favState: 1 },
    ])

    await expect(fetchVideoFavoriteFolders(7, 42)).resolves.toEqual([
      { id: 11, title: 'Default', mediaCount: 1, isDefault: true, favState: 1 },
    ])
    expect(mockInvoke).toHaveBeenCalledWith('fetch_video_favorite_folders', {
      mid: 7,
      rid: 42,
    })
  })
})

describe('dealFavorite', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('deals add and del folder ids', async () => {
    mockInvoke.mockResolvedValue(undefined)

    await dealFavorite(42, [11], [])

    expect(mockInvoke).toHaveBeenCalledWith('deal_favorite', {
      rid: 42,
      addMediaIds: [11],
      delMediaIds: [],
    })
  })
})

describe('removeFavoriteVideos', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('removes videos from a folder', async () => {
    mockInvoke.mockResolvedValue(undefined)

    await removeFavoriteVideos(11, [42, 43])

    expect(mockInvoke).toHaveBeenCalledWith('remove_favorite_videos', {
      mediaId: 11,
      resources: [42, 43],
    })
  })
})

describe('fetchFavoritedVideoIds', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('asks the backend for every favorited avid of the account', async () => {
    mockInvoke.mockResolvedValue([42, 43])

    await expect(fetchFavoritedVideoIds(7)).resolves.toEqual([42, 43])
    expect(mockInvoke).toHaveBeenCalledWith('fetch_favorited_video_ids', {
      mid: 7,
    })
  })
})

describe('reportFavoriteError', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('falls back to the generic favorites message for unmapped messages', async () => {
    await reportFavoriteError(
      'Failed to parse /x/v3/fav/resource/deal response: expected value',
    )

    expect(toastMock.error).toHaveBeenCalledWith('favorite.failed')
  })
})
