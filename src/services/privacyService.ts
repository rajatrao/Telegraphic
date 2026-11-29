import { PII_CATEGORIES, type PiiCategory } from '../types/pii'
import type { PrivacyEvent, PrivacySettings, RouteDecision } from '../types/privacy'
import type { NanoAvailability } from '../types/ai'

const KEY = 'telegraphic.privacy.v1'

export const DEFAULT_PRIVACY: PrivacySettings = {
  enabledCategories: Object.fromEntries(PII_CATEGORIES.map((c) => [c, true])) as Record<PiiCategory, boolean>,
  customTerms: [],
  localOnly: false,
  allowCloudForSpeak: false,
  allowCloudForPrepare: false,
  allowCloudPersonalization: false,
}

export function loadPrivacySettings(): PrivacySettings {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return structuredClone(DEFAULT_PRIVACY)
    const parsed = JSON.parse(raw) as Partial<PrivacySettings>
    return {
      ...DEFAULT_PRIVACY,
      ...parsed,
      enabledCategories: { ...DEFAULT_PRIVACY.enabledCategories, ...(parsed.enabledCategories ?? {}) },
      customTerms: Array.isArray(parsed.customTerms) ? parsed.customTerms.filter((t) => typeof t === 'string') : [],
    }
  } catch {
    return structuredClone(DEFAULT_PRIVACY)
  }
}

export function savePrivacySettings(s: PrivacySettings): void {
  localStorage.setItem(KEY, JSON.stringify(s))
  listeners.forEach((l) => l())
}

export type Operation = 'speak' | 'prepare' | 'personalize'

export interface RouteInput {
  operation: Operation
  entityCount: number
  nano: NanoAvailability
  settings: PrivacySettings
  firebaseConfigured: boolean
}

/**
 * Decides the inference route BEFORE anything is handed to the SDK.
 *
 * Why: with PREFER_ON_DEVICE the SDK forwards the unmodified request to the cloud whenever
 * Gemini Nano is not "available", with no hook to redact in between (verified in @firebase/ai 3.1.0).
 * So PREFER_ON_DEVICE is only used for text in which local detection found nothing sensitive.
 * Sensitive text either stays on ONLY_ON_DEVICE or goes, redacted and approved, to ONLY_IN_CLOUD.
 */
export function decideRoute(i: RouteInput): RouteDecision {
  const { settings: s } = i
  if (!i.firebaseConfigured) {
    return { kind: 'blocked', needsApproval: false, reason: 'Firebase is not configured, so no AI model can be reached.' }
  }
  const cloudAllowed =
    !s.localOnly &&
    (i.operation === 'speak' ? s.allowCloudForSpeak : i.operation === 'prepare' ? s.allowCloudForPrepare : s.allowCloudPersonalization)

  if (i.operation !== 'speak') {
    if (s.localOnly) return { kind: 'blocked', needsApproval: false, reason: 'Local-only mode is on. This feature needs Gemini Cloud.' }
    if (!cloudAllowed) return { kind: 'blocked', needsApproval: false, reason: 'Cloud processing is off for this feature. Turn it on in Privacy Shield to continue.' }
    if (i.entityCount > 0) return { kind: 'cloud-redacted', mode: 'only_in_cloud', needsApproval: true, reason: 'Personal details were replaced with placeholders. Review before sending.' }
    return { kind: 'cloud-plain', mode: 'only_in_cloud', needsApproval: false, reason: 'No personal details detected. Sent to Gemini Cloud.' }
  }

  // Speak
  const nanoReady = i.nano === 'available'
  if (s.localOnly) {
    return { kind: 'on-device-only', mode: 'only_on_device', needsApproval: false, reason: 'Local-only mode: Gemini Nano only, never the cloud.' }
  }
  if (i.entityCount > 0) {
    if (nanoReady) return { kind: 'on-device-only', mode: 'only_on_device', needsApproval: false, reason: 'Personal details found, so this stays on Gemini Nano (no cloud fallback).' }
    if (cloudAllowed) return { kind: 'cloud-redacted', mode: 'only_in_cloud', needsApproval: true, reason: 'Gemini Nano is not ready. Personal details will be replaced before using Gemini Cloud.' }
    return { kind: 'blocked', needsApproval: false, reason: 'Personal details found and Gemini Nano is not ready. Cloud is off, so nothing was sent.' }
  }
  if (nanoReady) return { kind: 'on-device-hybrid', mode: 'prefer_on_device', needsApproval: false, reason: 'Hybrid: Gemini Nano first, cloud only as SDK fallback. Nothing sensitive detected.' }
  if (cloudAllowed) return { kind: 'cloud-plain', mode: 'prefer_on_device', needsApproval: false, reason: 'Gemini Nano is not ready, so the SDK will fall back to Gemini Cloud. Nothing sensitive detected.' }
  return { kind: 'blocked', needsApproval: false, reason: 'Gemini Nano is not ready and cloud is off for Speak.' }
}

/**
 * Photos can't be redacted (faces, documents and screens can't be reliably hidden), so a photo is
 * read by Gemini Nano on the device. It goes to Gemini Cloud only if the user allowed cloud for Speak
 * AND approves sending that specific photo.
 */
export function decideImageRoute(nano: NanoAvailability, settings: PrivacySettings, firebaseConfigured: boolean): RouteDecision {
  if (!firebaseConfigured) return { kind: 'blocked', needsApproval: false, reason: 'Firebase is not configured, so no AI model can be reached.' }
  if (nano === 'available') return { kind: 'on-device-only', mode: 'only_on_device', needsApproval: false, reason: 'The photo is read by Gemini Nano on this device. It is not uploaded.' }
  if (settings.localOnly || !settings.allowCloudForSpeak)
    return { kind: 'blocked', needsApproval: false, reason: 'Gemini Nano is not ready to read pictures on this device, and cloud is off. The photo was not sent anywhere.' }
  return { kind: 'cloud-plain', mode: 'only_in_cloud', needsApproval: true, reason: 'Gemini Nano is not ready, so this photo would be sent to Gemini Cloud. Privacy Shield cannot hide faces or text inside a picture.' }
}

// ---- Privacy diagnostics: counts and categories only, never values. ----
const events: PrivacyEvent[] = []
const listeners = new Set<() => void>()

export function recordPrivacyEvent(e: Omit<PrivacyEvent, 'at'>): void {
  events.unshift({ ...e, at: Date.now() })
  events.splice(50)
  listeners.forEach((l) => l())
}

export function getPrivacyEvents(): readonly PrivacyEvent[] {
  return events
}

export function clearPrivacyEvents(): void {
  events.length = 0
  listeners.forEach((l) => l())
}

export function subscribePrivacy(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}
