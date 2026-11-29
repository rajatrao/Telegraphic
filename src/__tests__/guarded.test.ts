import { beforeEach, describe, expect, it, vi } from 'vitest'

const sent: { mode: string; text: string }[] = []
vi.mock('../services/aiService', () => ({
  runInference: vi.fn(async (spec: { mode: string }, text: string) => {
    sent.push({ mode: spec.mode, text })
    return { text: '{"suggestions":[{"text":"Please call [PERSON_1] at [PHONE_1].","style":"natural"}]}', requestedMode: spec.mode, actualSource: 'in_cloud', durationMs: 5 }
  }),
}))
vi.mock('../services/firebase', () => ({ isFirebaseConfigured: true }))

import { executeGuarded, finishGuarded, logGuarded, prepareGuarded } from '../services/guardedAI'
import { DEFAULT_PRIVACY, getPrivacyEvents } from '../services/privacyService'
import { restore } from '../services/piiRedactionService'
import { validateSuggestions, validatePhraseBoard } from '../utils/validation'

const cloudOn = { ...DEFAULT_PRIVACY, allowCloudForSpeak: true, allowCloudForPrepare: true }
const SECRET_TEXT = 'Words: "call Sarah Johnson 512-555-0198"'
const spec = { systemInstruction: 'x' }

beforeEach(() => {
  sent.length = 0
})

describe('privacy-required cloud requests', () => {
  it('only the redacted text reaches the SDK when Nano is unavailable', async () => {
    const g = prepareGuarded('speak', SECRET_TEXT, cloudOn, 'unavailable', [])
    expect(g.route.mode).toBe('only_in_cloud')
    await executeGuarded(g, spec, true)
    expect(sent).toHaveLength(1)
    expect(sent[0].text).toBe('Words: "call [PERSON_1] [PHONE_1]"')
    expect(sent[0].text).not.toMatch(/Sarah|Johnson|0198/)
    finishGuarded(g)
    expect(g.redaction.mapping.size).toBe(0) // mapping cleared after the operation
  })

  it('refuses to send without approval', async () => {
    const g = prepareGuarded('speak', SECRET_TEXT, cloudOn, 'unavailable', [])
    await expect(executeGuarded(g, spec, false)).rejects.toThrow(/not approved/)
    expect(sent).toHaveLength(0)
  })

  it('missing cloud consent sends nothing', async () => {
    const g = prepareGuarded('speak', SECRET_TEXT, DEFAULT_PRIVACY, 'unavailable', [])
    expect(g.route.kind).toBe('blocked')
    await expect(executeGuarded(g, spec, true)).rejects.toThrow()
    expect(sent).toHaveLength(0)
  })

  it('sensitive text with Nano available is pinned to ONLY_ON_DEVICE (automatic fallback impossible)', async () => {
    const g = prepareGuarded('speak', SECRET_TEXT, cloudOn, 'available', [])
    await executeGuarded(g, spec, false)
    expect(sent[0].mode).toBe('only_on_device')
  })

  it('offline status does not change detection (runs locally)', () => {
    const g = prepareGuarded('prepare', 'doctor visit with Dr. Patel, call 512-555-0198', cloudOn, 'unavailable', [])
    expect(g.entities.map((e) => e.category).sort()).toEqual(['PERSON', 'PHONE'])
  })

  it('no PII leaks into logs or privacy diagnostics', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m))
    const g = prepareGuarded('speak', SECRET_TEXT, cloudOn, 'unavailable', [])
    const r = await executeGuarded(g, spec, true)
    const v = validateSuggestions(r.text, 'call [PERSON_1] [PHONE_1]')
    v.suggestions.forEach((s) => restore(s.text, g.redaction))
    logGuarded(g, { cloudAuthorized: true, restored: 2, cancelled: false, result: r })
    finishGuarded(g)
    const logged = JSON.stringify(spies.flatMap((s) => s.mock.calls)) + JSON.stringify(getPrivacyEvents())
    expect(logged).not.toMatch(/Sarah|Johnson|0198|555/)
    spies.forEach((s) => s.mockRestore())
  })
})

