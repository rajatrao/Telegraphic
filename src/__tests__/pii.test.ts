import { describe, expect, it } from 'vitest'
import { detectPii } from '../services/piiDetectionService'
import { redact, restore } from '../services/piiRedactionService'
import { DEFAULT_PRIVACY, decideRoute } from '../services/privacyService'

const all = DEFAULT_PRIVACY.enabledCategories
const cats = (t: string, extra = {}) => detectPii(t, { enabled: all, ...extra }).map((e) => e.category)

describe('detection', () => {
  it('phone numbers', () => {
    expect(cats('call me at 512-555-0198')).toContain('PHONE')
    expect(cats('my number is (512) 555-0198')).toContain('PHONE')
    expect(cats('ring +44 20 7946 0958 please')).toContain('PHONE')
  })
  it('emails', () => expect(cats('write to jane.doe@example.com')).toEqual(['EMAIL']))
  it('street addresses', () => {
    expect(cats('I live at 42 Elm Street, Springfield')).toContain('ADDRESS')
    expect(cats('send it to 1600 Pennsylvania Ave NW')).toContain('ADDRESS')
  })
  it('person names via local NER, vocabulary and honorifics', () => {
    expect(cats('coffee Sarah tomorrow')).toEqual(['PERSON'])
    expect(cats('priya doctor knee', { knownNames: ['Priya'] })).toEqual(['PERSON'])
    expect(cats('appointment with Dr. Patel')).toEqual(['PERSON'])
    expect(cats('Can I call your son Mark later?')).toEqual(['PERSON'])
  })
  it('identifiers', () => {
    expect(cats('ssn 123-45-6789')).toContain('GOV_ID')
    expect(cats('card 4111 1111 1111 1111')).toContain('FINANCIAL')
    expect(cats('card 4111 1111 1111 1112')).not.toContain('FINANCIAL') // fails Luhn
    expect(cats('my MRN is A1234567')).toContain('MEDICAL_ID')
    expect(cats('date of birth 03/14/1952')).toContain('DOB')
  })
  it('multiple entities in one sentence', () => {
    const e = detectPii('Please tell Sarah Johnson that my phone number is 512-555-0198.', { enabled: all })
    expect(e.map((x) => [x.category, x.value])).toEqual([
      ['PERSON', 'Sarah Johnson'],
      ['PHONE', '512-555-0198'],
    ])
  })
  it('a saved first name never leaves the surname exposed', () => {
    const t = 'Please tell Sarah Johnson that my phone number is 512-555-0198.'
    const e = detectPii(t, { enabled: all, knownNames: ['Sarah'] })
    expect(e.map((x) => [x.category, x.value])).toEqual([
      ['PERSON', 'Sarah Johnson'],
      ['PHONE', '512-555-0198'],
    ])
    expect(redact(t, e).redactedText).toBe('Please tell [PERSON_1] that my phone number is [PHONE_1].')
  })
  it('respects disabled categories', () => {
    expect(cats('coffee Sarah tomorrow'.replace('', ''), {})).toContain('PERSON')
    const off = { ...all, PERSON: false }
    expect(detectPii('coffee Sarah tomorrow', { enabled: off })).toEqual([])
  })
  it('empty content', () => expect(detectPii('   ', { enabled: all })).toEqual([]))
  it('ordinary words are not flagged', () => expect(cats('need water now please')).toEqual([]))
})

