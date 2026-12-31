export type PlaylistKind = 'season' | 'series' | 'auto' | 'space'

export type PlaylistRef = {
  kind: PlaylistKind
  id: number
  mid?: number
  bvid?: string
}

const LOCALE_PREFIX = /^\/[a-z]{2}(?:-[a-zA-Z]{2,4})?(?=\/)/

export function stripLocalePrefix(pathname: string): string {
  return pathname.replace(LOCALE_PREFIX, '')
}

export function extractPlaylistRef(url: string): PlaylistRef | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  const pathname = stripLocalePrefix(parsed.pathname)
  const isSeries = parsed.searchParams.get('type') === 'series'
  const untyped: PlaylistKind = isSeries ? 'series' : 'auto'
  const sidParam = parsed.searchParams.get('sid')
  const sid = sidParam && /^\d+$/.test(sidParam) ? Number(sidParam) : null

  if (/^space\.bilibili\.com$/i.test(parsed.hostname)) {
    let match = pathname.match(/^\/(\d+)\/lists$/)
    if (match && sid !== null) {
      return { kind: untyped, id: sid, mid: Number(match[1]) }
    }
    match = pathname.match(/^\/(\d+)\/lists\/(\d+)$/)
    if (match) {
      return { kind: untyped, id: Number(match[2]), mid: Number(match[1]) }
    }
    if (sid !== null && /^\/\d+\/channel\/collectiondetail$/.test(pathname)) {
      return { kind: 'season', id: sid, mid: Number(pathname.split('/')[1]) }
    }
    if (sid !== null && /^\/\d+\/channel\/seriesdetail$/.test(pathname)) {
      return { kind: 'series', id: sid, mid: Number(pathname.split('/')[1]) }
    }
    // Note: bilibili serves the same upload list at /{mid}, /{mid}/video and
    // /{mid}/upload/video (playlistUrl.test.ts,
    // e2e-tests/local/playlist.local.e2e.ts).
    const uploads = pathname.match(/^\/(\d+)(?:\/video|\/upload\/video)?$/)
    if (uploads) {
      return { kind: 'space', id: Number(uploads[1]), mid: Number(uploads[1]) }
    }
    return null
  }

  const listMatch = pathname.match(/^\/list\/([a-zA-Z0-9]+)$/)
  if (
    /^www\.bilibili\.com$/i.test(parsed.hostname) &&
    sid !== null &&
    listMatch
  ) {
    return { kind: untyped, id: sid, bvid: listMatch[1] }
  }
  return null
}

export function buildPlaylistUrl(
  ref: { id: number; mid?: number | null },
  bvid?: string,
): string {
  return typeof ref.mid === 'number'
    ? `https://space.bilibili.com/${ref.mid}/lists?sid=${ref.id}`
    : `https://www.bilibili.com/list/${bvid ?? ''}?sid=${ref.id}`
}
