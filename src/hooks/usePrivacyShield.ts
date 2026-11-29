import { useCallback, useRef, useState } from 'react'
import { useAppState } from './useAppState'
import { detectPii } from '../services/piiDetectionService'
import { clearMapping, redact } from '../services/piiRedactionService'
import { recordPrivacyEvent } from '../services/privacyService'
import { knownNames } from '../services/profileService'
import type { PiiEntity, RedactionResult } from '../types/pii'

export interface ShieldView {
  entities: PiiEntity[]
  redactedText: string
  mapping: { placeholder: string; value: string }[]
}

/** Interactive local check used by the Privacy Shield screen and the diagnostics test. */
export function usePrivacyShield() {
  const { privacy, profile, display } = useAppState()
  const [result, setResult] = useState<ShieldView | null>(null)
  const last = useRef<RedactionResult | null>(null)

  const check = useCallback(
    (text: string) => {
      clearMapping(last.current)
      const entities = detectPii(text, { enabled: privacy.enabledCategories, knownNames: knownNames(profile), customTerms: privacy.customTerms, lang: display.language })
      const r = redact(text, entities)
      last.current = r
      setResult({ entities, redactedText: r.redactedText, mapping: Array.from(r.mapping, ([placeholder, value]) => ({ placeholder, value })) })
      recordPrivacyEvent({
        operation: 'diagnostic',
        detectionRan: true,
        entityCount: entities.length,
        categories: Array.from(new Set(entities.map((e) => e.category))),
        redactedCount: r.mapping.size,
        cloudAuthorized: false,
        placeholdersRestored: 0,
        cancelled: false,
        route: 'blocked',
      })
      return r
    },
    [privacy, profile, display.language],
  )

  const clear = useCallback(() => {
    clearMapping(last.current)
    last.current = null
    setResult(null)
  }, [])

  return { check, clear, result }
}
