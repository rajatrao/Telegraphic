/** Mirrors the SDK's InferenceMode values (firebase/ai). */
export type RequestedMode = 'prefer_on_device' | 'only_on_device' | 'prefer_in_cloud' | 'only_in_cloud'

/**
 * Where inference actually ran, as reported by the SDK on the response
 * (`response.inferenceSource`). `unknown` means the SDK did not report it.
 */
export type ActualSource = 'on_device' | 'in_cloud' | 'unknown'

export interface InferenceResult {
  text: string
  requestedMode: RequestedMode
  actualSource: ActualSource
  /** Measured with performance.now() around the SDK call, in ms. */
  durationMs: number
  /** Present only when the cloud response carries `modelVersion`. On-device responses do not. */
  modelVersion?: string
}

export type NanoAvailability = 'unavailable' | 'downloadable' | 'downloading' | 'available' | 'no-api'
