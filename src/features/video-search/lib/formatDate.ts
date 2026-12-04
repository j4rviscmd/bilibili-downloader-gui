/** yyyy/mm/dd from a unix-seconds timestamp. */
export function formatDate(unix: number): string {
  return new Date(unix * 1000).toLocaleDateString('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
}
