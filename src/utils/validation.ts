import { findPlaceholders } from './placeholderUtils'

export type SuggestionStyle = 'natural' | 'simple' | 'conversational'

export interface RawSuggestion {
  text: string
  style: SuggestionStyle
}

export interface Rejected {
  text: string
  reasons: string[]
}

export interface ValidationOutcome {
  ok: boolean
  suggestions: RawSuggestion[]
  rejected: Rejected[]
  error?: string
}

// English and Spanish function words (accents removed, see words()).
const STOPWORDS = new Set(
  (
    'a an the and or but to of in on at for with from by is am are was be i me my we you it this that please some ' +
    'el la los las un una unos unas y o pero de del al en con por para es soy estoy son esta este eso mi mis tu tus yo me te se que lo le les nos favor muy'
  ).split(' '),
)

/** Emotion words the model must not add unless the user typed them. */
const EMOTIONS = [
  'lonely', 'miss', 'love', 'sad', 'scared', 'afraid', 'angry', 'upset', 'depressed', 'happy', 'excited',
  'worried', 'anxious', 'hate', 'sorry', 'frustrated', 'nervous', 'grateful', 'thrilled', 'desperate',
  // Spanish (accents removed)
  'triste', 'feliz', 'extrano', 'extrana', 'quiero mucho', 'amo', 'asustad', 'enojad', 'enfadad', 'preocupad',
  'ansios', 'deprimid', 'emocionad', 'nervios', 'frustrad', 'agradecid', 'odio', 'lo siento', 'desesperad',
]
const COMMITMENTS = /\b(promise|guarantee|i swear|i will pay|i owe|prometo|te lo prometo|garantizo|lo juro|te debo|le debo)\b/i
const MEDICAL_ADVICE =
  /\b(you should take|should take|take \d+|\d+\s?mg\b|dosage|dose of|prescrib|diagnos|stop taking|increase your|deberias tomar|debes tomar|debe tomar|toma \d+|dosis|receta|deja de tomar|aumenta la)/i

/** Lower-case, accents removed (café = cafe), placeholders dropped. */
function fold(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
}

