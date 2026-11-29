export interface PhraseCategory {
  id: string
  title: string
  phrases: string[]
}

export type SyncState = 'local-only' | 'pending' | 'synced' | 'error'

export interface PhraseBoard {
  id: string
  title: string
  scenario: string
  categories: PhraseCategory[]
  approved: boolean
  createdAt: number
  updatedAt: number
  /** Set only after the IndexedDB write succeeded. */
  savedLocallyAt?: number
  syncState: SyncState
  lastSyncedAt?: number
  /** Where the draft was generated, from SDK metadata. */
  generatedBy?: { source: string; durationMs: number; model?: string }
}
