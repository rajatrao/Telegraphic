import nlp from 'compromise'
import type { DetectionMethod, PiiCategory, PiiEntity } from '../types/pii'

/**
 * Local PII detection. Runs entirely in the browser, offline, with no network calls.
 *
 * Layers:
 *  1. Deterministic patterns for structured identifiers (email, phone, IDs, cards, dates of birth, street addresses).
 *  2. Local named-entity recognition (compromise, a lexicon + rule based NLP library) for person names and places.
 *  3. The user's own vocabulary (people saved in My Words) and custom sensitive terms.
 *  4. Light heuristics (honorifics such as "Dr. Patel").
 *
 * This is best-effort. It WILL miss some names (for example uncommon lowercase names) and will
 * sometimes flag ordinary words. See docs/PII_REDACTION.md.
 */

export interface DetectionOptions {
  enabled: Record<PiiCategory, boolean>
  /** Names the user saved in My Words. */
  knownNames?: string[]
  customTerms?: string[]
}

interface Candidate extends PiiEntity {
  priority: number
}

const PRIORITY: Record<DetectionMethod, number> = { pattern: 4, custom: 3, vocabulary: 3, heuristic: 2, nlp: 1 }

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function luhnValid(digits: string): boolean {
  let sum = 0
  let dbl = false
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48
    if (dbl) {
      d *= 2
      if (d > 9) d -= 9
    }
    sum += d
    dbl = !dbl
  }
  return digits.length >= 13 && sum % 10 === 0
}

const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const DATE = `(?:\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}|\\d{4}-\\d{2}-\\d{2}|${MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}\\.?,?\\s+\\d{4})`
const STREET_SUFFIX =
  '(?:street|st|avenue|ave|road|rd|lane|ln|drive|dr|boulevard|blvd|court|ct|way|place|pl|terrace|ter|circle|cir|highway|hwy|parkway|pkwy)'

interface PatternDef {
  category: PiiCategory
  re: RegExp
  /** Which capture group holds the sensitive value (default: whole match). */
  group?: number
  validate?: (value: string) => boolean
}

