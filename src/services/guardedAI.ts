import { runInference, type ModelSpec } from './aiService'
import { isFirebaseConfigured } from './firebase'
import { detectPii, summarize } from './piiDetectionService'
import { clearMapping, redact } from './piiRedactionService'
import { decideRoute, recordPrivacyEvent, type Operation } from './privacyService'
import type { InferenceResult, NanoAvailability } from '../types/ai'
import type { PiiEntity, RedactionResult } from '../types/pii'
import type { PrivacySettings, RouteDecision } from '../types/privacy'

/**
 * The Privacy Shield pipeline, shared by Speak, Prepare and My Words:
 *   input -> local detection -> redaction -> route decision -> (approval) -> SDK call
 * The caller validates the model output and restores placeholders with `restore()`.
 */

export interface GuardedRequest {
  operation: Operation
  /** Full prompt text as it would be sent if nothing were redacted. */
  prompt: string
  entities: PiiEntity[]
  redaction: RedactionResult
  route: RouteDecision
}

export function prepareGuarded(
  operation: Operation,
  prompt: string,
  settings: PrivacySettings,
  nano: NanoAvailability,
  knownNames: string[],
  lang: 'en' | 'es' = 'en',
): GuardedRequest {
  const entities = detectPii(prompt, { enabled: settings.enabledCategories, knownNames, customTerms: settings.customTerms, lang })
  const redaction = redact(prompt, entities)
  const route = decideRoute({ operation, entityCount: entities.length, nano, settings, firebaseConfigured: isFirebaseConfigured })
  return { operation, prompt, entities, redaction, route }
}

/** Text that will actually leave this function for the SDK. */
export function outboundText(g: GuardedRequest): string {
  return g.route.kind === 'cloud-redacted' ? g.redaction.redactedText : g.prompt
}

export async function executeGuarded(
  g: GuardedRequest,
  spec: Omit<ModelSpec, 'mode'>,
  approved: boolean,
): Promise<InferenceResult> {
  if (g.route.kind === 'blocked' || !g.route.mode) throw new Error(g.route.reason)
  if (g.route.needsApproval && !approved) throw new Error('Cloud processing was not approved.')
  // Defence in depth: a cloud-capable mode must never receive detected values.
  if (g.route.mode !== 'only_on_device' && g.entities.length > 0) {
    const out = outboundText(g)
    if (g.entities.some((e) => out.includes(e.value))) throw new Error('Privacy Shield blocked a request that still contained personal details.')
  }
  return runInference({ ...spec, mode: g.route.mode }, outboundText(g))
}

export function logGuarded(
  g: GuardedRequest,
  extra: { cloudAuthorized: boolean; restored: number; cancelled: boolean; result?: InferenceResult; error?: string },
): void {
  const s = summarize(g.entities)
  recordPrivacyEvent({
    operation: g.operation,
    detectionRan: true,
    entityCount: s.count,
    categories: s.categories,
    redactedCount: g.route.kind === 'cloud-redacted' ? g.redaction.mapping.size : 0,
    cloudAuthorized: extra.cloudAuthorized,
    placeholdersRestored: extra.restored,
    cancelled: extra.cancelled,
    route: g.route.kind,
    requestedMode: g.route.mode,
    actualSource: extra.result?.actualSource,
    // Error messages are ours or the SDK's; strip anything that looks like user text.
    error: extra.error ? extra.error.slice(0, 160) : undefined,
  })
}

export function finishGuarded(g: GuardedRequest | null): void {
  if (g) clearMapping(g.redaction)
}
