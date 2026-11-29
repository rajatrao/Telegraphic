import {
  getGenerativeModel,
  InferenceMode,
  type GenerativeModel,
  type ObjectSchema,
  type OnDeviceParams,
} from 'firebase/ai'
import { cloudModelName, getFirebaseAI } from './firebase'
import type { ActualSource, InferenceResult, NanoAvailability, RequestedMode } from '../types/ai'

/**
 * Thin wrapper over Firebase AI Logic hybrid inference.
 *
 * Verified against firebase@13.4.0 / @firebase/ai@3.1.0 source:
 * - Routing happens inside the SDK (callCloudOrDevice). For PREFER_ON_DEVICE it checks
 *   LanguageModel.availability(); if not "available" the SAME request goes to the cloud.
 *   There is no hook to inspect or rewrite the request between the decision and the send,
 *   so privacy enforcement must happen BEFORE we hand content to a model that can reach the cloud.
 * - On-device, the SDK ignores `systemInstruction`; system text must go into
 *   onDeviceParams.createOptions.initialPrompts.
 * - The SDK's default on-device expectedInputs include image, which needs the multimodal flag,
 *   so we pin text-only English input/output.
 */

export type Lang = 'en' | 'es'
const textIO = (l: Lang) => [{ type: 'text' as const, languages: [l] }]
/** Create options must match between availability checks and sessions, so they are built in one place. */
export function createOptionsFor(lang: Lang, image = false) {
  return { expectedInputs: image ? [...textIO(lang), { type: 'image' as const }] : textIO(lang), expectedOutputs: textIO(lang) }
}
const TEXT_EN = textIO('en')

/** Options used both for availability checks and session creation (must match). */
export const NANO_CREATE_OPTIONS = { expectedInputs: TEXT_EN, expectedOutputs: TEXT_EN }
export const NANO_IMAGE_CREATE_OPTIONS = { expectedInputs: [...TEXT_EN, { type: 'image' as const }], expectedOutputs: TEXT_EN }

export interface ModelSpec {
  mode: RequestedMode
  systemInstruction: string
  /** Few-shot turns. On-device they become initialPrompts; in the cloud they are appended to the system text. */
  examples?: { user: string; assistant: string }[]
  schema?: ObjectSchema
  temperature?: number
  /** Accept one JPEG/PNG image alongside the text (Gemini Nano multimodal input). */
  image?: boolean
  /** Input/output language for Gemini Nano (Chrome needs it declared up front). Default English. */
  lang?: Lang
}

const sdkMode: Record<RequestedMode, (typeof InferenceMode)[keyof typeof InferenceMode]> = {
  prefer_on_device: InferenceMode.PREFER_ON_DEVICE,
  only_on_device: InferenceMode.ONLY_ON_DEVICE,
  prefer_in_cloud: InferenceMode.PREFER_IN_CLOUD,
  only_in_cloud: InferenceMode.ONLY_IN_CLOUD,
}

const cache = new Map<string, GenerativeModel>()

export function getModel(spec: ModelSpec): GenerativeModel {
  const ai = getFirebaseAI()
  if (!ai) throw new Error('Firebase is not configured. Add the web config to .env (see .env.example).')
  const key = JSON.stringify(spec)
  const hit = cache.get(key)
  if (hit) return hit

  const onDeviceParams: OnDeviceParams = {
    createOptions: {
      ...createOptionsFor(spec.lang ?? 'en', spec.image),
      initialPrompts: [
        { role: 'system', content: [{ type: 'text', value: spec.systemInstruction }] },
        ...(spec.examples ?? []).flatMap((e) => [
          { role: 'user' as const, content: [{ type: 'text' as const, value: e.user }] },
          { role: 'assistant' as const, content: [{ type: 'text' as const, value: e.assistant }] },
        ]),
      ],
    },
    promptOptions: spec.schema ? { responseConstraint: spec.schema } : undefined,
  }

  const model = getGenerativeModel(ai, {
    mode: sdkMode[spec.mode],
    onDeviceParams,
    inCloudParams: {
      model: cloudModelName,
      systemInstruction: spec.examples?.length
        ? `${spec.systemInstruction}\n\nExamples:\n${spec.examples.map((e) => `${e.user}\n${e.assistant}`).join('\n\n')}`
        : spec.systemInstruction,
      generationConfig: {
        temperature: spec.temperature ?? 0.4,
        ...(spec.schema ? { responseMimeType: 'application/json', responseSchema: spec.schema } : {}),
      },
    },
  })
  cache.set(key, model)
  return model
}

function readSource(v: unknown): ActualSource {
  return v === 'on_device' || v === 'in_cloud' ? v : 'unknown'
}

export interface ImageInput {
  mimeType: 'image/jpeg' | 'image/png'
  /** base64, no data: prefix */
  data: string
}

export async function runInference(spec: ModelSpec, prompt: string, image?: ImageInput): Promise<InferenceResult> {
  const model = getModel(spec)
  const t0 = performance.now()
  const result = await model.generateContent(image ? [{ type: 'text', text: prompt }, { type: 'inlineData', inlineData: image }] : prompt)
  const durationMs = performance.now() - t0
  const response = result.response
  const modelVersion = (response as unknown as { modelVersion?: unknown }).modelVersion
  return {
    text: response.text(),
    requestedMode: spec.mode,
    actualSource: readSource(response.inferenceSource),
    durationMs,
    modelVersion: typeof modelVersion === 'string' ? modelVersion : undefined,
  }
}

/** Direct, read-only check of Chrome's Prompt API (no inference, no download). */
export async function getNanoAvailability(lang: Lang = 'en'): Promise<NanoAvailability> {
  const LM = (globalThis as unknown as { LanguageModel?: { availability(o: unknown): Promise<string> } })
    .LanguageModel
  if (!LM) return 'no-api'
  const a = await LM.availability(createOptionsFor(lang))
  return (['unavailable', 'downloadable', 'downloading', 'available'].includes(a) ? a : 'unavailable') as NanoAvailability
}

/**
 * Starts / waits for the Gemini Nano download via the SDK. Must be called from a user gesture.
 */
export async function initializeOnDevice(spec: ModelSpec, onProgress?: (fraction: number) => void): Promise<void> {
  await getModel(spec).initializeDeviceModel(onProgress)
}

const warmed = new Set<string>()
/**
 * Loads Gemini Nano into memory with one local request on fixed text, so the user's first
 * real request is not slowed by the cold start. ONLY_ON_DEVICE: never reaches the cloud.
 */
export async function warmUpOnDevice(spec: Omit<ModelSpec, 'mode'>): Promise<void> {
  const key = spec.lang ?? 'en'
  if (warmed.has(key)) return
  warmed.add(key)
  try {
    if ((await getNanoAvailability(spec.lang ?? 'en')) !== 'available') {
      warmed.delete(key)
      return
    }
    await runInference({ ...spec, mode: 'only_on_device' }, 'Words: "hello"')
  } catch {
    warmed.delete(key)
  }
}

/** Read-only check: can Gemini Nano take image input on this device? */
export async function getNanoImageAvailability(lang: Lang = 'en'): Promise<NanoAvailability> {
  const LM = (globalThis as unknown as { LanguageModel?: { availability(o: unknown): Promise<string> } }).LanguageModel
  if (!LM) return 'no-api'
  try {
    const a = await LM.availability(createOptionsFor(lang, true))
    return (['unavailable', 'downloadable', 'downloading', 'available'].includes(a) ? a : 'unavailable') as NanoAvailability
  } catch {
    return 'unavailable'
  }
}
