import type { PiiCategory, PiiEntity, RedactionResult, RestorationResult } from '../types/pii'
import { findPlaceholders, makePlaceholder, nextFreeIndex } from '../utils/placeholderUtils'

/**
 * Replaces detected values with typed placeholders, keeps the mapping in memory,
 * and restores only placeholders it issued.
 *
 * Collision handling: placeholder-shaped text the user typed themselves (e.g. "[PERSON_1]")
 * is recorded as pre-existing and never reused, so restoration can't swap a real value into it.
 * The same value always maps to the same placeholder within one operation.
 */
export function redact(text: string, entities: PiiEntity[]): RedactionResult {
  const preexisting = new Set(findPlaceholders(text))
  const taken = new Set(preexisting)
  const mapping = new Map<string, string>()
  const byValue = new Map<string, string>()
  const counters = new Map<PiiCategory, number>()

  let out = ''
  let cursor = 0
  for (const e of [...entities].sort((a, b) => a.start - b.start)) {
    if (e.start < cursor) continue // defensive: overlapping spans
    const key = `${e.category}\u0000${e.value.toLowerCase()}`
    let ph = byValue.get(key)
    if (!ph) {
      const n = nextFreeIndex(e.category, (counters.get(e.category) ?? 0) + 1, taken)
      counters.set(e.category, n)
      ph = makePlaceholder(e.category, n)
      taken.add(ph)
      byValue.set(key, ph)
      mapping.set(ph, e.value)
    }
    out += text.slice(cursor, e.start) + ph
    cursor = e.end
  }
  out += text.slice(cursor)
  return { redactedText: out, mapping, preexistingTokens: preexisting, entities }
}

/**
 * Restores placeholders in an AI response.
 * Rejects the whole response if it contains any placeholder we did not issue
 * (and that was not already in the user's own text).
 */
export function restore(responseText: string, redaction: Pick<RedactionResult, 'mapping' | 'preexistingTokens'>): RestorationResult {
  const found = findPlaceholders(responseText)
  const unknown = Array.from(new Set(found.filter((p) => !redaction.mapping.has(p) && !redaction.preexistingTokens.has(p))))
  if (unknown.length) {
    return { ok: false, text: '', restoredCount: 0, unknownPlaceholders: unknown, error: 'Response contained placeholders that were never issued.' }
  }
  let restoredCount = 0
  const text = responseText.replace(/\[[A-Z]+(?:_[A-Z]+)*_\d+\]/g, (ph) => {
    const v = redaction.mapping.get(ph)
    if (v === undefined) return ph // pre-existing user text, left as typed
    restoredCount++
    return v
  })
  return { ok: true, text, restoredCount, unknownPlaceholders: [] }
}

/** Placeholders that the input had but the output dropped. Used by validation. */
export function missingPlaceholders(responseText: string, mapping: Map<string, string>): string[] {
  const present = new Set(findPlaceholders(responseText))
  return Array.from(mapping.keys()).filter((p) => !present.has(p))
}

/** Explicitly drop a mapping when an operation ends. */
export function clearMapping(r: { mapping: Map<string, string> } | null | undefined): void {
  r?.mapping.clear()
}
