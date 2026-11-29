/**
 * Google Tag Manager, privacy-limited.
 *
 * Only page paths and coarse, enumerated feature events are pushed to the dataLayer. Never typed text,
 * suggestions, transcripts, photos, names, placeholder mappings or anything Privacy Shield detects.
 * Every parameter is checked against an allow-list of keys AND values before it is pushed.
 * Loads only in production builds, and not at all if the user turned analytics off.
 */

const GTM_ID = 'GTM-5PL4SLXM'
const KEY = 'telegraphic.analytics'

type DataLayer = Record<string, unknown>[]
declare global {
  interface Window {
    dataLayer?: DataLayer
  }
}

export type AnalyticsEvent =
  | 'speak_suggestions'
  | 'sentence_spoken'
  | 'word_found'
  | 'photo_words'
  | 'reply_suggestions'
  | 'phrase_board_saved'
  | 'cloud_approval'
  | 'language_changed'

/** Allowed parameter values. Anything else is dropped. */
const ALLOWED: Record<string, readonly string[]> = {
  source: ['on_device', 'in_cloud', 'unknown'],
  lang: ['en', 'es'],
  decision: ['approved', 'cancelled'],
  feature: ['speak', 'word', 'photo', 'reply', 'prepare', 'personalize'],
}

export function analyticsAllowed(): boolean {
  return localStorage.getItem(KEY) !== 'off'
}

export function setAnalyticsAllowed(on: boolean): void {
  if (on) localStorage.removeItem(KEY)
  else localStorage.setItem(KEY, 'off')
}

let loaded = false

export function initAnalytics(): void {
  if (!import.meta.env.PROD || loaded || !analyticsAllowed()) return
  loaded = true
  window.dataLayer = window.dataLayer || []
  window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' })
  const s = document.createElement('script')
  s.async = true
  s.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`
  document.head.appendChild(s)
}

function push(payload: Record<string, unknown>): void {
  if (!loaded || !analyticsAllowed()) return
  window.dataLayer?.push(payload)
}

/** Route path only (e.g. "/prepare"). Paths in Telegraphic never contain user data. */
export function trackPage(path: string): void {
  const safe = ['/', '/prepare', '/my-words', '/privacy', '/diagnostics', '/settings'].includes(path) ? path : '/other'
  push({ event: 'page_view', page_path: safe, page_location: `${location.origin}${safe}`, page_title: document.title })
}

/** Keeps only allow-listed keys with allow-listed values. Free text can never pass. */
export function sanitize(params: Record<string, unknown>): Record<string, string> {
  const clean: Record<string, string> = {}
  for (const [k, v] of Object.entries(params)) {
    if (typeof v === 'string' && ALLOWED[k]?.includes(v)) clean[k] = v
  }
  return clean
}

export function track(event: AnalyticsEvent, params: Partial<Record<keyof typeof ALLOWED, string>> = {}): void {
  push({ event, ...sanitize(params) })
}
