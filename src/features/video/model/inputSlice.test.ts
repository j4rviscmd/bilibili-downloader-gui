import inputReducer, {
  defaultSubtitleConfig,
  defaultSubtitleConfigFor,
  initPartInputs,
  resetInput,
  setPartQualities,
  setPartSubtitles,
  setQualitiesLoading,
  setSubtitlesLoading,
  updateSubtitleConfig,
} from '@/features/video/model/inputSlice'
import type { SubtitleConfig, SubtitleInfo } from '@/features/video/types'
import { describe, expect, it } from 'vitest'

describe('inputSlice', () => {
  const initialState = {
    url: '',
    partInputs: [],
    pendingDownload: null,
    batchSettings: {
      videoQuality: null,
      audioQuality: null,
      subtitle: null,
      danmaku: null,
    },
    outputDirOverride: null,
  }

  describe('defaultSubtitleConfig', () => {
    it('should have default values', () => {
      expect(defaultSubtitleConfig).toEqual({
        mode: 'off',
        selectedLans: [],
      })
    })
  })

  describe('defaultSubtitleConfigFor', () => {
    it('should map soft to the all-languages wildcard', () => {
      expect(defaultSubtitleConfigFor('soft')).toEqual({
        mode: 'soft',
        selectedLans: ['*'],
      })
    })

    it('should map hard to Chinese-first priority with wildcard fallback', () => {
      expect(defaultSubtitleConfigFor('hard')).toEqual({
        mode: 'hard',
        selectedLans: ['zh-CN', 'ai-zh', '*'],
      })
    })

    it('should use the configured hard priority list verbatim', () => {
      expect(defaultSubtitleConfigFor('hard', ['ja', 'en', '*'])).toEqual({
        mode: 'hard',
        selectedLans: ['ja', 'en', '*'],
      })
      // Soft stays all-languages even when a hard list is configured.
      expect(defaultSubtitleConfigFor('soft', ['ja'])).toEqual({
        mode: 'soft',
        selectedLans: ['*'],
      })
    })

    it('should fall back to the built-in order for an empty hard list', () => {
      expect(defaultSubtitleConfigFor('hard', [])).toEqual({
        mode: 'hard',
        selectedLans: ['zh-CN', 'ai-zh', '*'],
      })
    })

    it('should map off and undefined to no subtitles', () => {
      expect(defaultSubtitleConfigFor('off')).toEqual({
        mode: 'off',
        selectedLans: [],
      })
      expect(defaultSubtitleConfigFor(undefined)).toEqual(defaultSubtitleConfig)
    })
  })

  describe('initPartInputs', () => {
    it('should initialize part inputs with default subtitle config', () => {
      const parts = [
        {
          cid: 123,
          page: 1,
          title: 'Part 1',
          videoQuality: '80',
          audioQuality: '30216',
          selected: true,
          duration: 120,
        },
      ]

      const state = inputReducer(initialState, initPartInputs(parts))

      expect(state.partInputs).toHaveLength(1)
      expect(state.partInputs[0].subtitle).toEqual(defaultSubtitleConfig)
    })

    it('should preserve explicit subtitle config', () => {
      const customConfig: SubtitleConfig = {
        mode: 'soft',
        selectedLans: ['zh-CN'],
      }
      const parts = [
        {
          cid: 123,
          page: 1,
          title: 'Part 1',
          videoQuality: '80',
          audioQuality: '30216',
          selected: true,
          duration: 120,
          subtitle: customConfig,
        },
      ]

      const state = inputReducer(initialState, initPartInputs(parts))

      expect(state.partInputs[0].subtitle).toEqual(customConfig)
    })

    it('should preserve an explicit danmaku selection and default to off', () => {
      const parts = [
        {
          cid: 123,
          page: 1,
          title: 'Part 1',
          videoQuality: '80',
          audioQuality: '30216',
          selected: true,
          duration: 120,
          danmaku: true,
        },
        {
          cid: 124,
          page: 2,
          title: 'Part 2',
          videoQuality: '80',
          audioQuality: '30216',
          selected: true,
          duration: 120,
        },
      ]

      const state = inputReducer(initialState, initPartInputs(parts))

      expect(state.partInputs.map((p) => p.danmaku)).toEqual([true, false])
    })
  })

  describe('updateSubtitleConfig', () => {
    it('should update subtitle config for a specific part', () => {
      const stateWithParts = {
        ...initialState,
        partInputs: [
          {
            cid: 123,
            page: 1,
            title: 'Part 1',
            videoQuality: '80',
            audioQuality: '30216',
            selected: true,
            duration: 120,
            subtitle: defaultSubtitleConfig,
            danmaku: false,
          },
        ],
      }

      const newConfig: SubtitleConfig = {
        mode: 'soft',
        selectedLans: ['zh-CN', 'en'],
      }

      const state = inputReducer(
        stateWithParts,
        updateSubtitleConfig({ index: 0, config: newConfig }),
      )

      expect(state.partInputs[0].subtitle).toEqual(newConfig)
    })

    it('should not modify state if index is out of bounds', () => {
      const stateWithParts = {
        ...initialState,
        partInputs: [
          {
            cid: 123,
            page: 1,
            title: 'Part 1',
            videoQuality: '80',
            audioQuality: '30216',
            selected: true,
            duration: 120,
            subtitle: defaultSubtitleConfig,
            danmaku: false,
          },
        ],
      }

      const newConfig: SubtitleConfig = {
        mode: 'hard',
        selectedLans: ['ja'],
      }

      const state = inputReducer(
        stateWithParts,
        updateSubtitleConfig({ index: 99, config: newConfig }),
      )

      expect(state.partInputs[0].subtitle).toEqual(defaultSubtitleConfig)
    })
  })

  describe('setSubtitlesLoading', () => {
    it('should set subtitles loading state', () => {
      const stateWithParts = {
        ...initialState,
        partInputs: [
          {
            cid: 123,
            page: 1,
            title: 'Part 1',
            videoQuality: '80',
            audioQuality: '30216',
            selected: true,
            duration: 120,
            subtitle: defaultSubtitleConfig,
            danmaku: false,
          },
        ],
      }

      const state = inputReducer(
        stateWithParts,
        setSubtitlesLoading({ index: 0, loading: true }),
      )

      expect(state.partInputs[0].subtitlesLoading).toBe(true)
    })

    it('should clear loading state', () => {
      const stateWithLoading = {
        ...initialState,
        partInputs: [
          {
            cid: 123,
            page: 1,
            title: 'Part 1',
            videoQuality: '80',
            audioQuality: '30216',
            selected: true,
            duration: 120,
            subtitle: defaultSubtitleConfig,
            danmaku: false,
            subtitlesLoading: true,
          },
        ],
      }

      const state = inputReducer(
        stateWithLoading,
        setSubtitlesLoading({ index: 0, loading: false }),
      )

      expect(state.partInputs[0].subtitlesLoading).toBe(false)
    })
  })

  describe('setPartSubtitles', () => {
    it('should set subtitles and clear loading state', () => {
      const stateWithLoading = {
        ...initialState,
        partInputs: [
          {
            cid: 123,
            page: 1,
            title: 'Part 1',
            videoQuality: '80',
            audioQuality: '30216',
            selected: true,
            duration: 120,
            subtitle: defaultSubtitleConfig,
            danmaku: false,
            subtitlesLoading: true,
          },
        ],
      }

      const subtitles: SubtitleInfo[] = [
        {
          lan: 'zh-CN',
          lanDoc: '中文（简体）',
          subtitleUrl: 'https://example.com/zh.json',
          isAi: false,
        },
        {
          lan: 'en',
          lanDoc: 'English',
          subtitleUrl: 'https://example.com/en.json',
          isAi: true,
        },
      ]

      const state = inputReducer(
        stateWithLoading,
        setPartSubtitles({ index: 0, subtitles }),
      )

      expect(state.partInputs[0].subtitles).toEqual(subtitles)
      expect(state.partInputs[0].subtitlesLoading).toBe(false)
    })

    it('should set empty subtitles array', () => {
      const stateWithParts = {
        ...initialState,
        partInputs: [
          {
            cid: 123,
            page: 1,
            title: 'Part 1',
            videoQuality: '80',
            audioQuality: '30216',
            selected: true,
            duration: 120,
            subtitle: defaultSubtitleConfig,
            danmaku: false,
            subtitlesLoading: true,
          },
        ],
      }

      const state = inputReducer(
        stateWithParts,
        setPartSubtitles({ index: 0, subtitles: [] }),
      )

      expect(state.partInputs[0].subtitles).toEqual([])
      expect(state.partInputs[0].subtitlesLoading).toBe(false)
    })
  })

  describe('setQualitiesLoading', () => {
    it('should set qualities loading state', () => {
      const stateWithParts = {
        ...initialState,
        partInputs: [
          {
            cid: 123,
            page: 1,
            title: 'Part 1',
            videoQuality: '80',
            audioQuality: '30216',
            selected: true,
            duration: 120,
            subtitle: defaultSubtitleConfig,
            danmaku: false,
          },
        ],
      }

      const state = inputReducer(
        stateWithParts,
        setQualitiesLoading({ index: 0, loading: true }),
      )

      expect(state.partInputs[0].qualitiesLoading).toBe(true)
    })
  })

  describe('setPartQualities', () => {
    it('should set qualities and clear loading state', () => {
      const stateWithLoading = {
        ...initialState,
        partInputs: [
          {
            cid: 123,
            page: 1,
            title: 'Part 1',
            videoQuality: '',
            audioQuality: '',
            selected: true,
            duration: 120,
            subtitle: defaultSubtitleConfig,
            danmaku: false,
            qualitiesLoading: true,
          },
        ],
      }

      const videoQualities = [{ quality: '1080p', id: 80 }]
      const audioQualities = [{ quality: '64K', id: 30216 }]

      const state = inputReducer(
        stateWithLoading,
        setPartQualities({ index: 0, videoQualities, audioQualities }),
      )

      expect(state.partInputs[0].videoQualities).toEqual(videoQualities)
      expect(state.partInputs[0].audioQualities).toEqual(audioQualities)
      expect(state.partInputs[0].qualitiesLoading).toBe(false)
      expect(state.partInputs[0].videoQuality).toBe('80')
      expect(state.partInputs[0].audioQuality).toBe('30216')
    })

    it('should not override existing quality selection', () => {
      const stateWithQuality = {
        ...initialState,
        partInputs: [
          {
            cid: 123,
            page: 1,
            title: 'Part 1',
            videoQuality: '116',
            audioQuality: '30280',
            selected: true,
            duration: 120,
            subtitle: defaultSubtitleConfig,
            danmaku: false,
            qualitiesLoading: true,
          },
        ],
      }

      const videoQualities = [{ quality: '1080p', id: 80 }]
      const audioQualities = [{ quality: '64K', id: 30216 }]

      const state = inputReducer(
        stateWithQuality,
        setPartQualities({ index: 0, videoQualities, audioQualities }),
      )

      expect(state.partInputs[0].videoQuality).toBe('116')
      expect(state.partInputs[0].audioQuality).toBe('30280')
    })
  })

  describe('resetInput', () => {
    it('should reset to initial state', () => {
      const stateWithData = {
        url: 'https://bilibili.com/video/BV123',
        partInputs: [
          {
            cid: 123,
            page: 1,
            title: 'Part 1',
            videoQuality: '80',
            audioQuality: '30216',
            selected: true,
            duration: 120,
            subtitle: {
              mode: 'soft',
              selectedLans: ['zh-CN'],
            } as SubtitleConfig,
            danmaku: false,
            subtitles: [
              {
                lan: 'zh-CN',
                lanDoc: '中文',
                subtitleUrl: 'https://example.com/zh.json',
                isAi: false,
              },
            ],
            subtitlesLoading: false,
          },
        ],
        pendingDownload: { bvid: 'BV123', cid: 123, page: 1 },
        batchSettings: {
          videoQuality: null,
          audioQuality: null,
          subtitle: null,
          danmaku: null,
        },
      }

      const state = inputReducer(stateWithData, resetInput())

      expect(state).toEqual(initialState)
    })
  })
})
