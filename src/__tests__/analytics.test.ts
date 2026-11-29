import { describe, expect, it } from 'vitest'
import { sanitize } from '../services/analyticsService'

describe('analytics allow-list', () => {
  it('passes only enumerated keys and values', () => {
    expect(sanitize({ source: 'on_device', lang: 'es', decision: 'approved' })).toEqual({ source: 'on_device', lang: 'es', decision: 'approved' })
  })
  it('drops free text, unknown keys and personal details', () => {
    expect(sanitize({ source: 'coffee Sarah tomorrow', text: 'call 512-555-0198', lang: 'fr', name: 'Sarah' })).toEqual({})
  })
})
