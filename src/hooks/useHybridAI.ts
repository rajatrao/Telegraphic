import { useCallback, useRef, useState } from 'react'
import { executeGuarded, finishGuarded, logGuarded, prepareGuarded, type GuardedRequest } from '../services/guardedAI'
import { restore } from '../services/piiRedactionService'
import { track } from '../services/analyticsService'
import { knownNames } from '../services/profileService'
import { buildSpeakPrompt, PROMPTS, speakSchema } from '../utils/promptBuilder'
import { validateSuggestions, type Rejected, type SuggestionStyle } from '../utils/validation'
import type { ActualSource, NanoAvailability, RequestedMode } from '../types/ai'
import type { PrivacySettings } from '../types/privacy'
import type { Profile } from '../types/user'

export interface Suggestion {
  id: string
  text: string
  style: SuggestionStyle
  source: ActualSource
  requestedMode: RequestedMode
  durationMs: number
  model?: string
  restored: boolean
}

export type SpeakStatus = 'idle' | 'loading' | 'awaiting-approval' | 'ready' | 'error' | 'needs-manual'

export interface PendingApproval {
  redactedText: string
  categories: string[]
  count: number
  reason: string
  /** Shown on screen only so the user can see what stays local. Never logged or sent. */
  mapping: { placeholder: string; value: string }[]
}

interface Deps {
  lang: 'en' | 'es'
  privacy: PrivacySettings
  profile: Profile
  refreshNano: () => Promise<NanoAvailability>
}

export const SPEAK_SPECS = {
  en: { systemInstruction: PROMPTS.en.speak.system, examples: PROMPTS.en.speak.examples, schema: speakSchema, temperature: 0.4, lang: 'en' as const },
  es: { systemInstruction: PROMPTS.es.speak.system, examples: PROMPTS.es.speak.examples, schema: speakSchema, temperature: 0.4, lang: 'es' as const },
}
export const SPEAK_SPEC = SPEAK_SPECS.en