const PATTERNS: PatternDef[] = [
  { category: 'EMAIL', re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
  // Government IDs: US SSN shape, or a value after an ID keyword.
  { category: 'GOV_ID', re: /\b\d{3}-\d{2}-\d{4}\b/g },
  {
    category: 'GOV_ID',
    re: /\b(?:ssn|social security(?: number)?|passport|driver'?s? licen[cs]e|licen[cs]e|national id|id number|nhs number|tax id|tin)\s*(?:number|no\.?|#)?\s*(?:is|:)?\s*([A-Z0-9][A-Z0-9 -]{4,18}[A-Z0-9])\b/gi,
    group: 1,
    validate: (v) => /\d/.test(v),
  },
  // Medical identifiers after a keyword.
  {
    category: 'MEDICAL_ID',
    re: /\b(?:mrn|medical record(?: number)?|patient id|member id|insurance(?: id| number)?|policy(?: number)?|health card)\s*(?:number|no\.?|#)?\s*(?:is|:)?\s*([A-Z0-9][A-Z0-9-]{3,18})\b/gi,
    group: 1,
    validate: (v) => /\d/.test(v),
  },
  // Card numbers (Luhn-checked) and IBAN.
  {
    category: 'FINANCIAL',
    re: /\b(?:\d[ -]?){12,18}\d\b/g,
    validate: (v) => luhnValid(v.replace(/\D/g, '')),
  },
  { category: 'FINANCIAL', re: /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,3})?\b/g },
  {
    category: 'FINANCIAL',
    re: /\b(?:account|acct|routing|sort code)\s*(?:number|no\.?|#)?\s*(?:is|:)?\s*(\d[\d -]{4,20}\d)\b/gi,
    group: 1,
  },
  // Dates of birth: a date that follows a birth keyword.
  {
    category: 'DOB',
    re: new RegExp(`\\b(?:born(?: on)?|dob|d\\.o\\.b\\.?|date of birth|birthday(?: is)?)\\s*(?:is|:)?\\s*(${DATE})`, 'gi'),
    group: 1,
  },
  // Phone numbers: NANP and international forms.
  { category: 'PHONE', re: /(?:\+1[\s.-]?)?(?:\(\d{3}\)\s?|\b\d{3}[\s.-])\d{3}[\s.-]\d{4}\b/g },
  { category: 'PHONE', re: /\+\d{1,3}(?:[\s.-]?\d{2,5}){2,5}\b/g },
  { category: 'PHONE', re: /\b\d{10}\b/g },
  // Street addresses: number + 1-4 words + street suffix, optional unit, city, state, zip.
  {
    category: 'ADDRESS',
    re: new RegExp(
      `\\b\\d{1,6}\\s+(?:[A-Za-z0-9'.]+\\s+){0,4}${STREET_SUFFIX}\\b\\.?(?:\\s*,?\\s*(?:apt|apartment|suite|ste|unit|#)\\s*[A-Za-z0-9-]+)?(?:\\s*,\\s*[A-Za-z .]+)?(?:\\s*,?\\s*[A-Z]{2})?(?:\\s+\\d{5}(?:-\\d{4})?)?`,
      'gi',
    ),
  },
  { category: 'ADDRESS', re: /\b(?:p\.?\s?o\.?\s*box)\s*\d+\b/gi },
]

const HONORIFIC_RE = /\b(?:Dr|Mr|Mrs|Ms|Mx|Prof|Nurse|Doctor)\.?\s+[A-Z][a-z'-]+(?:\s+[A-Z][a-z'-]+)?/g

/** Words compromise sometimes tags as names but that should not be redacted here. */
const NAME_STOPLIST = new Set(['mom', 'dad', 'mum', 'grandma', 'grandpa', 'doctor', 'nurse', 'god', 'today', 'tomorrow'])

function patternCandidates(text: string, enabled: Record<PiiCategory, boolean>): Candidate[] {
  const out: Candidate[] = []
  for (const p of PATTERNS) {
    if (!enabled[p.category]) continue
    p.re.lastIndex = 0
    for (const m of text.matchAll(p.re)) {
      const full = m[0]
      const value = p.group ? m[p.group] : full
      if (!value) continue
      if (p.validate && !p.validate(value)) continue
      const offsetInMatch = p.group ? full.indexOf(value) : 0
      const start = (m.index ?? 0) + offsetInMatch
      out.push({ category: p.category, start, end: start + value.length, value, method: 'pattern', priority: PRIORITY.pattern })
    }
  }
  return out
}

function nlpCandidates(text: string, enabled: Record<PiiCategory, boolean>): Candidate[] {
  const out: Candidate[] = []
  if (!enabled.PERSON && !enabled.LOCATION && !enabled.ADDRESS) return out
  const doc = nlp(text)
  type OffsetJson = { text: string; offset: { start: number; length: number } }
  if (enabled.PERSON) {
    for (const p of doc.people().json({ offset: true }) as OffsetJson[]) {
      const value = text.slice(p.offset.start, p.offset.start + p.offset.length).replace(/[.,!?;:]+$/, '')
      if (!value || NAME_STOPLIST.has(value.toLowerCase())) continue
      out.push({ category: 'PERSON', start: p.offset.start, end: p.offset.start + value.length, value, method: 'nlp', priority: PRIORITY.nlp })
    }
  }
  for (const p of doc.places().json({ offset: true }) as OffsetJson[]) {
    const value = text.slice(p.offset.start, p.offset.start + p.offset.length).replace(/[.,!?;:]+$/, '')
    if (!value) continue
    const category: PiiCategory = /\d/.test(value) ? 'ADDRESS' : 'LOCATION'
    if (!enabled[category]) continue
    out.push({ category, start: p.offset.start, end: p.offset.start + value.length, value, method: 'nlp', priority: PRIORITY.nlp })
  }
  return out
}

function termCandidates(text: string, terms: string[], category: PiiCategory, method: DetectionMethod): Candidate[] {
  const out: Candidate[] = []
  const uniq = Array.from(new Set(terms.map((t) => t.trim()).filter((t) => t.length >= 2)))
  for (const term of uniq) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(term)}(?![\\p{L}\\p{N}])`, 'giu')
    for (const m of text.matchAll(re)) {
      const start = m.index ?? 0
      out.push({ category, start, end: start + m[0].length, value: m[0], method, priority: PRIORITY[method] })
    }
  }
  return out
}

/** A capitalised word right after a relationship word is almost always a name: "your son Mark". */
const RELATION_NAME_RE =
  /\b(?:son|daughter|wife|husband|mother|father|mom|mum|dad|brother|sister|friend|neighbou?r|nurse|doctor|boss|grandson|granddaughter|grandma|grandpa|aunt|uncle|cousin|partner|carer|caregiver|therapist)\s+([A-Z][a-z'-]+(?:\s+[A-Z][a-z'-]+)?)/g

function heuristicCandidates(text: string, enabled: Record<PiiCategory, boolean>): Candidate[] {
  if (!enabled.PERSON) return []
  const honorific = Array.from(text.matchAll(HONORIFIC_RE), (m) => {
    const start = m.index ?? 0
    return { category: 'PERSON' as const, start, end: start + m[0].length, value: m[0], method: 'heuristic' as const, priority: PRIORITY.heuristic }
  })
  const related = Array.from(text.matchAll(RELATION_NAME_RE), (m) => {
    const start = (m.index ?? 0) + m[0].length - m[1].length
    return { category: 'PERSON' as const, start, end: start + m[1].length, value: m[1], method: 'heuristic' as const, priority: PRIORITY.heuristic }
  })
  return [...honorific, ...related]
}

/** Same-category spans that overlap are merged into their union, so a saved first name
 * ("Sarah") can never leave the rest of a detected full name ("Johnson") unredacted. */
function mergeSameCategory(text: string, cands: Candidate[]): Candidate[] {
  const out: Candidate[] = []
  for (const c of [...cands].sort((a, b) => a.start - b.start)) {
    const prev = out.find((o) => o.category === c.category && c.start < o.end && o.start < c.end)
    if (prev) {
      prev.start = Math.min(prev.start, c.start)
      prev.end = Math.max(prev.end, c.end)
      prev.value = text.slice(prev.start, prev.end)
      prev.priority = Math.max(prev.priority, c.priority)
    } else out.push({ ...c })
  }
  return out
}

/** Keep non-overlapping spans: higher priority wins, then longer span. */
function resolveOverlaps(cands: Candidate[]): PiiEntity[] {
  const sorted = [...cands].sort((a, b) => b.priority - a.priority || b.end - b.start - (a.end - a.start) || a.start - b.start)
  const kept: Candidate[] = []
  for (const c of sorted) {
    if (kept.some((k) => c.start < k.end && k.start < c.end)) continue
    kept.push(c)
  }
  return kept
    .sort((a, b) => a.start - b.start)
    .map(({ priority: _p, ...e }) => e)
}

export function detectPii(text: string, opts: DetectionOptions): PiiEntity[] {
  if (!text.trim()) return []
  const cands: Candidate[] = [
    ...patternCandidates(text, opts.enabled),
    ...(opts.enabled.PERSON ? termCandidates(text, opts.knownNames ?? [], 'PERSON', 'vocabulary') : []),
    ...(opts.enabled.CUSTOM ? termCandidates(text, opts.customTerms ?? [], 'CUSTOM', 'custom') : []),
    ...heuristicCandidates(text, opts.enabled),
    ...nlpCandidates(text, opts.enabled),
  ]
  return resolveOverlaps(mergeSameCategory(text, cands))
}

export function summarize(entities: PiiEntity[]): { count: number; categories: PiiCategory[] } {
  return { count: entities.length, categories: Array.from(new Set(entities.map((e) => e.category))) }
}
