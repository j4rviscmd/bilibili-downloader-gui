import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const langs = ['ja', 'zh', 'ko', 'es', 'fr'] as const
const shape = (s: string) => ({
  bullets: s.match(/^- \*\*/gm)?.length ?? 0,
  headings: s.match(/^#{1,6} /gm)?.length ?? 0,
  // Site links carry a /<lang>/ segment; compare them without it
  links: [
    ...new Set(
      Array.from(
        s.matchAll(
          /https:\/\/(?:github\.com|j4rviscmd\.github\.io)\/[^)\s"]+/g,
        ),
        ([url]) =>
          url.replace(
            /bilibili-downloader-gui\/(?:en|ja|zh|ko|es|fr)\//,
            'bilibili-downloader-gui/',
          ),
      ),
    ),
  ].sort(),
})

describe('README translations track README.md', () => {
  const en = shape(
    readFileSync(join(import.meta.dirname, '..', 'README.md'), 'utf8'),
  )
  for (const lang of langs) {
    it(`${lang} has the same bullets, headings and links`, () => {
      const tr = readFileSync(
        join(import.meta.dirname, '..', `README.${lang}.md`),
        'utf8',
      )
      expect(shape(tr)).toEqual(en)
    })
  }
})
