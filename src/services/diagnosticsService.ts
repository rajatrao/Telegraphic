import { getToken } from 'firebase/app-check'
import { getNanoAvailability, initializeOnDevice, runInference } from './aiService'
import { cloudModelName, getAppCheck, getAppCheckStatus, isFirebaseConfigured } from './firebase'
import { detectPii } from './piiDetectionService'
import { redact, restore } from './piiRedactionService'
import { DEFAULT_PRIVACY } from './privacyService'
import { SPEAK_EXAMPLES, SPEAK_SYSTEM, speakSchema } from '../utils/promptBuilder'
import { validateSuggestions } from '../utils/validation'
import type { InferenceResult, RequestedMode } from '../types/ai'

/**
 * Real diagnostics. Each test performs an actual operation. Test inputs are fixed,
 * fictional strings, never user text, so nothing sensitive is sent or shown.
 */

export const DIAG_PROMPT = 'Words: "tea garden afternoon"'
const SPEC = { systemInstruction: SPEAK_SYSTEM, examples: SPEAK_EXAMPLES, schema: speakSchema, temperature: 0.2 }

export interface DiagResult {
  name: string
  ok: boolean
  at: number
  requestedMode?: RequestedMode
  actualSource?: string
  durationMs?: number
  model?: string
  validSuggestions?: number
  detail: string
}

export function browserInfo(): string {
  const brands = (navigator as unknown as { userAgentData?: { brands: { brand: string; version: string }[] } }).userAgentData?.brands
  const chrome = brands?.find((b) => /Google Chrome|Chromium/.test(b.brand))
  const m = navigator.userAgent.match(/Chrome\/([\d.]+)/)
  return chrome ? `${chrome.brand} ${chrome.version}` : m ? `Chromium-based ${m[1]}` : navigator.userAgent
}

export async function testInference(mode: RequestedMode): Promise<DiagResult> {
  const name = { only_on_device: 'On-device AI', only_in_cloud: 'Cloud AI', prefer_on_device: 'Hybrid AI', prefer_in_cloud: 'Hybrid (prefer cloud)' }[mode]
  const at = Date.now()
  try {
    const r: InferenceResult = await runInference({ ...SPEC, mode }, DIAG_PROMPT)
    const v = validateSuggestions(r.text, 'tea garden afternoon')
    return {
      name,
      ok: true,
      at,
      requestedMode: mode,
      actualSource: r.actualSource,
      durationMs: r.durationMs,
      model: r.modelVersion,
      validSuggestions: v.suggestions.length,
      detail: v.ok ? v.suggestions.map((s) => s.text).join(' | ') : `Response received but failed validation: ${v.error}`,
    }
  } catch (e) {
    return { name, ok: false, at, requestedMode: mode, detail: e instanceof Error ? e.message : String(e) }
  }
}

export async function testPrivacyShield(): Promise<DiagResult> {
  const at = Date.now()
  const sample = 'Please tell Sarah Johnson that my phone number is 512-555-0198.'
  const t0 = performance.now()
  const entities = detectPii(sample, { enabled: DEFAULT_PRIVACY.enabledCategories })
  const r = redact(sample, entities)
  const leaked = entities.some((e) => r.redactedText.includes(e.value))
  const good = restore('I would like to meet [PERSON_1] tomorrow.', r)
  const bad = restore('Call [PERSON_9] now.', r)
  const durationMs = performance.now() - t0
  const redactedCount = r.mapping.size
  r.mapping.clear()
  const ok = entities.length === 2 && !leaked && good.ok && good.restoredCount === 1 && !bad.ok
  return {
    name: 'Privacy Shield',
    ok,
    at,
    durationMs,
    actualSource: 'on_device (local code)',
    detail: `Detected ${entities.length} (${Array.from(new Set(entities.map((e) => e.category))).join(', ')}); redacted ${redactedCount}; values left in outbound text: ${leaked ? 'YES' : 'none'}; known placeholder restored: ${good.ok ? 'yes' : 'no'}; unknown placeholder rejected: ${!bad.ok ? 'yes' : 'no'}`,
  }
}

export async function testAppCheck(): Promise<DiagResult> {
  const at = Date.now()
  const ac = getAppCheck()
  if (!ac) return { name: 'App Check', ok: false, at, detail: isFirebaseConfigured ? 'App Check not initialized: set VITE_RECAPTCHA_ENTERPRISE_SITE_KEY, or VITE_APPCHECK_DEBUG=true in development.' : 'Firebase not configured.' }
  const t0 = performance.now()
  try {
    const t = await getToken(ac)
    return { name: 'App Check', ok: Boolean(t.token), at, durationMs: performance.now() - t0, detail: `Token obtained (${getAppCheckStatus()} provider). Token value not shown.` }
  } catch (e) {
    return { name: 'App Check', ok: false, at, detail: e instanceof Error ? e.message : String(e) }
  }
}

export async function initNano(onProgress: (f: number) => void): Promise<DiagResult> {
  const at = Date.now()
  const t0 = performance.now()
  try {
    if (isFirebaseConfigured) {
      await initializeOnDevice({ ...SPEC, mode: 'only_on_device' }, onProgress)
    } else {
      // Firebase not configured yet: trigger the Chrome download directly so Nano is ready later.
      const LM = (globalThis as unknown as { LanguageModel?: { create(o: unknown): Promise<{ destroy(): void }> } }).LanguageModel
      if (!LM) throw new Error('This browser has no LanguageModel (Prompt API).')
      const s = await LM.create({
        expectedInputs: [{ type: 'text', languages: ['en'] }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
        monitor(m: EventTarget) {
          m.addEventListener('downloadprogress', (e) => onProgress((e as unknown as { loaded: number }).loaded))
        },
      })
      s.destroy()
    }
    const a = await getNanoAvailability()
    return { name: 'Initialize Gemini Nano', ok: a === 'available', at, durationMs: performance.now() - t0, detail: `Availability after init: ${a}` }
  } catch (e) {
    return { name: 'Initialize Gemini Nano', ok: false, at, detail: e instanceof Error ? e.message : String(e) }
  }
}

export { cloudModelName }