export function useHybridAI({ privacy, profile, refreshNano, lang }: Deps) {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [status, setStatus] = useState<SpeakStatus>('idle')
  const [message, setMessage] = useState<string | null>(null)
  const [rejected, setRejected] = useState<Rejected[]>([])
  const [pending, setPending] = useState<PendingApproval | null>(null)
  const [routeReason, setRouteReason] = useState<string | null>(null)

  const reqId = useRef(0)
  const inFlight = useRef(false)
  const guarded = useRef<GuardedRequest | null>(null)
  const fragmentsRef = useRef('')
  const queued = useRef<string | null>(null)
  const generateRef = useRef<(f: string, manual: boolean) => Promise<void>>(async () => {})
  const [forText, setForText] = useState('')

  const run = useCallback(
    async (g: GuardedRequest, id: number, fragments: string, approved: boolean) => {
      setStatus('loading')
      inFlight.current = true
      try {
        const result = await executeGuarded(g, SPEAK_SPECS[lang], approved)
        if (id !== reqId.current) return // outdated response: ignore
        const cloudRedacted = g.route.kind === 'cloud-redacted'
        // Validate against exactly what the model saw.
        const seenFragments = cloudRedacted ? g.redaction.redactedText.split('\n')[0].replace(/^Words: "|"$/g, '') : fragments
        const v = validateSuggestions(result.text, seenFragments)
        let restoredTotal = 0
        const out: Suggestion[] = []
        for (const s of v.suggestions) {
          let text = s.text
          if (cloudRedacted) {
            const r = restore(s.text, g.redaction)
            if (!r.ok) {
              v.rejected.push({ text: '(hidden)', reasons: ['contained an unexpected placeholder'] })
              continue
            }
            restoredTotal += r.restoredCount
            text = r.text
          }
          out.push({
            id: crypto.randomUUID(),
            text,
            style: s.style,
            source: result.actualSource,
            requestedMode: result.requestedMode,
            durationMs: result.durationMs,
            model: result.modelVersion,
            restored: cloudRedacted,
          })
        }
        // Rejected texts from a redacted cloud call stay redacted in the UI list.
        setRejected(v.rejected)
        logGuarded(g, { cloudAuthorized: g.route.mode !== 'only_on_device', restored: restoredTotal, cancelled: false, result })
        // My Words style preference: show the matching style first.
        const pref = profile.style === 'natural' ? 'natural' : 'simple'
        out.sort((a, b) => Number(b.style === pref) - Number(a.style === pref))
        if (out.length) {
          track('speak_suggestions', { source: result.actualSource, lang })
          setSuggestions(out)
          setForText(fragments)
          setStatus('ready')
          setMessage(null)
        } else {
          setStatus('error')
          setMessage(v.error ?? 'No suggestion kept your meaning. Try again, or use your own words.')
        }
      } catch (e) {
        if (id !== reqId.current) return
        const msg = e instanceof Error ? e.message : String(e)
        logGuarded(g, { cloudAuthorized: approved, restored: 0, cancelled: false, error: msg })
        setStatus('error')
        setMessage(friendlyError(msg, g))
      } finally {
        inFlight.current = false
        finishGuarded(g)
        if (guarded.current === g) guarded.current = null
        const next = queued.current
        queued.current = null
        if (next !== null) void generateRef.current(next, false)
      }
    },
    [profile.style, lang],
  )

  /** `manual` = the user pressed Generate. Automatic (debounced) runs never go to the cloud. */
  const generate = useCallback(
    async (fragmentsRaw: string, manual: boolean) => {
      const fragments = fragmentsRaw.replace(/\s+/g, ' ').trim()
      if (!fragments) {
        setStatus('idle')
        return
      }
      // An automatic run must never replace a request the user started for the same words.
      if (!manual && fragments === fragmentsRef.current && (guarded.current || inFlight.current)) return
      if (!manual && inFlight.current) {
        // Don't overlap: mark the running request outdated and run the newest text when it finishes.
        queued.current = fragments
        reqId.current++
        return
      }
      queued.current = null
      const id = ++reqId.current
      fragmentsRef.current = fragments
      setPending(null)
      finishGuarded(guarded.current)

      const nano = await refreshNano()
      if (id !== reqId.current) return
      const prompt = buildSpeakPrompt(fragments, {
        people: profile.people,
        places: profile.places,
        style: profile.style,
        preferredPhrases: profile.preferredPhrases,
      }, lang)
      const g = prepareGuarded('speak', prompt, privacy, nano, knownNames(profile), lang)
      guarded.current = g
      setRouteReason(g.route.reason)

      if (g.route.kind === 'blocked') {
        logGuarded(g, { cloudAuthorized: false, restored: 0, cancelled: false, error: 'blocked' })
        finishGuarded(g)
        setStatus('error')
        setMessage(g.route.reason)
        return
      }
      const cloudCapable = g.route.mode !== 'only_on_device' && !(g.route.kind === 'on-device-hybrid')
      if (!manual && cloudCapable) {
        finishGuarded(g)
        setStatus('needs-manual')
        setMessage('Gemini Nano is not ready. Press "Suggest sentences" to use Gemini Cloud.')
        return
      }
      if (g.route.needsApproval) {
        setPending({
          redactedText: g.redaction.redactedText.split('\n')[0].replace(/^Words: "|"$/g, ''),
          categories: Array.from(new Set(g.entities.map((e) => e.category))),
          count: g.entities.length,
          reason: g.route.reason,
          mapping: Array.from(g.redaction.mapping, ([placeholder, value]) => ({ placeholder, value })),
        })
        setStatus('awaiting-approval')
        return
      }
      await run(g, id, fragments, false)
    },
    [privacy, profile, refreshNano, run, lang],
  )
  generateRef.current = generate

  const approve = useCallback(async () => {
    const g = guarded.current
    if (!g) return
    setPending(null)
    await run(g, reqId.current, fragmentsRef.current, true)
  }, [run])

  const cancel = useCallback(() => {
    const g = guarded.current
    if (g) logGuarded(g, { cloudAuthorized: false, restored: 0, cancelled: true })
    finishGuarded(g)
    guarded.current = null
    reqId.current++
    setPending(null)
    setStatus(suggestions.length ? 'ready' : 'idle')
    setMessage('Cancelled. Nothing was sent to the cloud.')
  }, [suggestions.length])

  const updateSuggestion = useCallback((id: string, text: string) => {
    setSuggestions((s) => s.map((x) => (x.id === id ? { ...x, text } : x)))
  }, [])

  const clear = useCallback(() => {
    reqId.current++
    finishGuarded(guarded.current)
    guarded.current = null
    setSuggestions([])
    setRejected([])
    setPending(null)
    setStatus('idle')
    setMessage(null)
  }, [])

  return { suggestions, forText, status, message, rejected, pending, routeReason, generate, approve, cancel, updateSuggestion, clear }
}

function friendlyError(msg: string, g: GuardedRequest): string {
  if (/ONLY_ON_DEVICE|on-device model is not available|LanguageModel API not available/i.test(msg))
    return 'Gemini Nano is not available on this device right now, so this could not be done locally. Nothing was sent to the cloud.'
  if (/fetch|network|Failed to fetch/i.test(msg)) return 'Could not reach Gemini Cloud. Check your connection and try again.'
  if (/App ?Check/i.test(msg)) return 'The cloud request was refused by App Check. See Diagnostics.'
  return `Something went wrong (${g.route.kind}). ${msg.slice(0, 140)}`
}