describe('response validation', () => {
  it('rejects malformed and empty responses', () => {
    expect(validateSuggestions('', 'coffee').ok).toBe(false)
    expect(validateSuggestions('not json at all', 'coffee').ok).toBe(false)
    expect(validateSuggestions('{"foo":1}', 'coffee').ok).toBe(false)
    expect(validatePhraseBoard('{"categories":"x"}', new Set()).ok).toBe(false)
  })
  it('accepts fenced JSON', () => {
    const v = validateSuggestions('```json\n{"suggestions":[{"text":"I want coffee.","style":"simple"}]}\n```', 'coffee')
    expect(v.suggestions.map((s) => s.text)).toEqual(['I want coffee.'])
  })
  it('rejects added emotions, dropped keywords, added numbers and advice', () => {
    const raw = JSON.stringify({
      suggestions: [
        { text: 'Sarah, I miss you so much. Please visit because I feel lonely.', style: 'natural' },
        { text: 'I want coffee tomorrow.', style: 'simple' },
        { text: 'Coffee with Sarah tomorrow at 3.', style: 'simple' },
        { text: 'Can Sarah come over for coffee tomorrow?', style: 'natural' },
      ],
    })
    const v = validateSuggestions(raw, 'coffee Sarah tomorrow')
    expect(v.suggestions.map((s) => s.text)).toEqual(['Can Sarah come over for coffee tomorrow?'])
    expect(v.rejected).toHaveLength(3)
    const adv = validateSuggestions('{"suggestions":[{"text":"For knee pain you should take 400 mg ibuprofen.","style":"simple"}]}', 'knee pain')
    expect(adv.ok).toBe(false)
  })
  it('rejects invented or dropped placeholders', () => {
    const v = validateSuggestions('{"suggestions":[{"text":"Call [PERSON_2] later.","style":"simple"},{"text":"Call later.","style":"simple"}]}', 'call [PERSON_1] later')
    expect(v.ok).toBe(false)
  })
  it('phrase boards drop advice and unknown placeholders', () => {
    const raw = JSON.stringify({
      title: 'Doctor',
      categories: [
        { title: 'Questions', phrases: ['Could you explain that again?', 'You should take 2 tablets daily.'] },
        { title: 'People', phrases: ['Please call [PERSON_7].', 'Please speak slowly.'] },
      ],
    })
    const v = validatePhraseBoard(raw, new Set(['[PERSON_1]']))
    expect(v.ok).toBe(true)
    expect(v.dropped).toBe(2)
    expect(v.board?.categories.flatMap((c) => c.phrases)).toEqual(['Could you explain that again?', 'Please speak slowly.'])
  })
})

import { validateWordCandidates } from '../utils/validation'
import { buildReplyPrompt, parseReplyPrompt } from '../utils/promptBuilder'

describe('word-finding helper validation', () => {
  it('keeps short candidate words and drops sentences, junk and unknown placeholders', () => {
    const v = validateWordCandidates(JSON.stringify({ words: ['cup', 'Mug.', 'cup', 'a thing you drink coffee from', '[PERSON_3]', 'glass'] }), new Set())
    expect(v.words).toEqual(['cup', 'Mug', 'glass'])
  })
  it('rejects malformed output', () => expect(validateWordCandidates('nope', new Set()).ok).toBe(false))
})

describe('listen and reply validation', () => {
  const heard = 'Would you like to come over for dinner on Sunday?'
  it('requires the user words but allows words and numbers from what was heard', () => {
    const raw = JSON.stringify({ suggestions: [
      { text: 'Yes, Sunday dinner sounds good.', style: 'natural' },
      { text: 'No, thank you.', style: 'simple' },
      { text: 'Yes, at 7 on Sunday.', style: 'simple' },
    ] })
    const v = validateSuggestions(raw, 'yes', heard)
    expect(v.suggestions.map((s) => s.text)).toEqual(['Yes, Sunday dinner sounds good.'])
  })
  it('round-trips the reply prompt, including after redaction', () => {
    const p = buildReplyPrompt('Can I call your son Mark later?', 'no tomorrow')
    expect(parseReplyPrompt(p)).toEqual({ heard: 'Can I call your son Mark later?', myWords: 'no tomorrow' })
    const g = prepareGuarded('speak', p, cloudOn, 'unavailable', [])
    expect(g.route.mode).toBe('only_in_cloud')
    expect(parseReplyPrompt(g.redaction.redactedText)).toEqual({ heard: 'Can I call your son [PERSON_1] later?', myWords: 'no tomorrow' })
    finishGuarded(g)
  })
})
