export function extractPageFromUrl(url: string): number {
  const match = url.match(/[?&]p=(\d+)/)
  return match ? Number.parseInt(match[1], 10) : 1
}
