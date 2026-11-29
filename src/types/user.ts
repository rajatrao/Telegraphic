export interface Person {
  id: string
  name: string
  relation?: string
}

export interface SavedSentence {
  id: string
  text: string
  createdAt: number
}

export type StylePreference = 'natural' | 'simple' | 'short'

export interface Profile {
  people: Person[]
  places: string[]
  style: StylePreference
  preferredPhrases: string[]
  vocabulary: string[]
  savedSentences: SavedSentence[]
  updatedAt: number
}

export interface DisplaySettings {
  textScale: number // 1 = 100%
  speechRate: number // 0.5 – 1.5
  voiceURI: string | null
  debounceMs: number
  autoSuggest: boolean
  highContrast: boolean
  /** App and AI language. */
  language: 'en' | 'es'
}

export const EMPTY_PROFILE: Profile = {
  people: [],
  places: [],
  style: 'natural',
  preferredPhrases: [],
  vocabulary: [],
  savedSentences: [],
  updatedAt: 0,
}

export const DEFAULT_DISPLAY: DisplaySettings = {
  textScale: 1.15,
  speechRate: 0.9,
  voiceURI: null,
  debounceMs: 700,
  autoSuggest: true,
  highContrast: false,
  language: 'en',
}
