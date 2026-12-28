import { isUnauthorizedError } from '@/app/lib/invokeErrorHandler'

/**
 * Maps backend error codes (ERR::*) to i18n translation keys.
 *
 * Backend returns error strings containing codes like "ERR::VIDEO_NOT_FOUND".
 * This maps them to translation keys for localized user-facing messages.
 * Dynamic parts (e.g., "N segment(s) failed" in ERR::NETWORK::) are discarded;
 * the fixed message is used instead.
 *
 * Extracted from VideoInfoContext.getErrorMessage so queue display paths
 * (PartDownloadProgress / PartCompactCard) can share the same mapping.
 */
const VIDEO_ERROR_MAP: Record<string, string> = {
  'ERR::VIDEO_NOT_FOUND': 'video.video_not_found',
  'ERR::PART_NOT_FOUND': 'video.part_not_found',
  'ERR::PLAYLIST_NOT_FOUND': 'video.playlist_not_found',
  'ERR::COOKIE_MISSING': 'video.cookie_missing',
  'ERR::API_ERROR': 'video.api_error',
  'ERR::FILE_EXISTS': 'video.file_exists',
  'ERR::DISK_FULL': 'video.disk_full',
  'ERR::MERGE_FAILED': 'video.merge_failed',
  'ERR::QUALITY_NOT_FOUND': 'video.quality_not_found',
  'ERR::RATE_LIMITED': 'video.rate_limited',
  'ERR::NO_STREAM': 'video.no_stream',
  // Bangumi error codes
  'ERR::BANGUMI_NOT_FOUND': 'video.bangumi_not_found',
  'ERR::BANGUMI_VIP_ONLY': 'video.bangumi_vip_only',
  'ERR::BANGUMI_REGION_RESTRICTED': 'video.bangumi_region_restricted',
  'ERR::BANGUMI_COPYRIGHT_RESTRICTED': 'video.bangumi_copyright_restricted',
  'ERR::BANGUMI_ACCESS_DENIED': 'video.bangumi_access_denied',
  'ERR::BANGUMI_NO_DASH': 'video.bangumi_no_dash',
  'ERR::BANGUMI_DURL_NOT_SUPPORTED': 'video.bangumi_durl_not_supported',
  // Audio / media download error codes
  'ERR::INVALID_MEDIA_RESPONSE': 'video.invalid_media_response',
  'ERR::AUDIO_DOWNLOAD_FAILED': 'video.audio_download_failed',
  // Subtitle list fetch: player API reported login is required (#872)
  'ERR::SUBTITLE_LOGIN_REQUIRED': 'video.subtitle_login_required',
  // Download history: process died before the result settled (issue #511)
  'ERR::INTERRUPTED': 'video.download_interrupted',
  // Favorites add / remove (issue #1036)
  'ERR::FAV_CSRF_MISSING': 'favorite.csrfMissing',
  'ERR::FAV_LIMIT_REACHED': 'favorite.limitReached',
  'ERR::FAV_VIDEO_GONE': 'favorite.videoGone',
  'ERR::FAV_FAILED': 'favorite.failed',
  // QR login error codes
  'ERR::QR_COOKIE_REJECTED': 'login.qrVerifyFailed',
  'ERR::QR_SESSDATA_MISSING': 'login.qrSessdataMissing',
  'ERR::QR_VERIFY_FAILED': 'login.qrVerifyFailed',
  // Manual cookie login error codes
  'ERR::MANUAL_COOKIE_INVALID': 'login.manualCookieInvalid',
  'ERR::MANUAL_COOKIE_MISSING_SESSDATA': 'login.manualCookieMissingSessdata',
  'ERR::MANUAL_COOKIE_FORMAT_INVALID': 'login.manualCookieFormatInvalid',
  // Why: trailing "::" matches the "ERR::NETWORK::<detail>" shape produced
  // by retry_download (it appends segment-failure details after the code),
  // so the dynamic suffix is discarded and the fixed key is returned.
  'ERR::NETWORK::': 'video.network_error',
}

/**
 * Maps a backend error message to a localized translation key.
 *
 * The caller is responsible for invoking the i18n `t()` function with the
 * returned key. Returns `null` when the message should fall back to the
 * original raw string (unknown code) or is already handled elsewhere
 * (UNAUTHORIZED).
 *
 * @param errorMessage - Raw error string from backend (may contain ERR::* code)
 * @returns Translation key string if a known ERR::* code is found, otherwise null
 *
 * @example
 * ```ts
 * mapBackendError('ERR::VIDEO_NOT_FOUND') // => 'video.video_not_found'
 * mapBackendError('ERR::NETWORK::2 segment(s) failed') // => 'video.network_error'
 * mapBackendError('ERR::UNAUTHORIZED') // => null (handled by tauriBaseQuery)
 * mapBackendError('Some raw message') // => null (use original)
 * ```
 */
export function mapBackendError(errorMessage: string): string | null {
  // ERR::UNAUTHORIZED is handled by tauriBaseQuery/interceptInvokeError.
  if (isUnauthorizedError(errorMessage)) return null

  for (const [code, key] of Object.entries(VIDEO_ERROR_MAP)) {
    if (errorMessage.includes(code)) return key
  }

  return null
}
