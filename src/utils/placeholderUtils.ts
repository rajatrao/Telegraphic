import type { PiiCategory } from '../types/pii'

/** Matches typed placeholders such as [PERSON_1] or [PHONE_12]. */
export const PLACEHOLDER_RE = /\[([A-Z]+(?:_[A-Z]+)*)_(\d+)\]/g

export function findPlaceholders(text: string): string[] {
  return Array.from(text.matchAll(PLACEHOLDER_RE), (m) => m[0])
}

export function makePlaceholder(category: PiiCategory, n: number): string {
  return `[${category}_${n}]`
}

/** Next unused index for a category, skipping anything already present in `taken`. */
export function nextFreeIndex(category: PiiCategory, start: number, taken: Set<string>): number {
  let n = start
  while (taken.has(makePlaceholder(category, n))) n++
  return n
}