describe('redaction and restoration', () => {
  const text = 'Please tell Sarah Johnson that my phone number is 512-555-0198.'
  const r = redact(text, detectPii(text, { enabled: all }))
  it('replaces values with typed placeholders', () => {
    expect(r.redactedText).toBe('Please tell [PERSON_1] that my phone number is [PHONE_1].')
    expect(r.redactedText).not.toContain('Sarah')
    expect(r.redactedText).not.toContain('555')
  })
  it('restores known placeholders locally', () => {
    const out = restore('I would like to meet [PERSON_1] tomorrow.', r)
    expect(out).toMatchObject({ ok: true, text: 'I would like to meet Sarah Johnson tomorrow.', restoredCount: 1 })
  })
  it('rejects unexpected placeholders', () => {
    const out = restore('Call [PERSON_2] at [PHONE_1].', r)
    expect(out.ok).toBe(false)
    expect(out.unknownPlaceholders).toEqual(['[PERSON_2]'])
    expect(out.text).toBe('')
  })
  it('avoids collisions with placeholder-shaped user text', () => {
    const t = 'I typed [PERSON_1] literally and also Sarah'
    const rr = redact(t, detectPii(t, { enabled: all }))
    expect(rr.redactedText).toBe('I typed [PERSON_1] literally and also [PERSON_2]')
    expect(restore('[PERSON_1] and [PERSON_2]', rr).text).toBe('[PERSON_1] and Sarah')
  })
  it('same value gets the same placeholder', () => {
    const t = 'Sarah said Sarah would come'
    expect(redact(t, detectPii(t, { enabled: all })).redactedText).toBe('[PERSON_1] said [PERSON_1] would come')
  })
  it('the mapping is never part of the redacted payload', () => {
    expect(JSON.stringify({ text: r.redactedText })).not.toMatch(/Sarah|0198/)
  })
})

describe('routing policy (automatic fallback cannot bypass the shield)', () => {
  const base = { firebaseConfigured: true, settings: { ...DEFAULT_PRIVACY, allowCloudForSpeak: true } }
  it('sensitive text with Nano ready never uses a cloud-capable mode', () => {
    const d = decideRoute({ ...base, operation: 'speak', entityCount: 1, nano: 'available' })
    expect(d.mode).toBe('only_on_device')
  })
  it('sensitive text without Nano requires redaction + approval and ONLY_IN_CLOUD', () => {
    const d = decideRoute({ ...base, operation: 'speak', entityCount: 2, nano: 'unavailable' })
    expect(d).toMatchObject({ kind: 'cloud-redacted', mode: 'only_in_cloud', needsApproval: true })
  })
  it('missing cloud consent blocks instead of sending', () => {
    const d = decideRoute({ ...base, settings: DEFAULT_PRIVACY, operation: 'speak', entityCount: 1, nano: 'unavailable' })
    expect(d.kind).toBe('blocked')
    expect(decideRoute({ ...base, settings: DEFAULT_PRIVACY, operation: 'prepare', entityCount: 0, nano: 'available' }).kind).toBe('blocked')
  })
  it('local-only mode never routes to cloud', () => {
    const s = { ...base.settings, localOnly: true, allowCloudForPrepare: true }
    expect(decideRoute({ ...base, settings: s, operation: 'speak', entityCount: 0, nano: 'unavailable' }).mode).toBe('only_on_device')
    expect(decideRoute({ ...base, settings: s, operation: 'prepare', entityCount: 0, nano: 'available' }).kind).toBe('blocked')
  })
  it('PREFER_ON_DEVICE is used only when nothing sensitive was detected', () => {
    for (const nano of ['available', 'unavailable', 'downloadable'] as const)
      for (const n of [1, 3]) expect(decideRoute({ ...base, operation: 'speak', entityCount: n, nano }).mode).not.toBe('prefer_on_device')
    expect(decideRoute({ ...base, operation: 'speak', entityCount: 0, nano: 'available' }).mode).toBe('prefer_on_device')
  })
})

import { decideImageRoute } from '../services/privacyService'

describe('photo routing (photos cannot be redacted)', () => {
  const cloudOn = { ...DEFAULT_PRIVACY, allowCloudForSpeak: true }
  it('reads photos on the device when Gemini Nano is ready', () => {
    expect(decideImageRoute('available', cloudOn, true)).toMatchObject({ mode: 'only_on_device', needsApproval: false })
  })
  it('never sends a photo to the cloud without consent', () => {
    expect(decideImageRoute('unavailable', DEFAULT_PRIVACY, true).kind).toBe('blocked')
    expect(decideImageRoute('unavailable', { ...cloudOn, localOnly: true }, true).kind).toBe('blocked')
  })
  it('asks for approval of each photo before any cloud call', () => {
    expect(decideImageRoute('downloadable', cloudOn, true)).toMatchObject({ mode: 'only_in_cloud', needsApproval: true })
  })
})
