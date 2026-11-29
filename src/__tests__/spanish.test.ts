import { describe, expect, it } from 'vitest'
import { detectPii } from '../services/piiDetectionService'
import { redact } from '../services/piiRedactionService'
import { DEFAULT_PRIVACY } from '../services/privacyService'
import { validateSuggestions } from '../utils/validation'

const all = DEFAULT_PRIVACY.enabledCategories
const es = (t: string, extra = {}) => detectPii(t, { enabled: all, lang: 'es', ...extra })
const cats = (t: string, extra = {}) => es(t, extra).map((e) => e.category)

describe('Privacy Shield in Spanish', () => {
  it('phones: Spain, Mexico, international', () => {
    expect(cats('llama al 612 345 678')).toContain('PHONE')
    expect(cats('mi número es 612 34 56 78')).toContain('PHONE')
    expect(cats('llámame al 55 1234 5678')).toContain('PHONE')
    expect(cats('el teléfono es +34 612 345 678')).toContain('PHONE')
  })
  it('names after relationship words, honorifics and capitalised words', () => {
    expect(es('dile a mi hija Lucía que venga').map((e) => e.value)).toEqual(['Lucía'])
    expect(es('cita con la Dra. Fernández mañana').map((e) => e.value)).toEqual(['Dra. Fernández'])
    expect(cats('café con Sara mañana')).toEqual(['PERSON'])
    expect(cats('quiero agua por favor')).toEqual([])
  })
  it('addresses, IDs, dates of birth', () => {
    expect(cats('vivo en Calle Mayor 12, Madrid')).toContain('ADDRESS')
    expect(cats('mi DNI es 12345678Z')).toContain('GOV_ID')
    expect(cats('CURP GODE561231HDFRRN09')).toContain('GOV_ID')
    expect(cats('fecha de nacimiento 14 de marzo de 1952')).toContain('DOB')
    expect(cats('mi historia clínica es HC-20931')).toContain('MEDICAL_ID')
  })
  it('redacts a full Spanish sentence', () => {
    const t = 'Dile a mi hija Lucía que mi teléfono es 612 345 678.'
    expect(redact(t, es(t)).redactedText).toBe('Dile a mi hija [PERSON_1] que mi teléfono es [PHONE_1].')
  })
})

describe('meaning checks in Spanish', () => {
  it('accepts accent and gender variants and rejects dropped words or added feelings', () => {
    const raw = JSON.stringify({ suggestions: [
      { text: 'Quiero café con Sara mañana.', style: 'simple' },
      { text: '¿Puede venir Sara a tomar un cafe mañana?', style: 'natural' },
      { text: 'Quiero café mañana.', style: 'simple' },
      { text: 'Sara, estoy triste, ven a tomar café mañana.', style: 'natural' },
      { text: 'Para el dolor de rodilla deberías tomar 400 mg.', style: 'simple' },
    ] })
    const v = validateSuggestions(raw, 'café Sara mañana')
    expect(v.suggestions.map((s) => s.text)).toEqual(['Quiero café con Sara mañana.', '¿Puede venir Sara a tomar un cafe mañana?'])
    expect(v.rejected.map((r) => r.reasons.join(' '))).toEqual([
      'dropped your word: sara',
      'added a feeling (triste)',
      expect.stringContaining('dropped your words'),
    ])
  })
  it('accepts conjugated verbs and gendered adjectives', () => {
    const raw = JSON.stringify({ suggestions: [{ text: '¿Almorzamos el domingo?', style: 'natural' }, { text: 'Estoy cansada, quiero dormir.', style: 'simple' }] })
    expect(validateSuggestions(raw, 'almorzar domingo').suggestions).toHaveLength(1)
    expect(validateSuggestions(raw, 'cansado dormir').suggestions.map((s) => s.text)).toEqual(['Estoy cansada, quiero dormir.'])
  })
})
