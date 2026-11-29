import type { PiiCategory } from './pii'
import type { RequestedMode } from './ai'

export interface PrivacySettings {
  /** Categories Privacy Shield looks for. Disabling one is NOT consent to send it to the cloud. */
  enabledCategories: Record<PiiCategory, boolean>
  /** Extra words the user always wants treated as sensitive. */
  customTerms: string[]
  /** Never use the cloud for anything. */
  localOnly: boolean
  /** Speak screen may use Gemini Cloud when Gemini Nano is unavailable (manual Generate only). */
  allowCloudForSpeak: boolean
  /** Prepare screen may use Gemini Cloud to build phrase boards. */
  allowCloudForPrepare: boolean
  /** My Words may use Gemini Cloud for profile suggestions. */
  allowCloudPersonalization: boolean
}

export type RouteKind =
  | 'on-device-hybrid' // PREFER_ON_DEVICE, nothing sensitive detected
  | 'on-device-only' // ONLY_ON_DEVICE, sensitive content or local-only mode
  | 'cloud-redacted' // ONLY_IN_CLOUD with placeholders, after approval
  | 'cloud-plain' // PREFER_ON_DEVICE / ONLY_IN_CLOUD with no detected PII, after consent
  | 'blocked'

export interface RouteDecision {
  kind: RouteKind
  mode?: RequestedMode
  /** Text that will actually be handed to the SDK. */
  needsApproval: boolean
  reason: string
}

/** A diagnostics record. Contains counts and categories only, never values. */
export interface PrivacyEvent {
  at: number
  operation: 'speak' | 'prepare' | 'personalize' | 'diagnostic'
  detectionRan: boolean
  entityCount: number
  categories: PiiCategory[]
  redactedCount: number
  cloudAuthorized: boolean
  placeholdersRestored: number
  cancelled: boolean
  route: RouteKind
  requestedMode?: RequestedMode
  actualSource?: string
  error?: string
}
