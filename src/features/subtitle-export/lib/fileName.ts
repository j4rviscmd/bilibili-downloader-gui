export function buildSubtitleFileName(
  defaultTitle: string,
  lan: string,
): string {
  const safeTitle = defaultTitle.replace(/[\\/:*?"<>|]/g, '-')
  return `${safeTitle}.${lan}.srt`
}
