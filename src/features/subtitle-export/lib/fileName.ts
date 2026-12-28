export function buildSubtitleFileName(
  defaultTitle: string,
  lan: string,
): string {
  return `${defaultTitle}.${lan}.srt`
}
