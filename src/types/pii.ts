export const PII_CATEGORIES = [
  'PERSON',
  'PHONE',
  'EMAIL',
  'ADDRESS',
  'LOCATION',
  'DOB',
  'GOV_ID',
  'FINANCIAL',
  'MEDICAL_ID',
  'CUSTOM',
] as const

export type PiiCategory = (typeof PII_CATEGORIES)[number]

/** How an entity was found. All methods run locally in the browser. */
export type DetectionMethod = 'pattern' | 'nlp' | 'vocabulary' | 'heuristic' | 'custom'

export interface PiiEntity {
  category: PiiCategory
  start: number
  end: number
  /** The sensitive value. Never logged, never sent to the cloud, never shown in diagnostics. */
  value: string
  method: DetectionMethod
}

export interface RedactionResult {
  redactedText: string
  /** placeholder -> original value. In memory only. */
  mapping: Map<string, string>
  /** Placeholder-shaped strings that were already in the user's own text. */
  preexistingTokens: Set<string>
  entities: PiiEntity[]
}

export interface RestorationResult {
  ok: boolean
  text: string
  restoredCount: number
  unknownPlaceholders: string[]
  error?: string
}

export const CATEGORY_LABELS: Record<PiiCategory, string> = {
  PERSON: 'Person names',
  PHONE: 'Phone numbers',
  EMAIL: 'Email addresses',
  ADDRESS: 'Street addresses',
  LOCATION: 'Cities and places',
  DOB: 'Dates of birth',
  GOV_ID: 'Government IDs',
  FINANCIAL: 'Card and bank numbers',
  MEDICAL_ID: 'Medical record numbers',
  CUSTOM: 'My custom words',
}