function words(s: string): string[] {
  return fold(s.replace(/\[[A-Z_]+_\d+\]/gi, ' ')).match(/[\p{L}\p{N}']+/gu) ?? []
}

/** Very small stemmer: coffee/coffees, walk/walking, doctor/doctor's, cansado/cansada/cansados. */
function stem(w: string): string {
  return w.replace(/'s$/, '').replace(/(ing|ed|es|s)$/, '').replace(/([^aeiou]{1,2})[oa]$/, '$1') || w
}

export function keywordsOf(input: string): string[] {
  return Array.from(new Set(words(input).filter((w) => !STOPWORDS.has(w) && w.length >= 2)))
}

function containsKeyword(sentenceWords: string[], kw: string): boolean {
  const k = stem(kw)
  return sentenceWords.some(
    (w) => w === kw || stem(w) === k || (k.length >= 4 && w.startsWith(k)) || (kw.length >= 6 && w.length >= 5 && w.slice(0, 5) === kw.slice(0, 5)),
  )
}

/** Strips ```json fences and parses. Returns null when not valid JSON. */
export function parseJsonLoose(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  try {
    return JSON.parse(t)
  } catch {
    const m = t.match(/\{[\s\S]*\}/)
    if (!m) return null
    try {
      return JSON.parse(m[0])
    } catch {
      return null
    }
  }
}

/**
 * Validates Speak suggestions against the user's own words.
 * `input` is exactly what the model saw (it may contain placeholders).
 */
/**
 * @param input   the user's own words: every keyword and placeholder in it must survive.
 * @param context optional text the user is replying to: its words, numbers and placeholders
 *                may appear in a suggestion, but are not required.
 */
export function validateSuggestions(rawText: string, input: string, context = ''): ValidationOutcome {
  if (!rawText.trim()) return { ok: false, suggestions: [], rejected: [], error: 'The model returned an empty response.' }
  const parsed = parseJsonLoose(rawText) as { suggestions?: unknown } | null
  if (!parsed || !Array.isArray(parsed.suggestions)) {
    return { ok: false, suggestions: [], rejected: [], error: 'The model response was not the expected JSON.' }
  }

  const kws = keywordsOf(input)
  const both = `${input} ${context}`
  const inputWords = new Set(words(both))
  const inputPh = new Set(findPlaceholders(input))
  const allowedPh = new Set(findPlaceholders(both))
  const inputNums = new Set(both.match(/\d+/g) ?? [])
  const seen = new Set<string>()
  const suggestions: RawSuggestion[] = []
  const rejected: Rejected[] = []

  for (const item of parsed.suggestions.slice(0, 6)) {
    const text = typeof (item as RawSuggestion)?.text === 'string' ? (item as RawSuggestion).text.trim() : ''
    const styleRaw = (item as RawSuggestion)?.style
    const style: SuggestionStyle = styleRaw === 'simple' || styleRaw === 'conversational' ? styleRaw : 'natural'
    const reasons: string[] = []
    if (!text) reasons.push('empty')
    if (text.length > 220) reasons.push('too long')
    const sw = words(text)
    const missing = kws.filter((k) => !containsKeyword(sw, k))
    if (missing.length) reasons.push(`dropped your word${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}`)
    const outPh = findPlaceholders(text)
    const unexpected = outPh.filter((p) => !allowedPh.has(p))
    if (unexpected.length) reasons.push('invented a hidden name')
    const droppedPh = Array.from(inputPh).filter((p) => !outPh.includes(p))
    if (droppedPh.length) reasons.push('dropped a hidden name')
    const swNoIdioms = words(text.replace(/happy birthday|happy new year|miss(ed)? (the|a|my) (bus|train|call|appointment)|feliz cumplea[nñ]os|feliz navidad|feliz a[nñ]o|solo (un|una|quiero|necesito)/gi, ' '))
    const swText = ` ${swNoIdioms.join(' ')} `
    const inText = ` ${Array.from(inputWords).join(' ')} `
    const has = (txt: string, e: string) => (e.includes(' ') ? txt.includes(` ${e} `) : txt.split(' ').some((w) => w === e || (w.length > 3 && w.startsWith(e))))
    const addedEmotion = EMOTIONS.filter((e) => has(swText, e) && !has(inText, e))
    if (addedEmotion.length) reasons.push(`added a feeling (${addedEmotion.join(', ')})`)
    if (COMMITMENTS.test(text) && !COMMITMENTS.test(both)) reasons.push('added a promise')
    if (MEDICAL_ADVICE.test(text) && !MEDICAL_ADVICE.test(both)) reasons.push('added medical advice')
    const addedNums = (text.match(/\d+/g) ?? []).filter((n) => !inputNums.has(n))
    if (addedNums.length) reasons.push('added a number or time')
    const key = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    if (text && seen.has(key)) reasons.push('duplicate')
    seen.add(key)

    if (reasons.length) rejected.push({ text, reasons })
    else suggestions.push({ text, style })
  }

  return suggestions.length
    ? { ok: true, suggestions: suggestions.slice(0, 3), rejected }
    : { ok: false, suggestions: [], rejected, error: 'None of the suggestions kept your meaning, so they were not shown.' }
}

// ---------- Phrase boards (Prepare) ----------

export interface BoardDraft {
  title: string
  categories: { title: string; phrases: string[] }[]
}

const BOARD_FORBIDDEN = /\b(you should take|take \d+|\d+\s?mg\b|dosage|you have (?:a|an)\b|diagnos(?:is|ed) with|i am allergic to|i take [a-z]+(?:in|ol|ide|ine)\b)/i

export function validatePhraseBoard(rawText: string, allowedPlaceholders: Set<string>): { ok: boolean; board?: BoardDraft; dropped: number; error?: string } {
  const parsed = parseJsonLoose(rawText) as { title?: unknown; categories?: unknown } | null
  if (!parsed || !Array.isArray(parsed.categories)) return { ok: false, dropped: 0, error: 'The response was not a valid phrase board.' }
  let dropped = 0
  const categories: BoardDraft['categories'] = []
  for (const c of parsed.categories.slice(0, 8) as { title?: unknown; phrases?: unknown }[]) {
    const title = typeof c?.title === 'string' ? c.title.trim().slice(0, 40) : ''
    if (!title || !Array.isArray(c.phrases)) {
      dropped++
      continue
    }
    const phrases: string[] = []
    for (const p of c.phrases.slice(0, 10)) {
      const t = typeof p === 'string' ? p.trim() : ''
      const badPh = findPlaceholders(t).some((x) => !allowedPlaceholders.has(x))
      if (!t || t.length > 140 || BOARD_FORBIDDEN.test(t) || badPh || phrases.includes(t)) {
        dropped++
        continue
      }
      phrases.push(t)
    }
    if (phrases.length) categories.push({ title, phrases })
  }
  if (categories.length < 2) return { ok: false, dropped, error: 'The phrase board did not have enough usable phrases.' }
  const title = typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim().slice(0, 60) : 'Phrase board'
  if (findPlaceholders(title).some((x) => !allowedPlaceholders.has(x))) return { ok: false, dropped, error: 'The title contained an unexpected placeholder.' }
  return { ok: true, board: { title, categories }, dropped }
}

// ---------- Personalization suggestions ----------

export interface ProfileSuggestions {
  vocabulary: string[]
  phrases: string[]
  style?: 'natural' | 'simple' | 'short'
}

export function validateProfileSuggestions(rawText: string): { ok: boolean; value?: ProfileSuggestions; error?: string } {
  const p = parseJsonLoose(rawText) as Partial<Record<'vocabulary' | 'phrases' | 'style', unknown>> | null
  if (!p) return { ok: false, error: 'The response was not valid JSON.' }
  const strs = (v: unknown, max: number, maxLen: number) =>
    Array.isArray(v) ? Array.from(new Set(v.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter((x) => x && x.length <= maxLen))).slice(0, max) : []
  const vocabulary = strs(p.vocabulary, 8, 30).filter((w) => !findPlaceholders(w).length)
  const phrases = strs(p.phrases, 5, 120).filter((t) => !MEDICAL_ADVICE.test(t) && !COMMITMENTS.test(t))
  const style = p.style === 'natural' || p.style === 'simple' || p.style === 'short' ? p.style : undefined
  if (!vocabulary.length && !phrases.length && !style) return { ok: false, error: 'No usable suggestions came back.' }
  return { ok: true, value: { vocabulary, phrases, style } }
}

// ---------- Word-finding helper ----------

export function validateWordCandidates(rawText: string, allowedPlaceholders: Set<string>): { ok: boolean; words: string[]; error?: string } {
  const p = parseJsonLoose(rawText) as { words?: unknown } | null
  if (!p || !Array.isArray(p.words)) return { ok: false, words: [], error: 'The response was not the expected JSON.' }
  const seen = new Set<string>()
  const out: string[] = []
  for (const w of p.words.slice(0, 10)) {
    if (typeof w !== 'string') continue
    const t = w.trim().replace(/[.!?,;:]+$/, '')
    const n = t.split(/\s+/).length
    if (!t || n > 3 || t.length > 32 || !/^[\p{L}\p{N}' \-[\]_]+$/u.test(t)) continue
    if (findPlaceholders(t).some((x) => !allowedPlaceholders.has(x))) continue
    const k = t.toLowerCase()
    if (seen.has(k)) continue
    seen.add(k)
    out.push(t)
  }
  return out.length ? { ok: true, words: out.slice(0, 6) } : { ok: false, words: [], error: 'No usable words came back. Try describing it another way.' }
}
