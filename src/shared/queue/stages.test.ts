import { describe, expect, it } from 'vitest'

import type { Progress } from '@/shared/ui/Progress'

import { pickStageData } from './stages'

/** Builds a Progress stage entry (fields not under test defaulted). */
function entry(stage: string, percentage: number): Progress {
  return {
    downloadId: 'dl-1-p1',
    deltaTime: 1,
    filesize: 0,
    downloaded: 0,
    transferRate: 0,
    percentage,
    elapsedTime: 1,
    isComplete: false,
    stage,
  }
}

describe('pickStageData weighted percentage', () => {
  it('returns zeros for no entries', () => {
    const rep = pickStageData([])
    expect(rep.percentage).toBe(0)
    expect(rep.isComplete).toBe(false)
  })

  it('short-circuits to 100% on the complete stage', () => {
    const rep = pickStageData([entry('complete', 100)])
    expect(rep.percentage).toBe(100)
    expect(rep.isComplete).toBe(true)
  })

  it('weights audio and video at 45% each before merge starts', () => {
    const rep = pickStageData([entry('audio', 80), entry('video', 60)])
    // 0.45 * 80 + 0.45 * 60 — downloaded bytes own 90% of the bar.
    expect(rep.percentage).toBeCloseTo(0.45 * 80 + 0.45 * 60)
  })

  it('caps downloaded bytes at 90% and lets merge animate the last 10%', () => {
    const rep = pickStageData([
      entry('audio', 100),
      entry('video', 100),
      entry('merge', 50),
    ])
    expect(rep.percentage).toBeCloseTo(90 + 0.1 * 50)
    expect(rep.stage).toBe('merge')
  })

  it('splits the last 10% between subtitles and merge once a subtitle entry exists', () => {
    const rep = pickStageData([
      entry('audio', 100),
      entry('video', 100),
      entry('subtitle', 50),
    ])
    expect(rep.percentage).toBeCloseTo(90 + 0.05 * 50)
    expect(rep.stage).toBe('subtitle')
  })

  it('splits the last 10% between danmaku and merge once a danmaku entry exists', () => {
    const rep = pickStageData([
      entry('audio', 100),
      entry('video', 100),
      entry('danmaku', 100),
    ])
    expect(rep.percentage).toBeCloseTo(90 + 0.05 * 100)
    expect(rep.stage).toBe('danmaku')
  })

  it('splits the last 10% evenly between subtitles, danmaku and merge', () => {
    const rep = pickStageData([
      entry('audio', 100),
      entry('video', 100),
      entry('subtitle', 50),
      entry('danmaku', 100),
    ])
    expect(rep.percentage).toBeCloseTo(90 + (0.1 / 3) * 50 + (0.1 / 3) * 100)
  })

  it('caps the danmaku share by the stream progress', () => {
    const rep = pickStageData([
      entry('audio', 20),
      entry('video', 20),
      entry('danmaku', 100),
    ])
    expect(rep.percentage).toBeCloseTo(0.45 * 20 + 0.45 * 20 + 0.05 * 20)
  })

  it('labels the running stage as subtitle while both subtitle and danmaku run', () => {
    const rep = pickStageData([
      entry('audio', 50),
      entry('video', 50),
      entry('subtitle', 100),
      entry('danmaku', 100),
    ])
    expect(rep.stage).toBe('subtitle')
  })

  it('counts the subtitle share as done once merging runs', () => {
    const rep = pickStageData([
      entry('audio', 100),
      entry('video', 100),
      entry('subtitle', 40),
      entry('merge', 30),
    ])
    expect(rep.percentage).toBeCloseTo(90 + 0.05 * 100 + 0.05 * 30)
  })

  it('counts the danmaku share as done once merging runs', () => {
    const rep = pickStageData([
      entry('audio', 100),
      entry('video', 100),
      entry('danmaku', 40),
      entry('merge', 30),
    ])
    expect(rep.percentage).toBeCloseTo(90 + 0.05 * 100 + 0.05 * 30)
    expect(rep.stage).toBe('merge')
  })

  it('splits the tail three ways once subtitle, danmaku and merge all exist', () => {
    const rep = pickStageData([
      entry('audio', 100),
      entry('video', 100),
      entry('subtitle', 40),
      entry('danmaku', 40),
      entry('merge', 30),
    ])
    expect(rep.percentage).toBeCloseTo(
      90 + (0.1 / 3) * 100 + (0.1 / 3) * 100 + (0.1 / 3) * 30,
    )
    expect(rep.stage).toBe('merge')
  })

  it('claims no danmaku share for a durl download with no merge stage', () => {
    const rep = pickStageData([entry('video', 100), entry('danmaku', 100)], {
      audioStage: false,
      mergeStage: false,
    })
    expect(rep.percentage).toBe(100)
  })

  it('keeps a durl download at its stream share when subtitles run', () => {
    const rep = pickStageData([entry('video', 100), entry('subtitle', 50)], {
      audioStage: false,
      mergeStage: false,
    })
    expect(rep.percentage).toBe(100)
  })

  it('does not regress when the subtitle entry appears or the merge takes over', () => {
    const streams = [entry('audio', 100), entry('video', 100)]
    const started = pickStageData([...streams, entry('subtitle', 0)])
    const failed = pickStageData([...streams, entry('subtitle', 40)])
    const merging = pickStageData([
      ...streams,
      entry('subtitle', 40),
      entry('merge', 0),
    ])
    expect(started.percentage).toBeCloseTo(90)
    expect(failed.percentage).toBeCloseTo(90 + 0.05 * 40)
    expect(merging.percentage).toBeCloseTo(95)
    expect(merging.stage).toBe('merge')
  })

  it('counts the subtitle share towards the stream phase', () => {
    const started = pickStageData([
      entry('audio', 0),
      entry('video', 0),
      entry('subtitle', 100),
    ])
    expect(started.percentage).toBe(0)

    const midway = pickStageData([
      entry('audio', 40),
      entry('video', 40),
      entry('subtitle', 100),
    ])
    expect(midway.percentage).toBeCloseTo(0.9 * 40 + 0.05 * 40)
  })

  it('caps the subtitle share by the video progress for silent sources', () => {
    const rep = pickStageData([entry('video', 30), entry('subtitle', 100)], {
      audioStage: false,
      mergeStage: true,
    })
    expect(rep.percentage).toBeCloseTo(0.9 * 30 + 0.05 * 30)
  })

  it('caps the subtitle share by the mean of the two streams', () => {
    const rep = pickStageData([
      entry('audio', 100),
      entry('video', 20),
      entry('subtitle', 100),
    ])
    expect(rep.percentage).toBeCloseTo(0.45 * 100 + 0.45 * 20 + 0.05 * 60)
  })

  it('gives video 90% for silent sources (no audio stage)', () => {
    const rep = pickStageData([entry('video', 50), entry('merge', 0)], {
      audioStage: false,
      mergeStage: true,
    })
    expect(rep.percentage).toBeCloseTo(0.9 * 50)
  })

  it('keeps the subtitle share at 5% for silent sources', () => {
    const rep = pickStageData(
      [entry('video', 100), entry('subtitle', 60), entry('merge', 30)],
      { audioStage: false, mergeStage: true },
    )
    expect(rep.percentage).toBeCloseTo(90 + 0.05 * 100 + 0.05 * 30)
  })

  it('lets a durl download reach 100% with no merge share', () => {
    const rep = pickStageData([entry('video', 100)], {
      audioStage: false,
      mergeStage: false,
    })
    expect(rep.percentage).toBe(100)
  })
})

describe('pickStageData merge-fallback wiring', () => {
  it('prefers the ticking merge-fallback entry over the stale merge entry', () => {
    // Backend resets bytes to 0 when falling back to AAC re-encoding, so a
    // stale near-0% 'merge' entry coexists with the live fallback entry.
    const rep = pickStageData([
      entry('audio', 100),
      entry('video', 100),
      entry('merge', 0),
      entry('merge-fallback', 40),
    ])
    expect(rep.percentage).toBeCloseTo(90 + 0.1 * 40)
    expect(rep.merge?.percentage).toBe(40)
    // Falls under the merge stage flag → isMerging / cancel disabled.
    expect(rep.stage).toBe('merge')
  })

  it('uses the plain merge entry when no fallback ran', () => {
    const rep = pickStageData([
      entry('audio', 100),
      entry('video', 100),
      entry('merge', 30),
    ])
    expect(rep.merge?.percentage).toBe(30)
    expect(rep.percentage).toBeCloseTo(90 + 0.1 * 30)
  })

  it('counts the subtitle share as done during the fallback re-encode', () => {
    const rep = pickStageData([
      entry('audio', 100),
      entry('video', 100),
      entry('subtitle', 40),
      entry('merge-fallback', 40),
    ])
    expect(rep.percentage).toBeCloseTo(90 + 0.05 * 100 + 0.05 * 40)
  })
})
