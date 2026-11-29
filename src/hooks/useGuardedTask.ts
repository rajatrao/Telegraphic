import { useCallback, useRef, useState } from 'react'
import { executeGuarded, finishGuarded, logGuarded, prepareGuarded, type GuardedRequest } from '../services/guardedAI'
import type { ModelSpec } from '../services/aiService'
import { knownNames } from '../services/profileService'
import { track } from '../services/analyticsService'
import { useAppState } from './useAppState'
import type { InferenceResult } from '../types/ai'

export interface TaskApproval {
  redactedText: string
  categories: string[]
  count: number
  reason: string
  /** Shown on screen only. Never logged or sent. */
  mapping: { placeholder: string; value: string }[]
}

export interface ParsedTask<T> {
  ok: boolean
  value?: T
  restored?: number
  error?: string
}

/**
 * A user-started AI task that goes through the full Privacy Shield pipeline:
 * local detection -> route decision -> (approval) -> SDK call -> parse/validate -> local restoration.
 * Used by the word-finding helper and Listen and reply. Never runs automatically.
 */
export function useGuardedTask<T>(
  spec: Omit<ModelSpec, 'mode'>,
  parse: (raw: string, g: GuardedRequest) => ParsedTask<T>,
  event?: 'word_found' | 'reply_suggestions',
) {
  const { privacy, profile, refreshNano, display } = useAppState()
  const [status, setStatus] = useState<'idle' | 'loading' | 'awaiting-approval' | 'ready' | 'error'>('idle')
  const [value, setValue] = useState<T | null>(null)
  const [meta, setMeta] = useState<InferenceResult | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [pending, setPending] = useState<TaskApproval | null>(null)
  const guarded = useRef<GuardedRequest | null>(null)
  const reqId = useRef(0)

  const execute = useCallback(
    async (g: GuardedRequest, approved: boolean, id: number) => {
      setStatus('loading')
      try {
        const result = await executeGuarded(g, spec, approved)
        if (id !== reqId.current) return
        const parsed = parse(result.text, g)
        logGuarded(g, { cloudAuthorized: g.route.mode !== 'only_on_device', restored: parsed.restored ?? 0, cancelled: false, result, error: parsed.ok ? undefined : parsed.error })
        if (parsed.ok && parsed.value !== undefined) {
          if (event) track(event, { source: result.actualSource, lang: display.language })
          setValue(parsed.value)
          setMeta(result)
          setStatus('ready')
          setMessage(null)
        } else {
          setStatus('error')
          setMessage(parsed.error ?? 'The answer did not pass the checks, so it was not shown.')
        }
      } catch (e) {
        if (id !== reqId.current) return
        const msg = e instanceof Error ? e.message : String(e)
        logGuarded(g, { cloudAuthorized: approved, restored: 0, cancelled: false, error: msg })
        setStatus('error')
        setMessage(
          /ONLY_ON_DEVICE|on-device model is not available/i.test(msg)
            ? 'Gemini Nano is not available on this device right now, so this could not be done locally. Nothing was sent to the cloud.'
            : msg.slice(0, 160),
        )
      } finally {
        finishGuarded(g)
        if (guarded.current === g) guarded.current = null
      }
    },
    [spec, parse, event, display.language],
  )

  const run = useCallback(
    async (prompt: string) => {
      const id = ++reqId.current
      finishGuarded(guarded.current)
      setPending(null)
      setMessage(null)
      const nano = await refreshNano()
      const g = prepareGuarded('speak', prompt, privacy, nano, knownNames(profile), display.language)
      guarded.current = g
      if (g.route.kind === 'blocked') {
        logGuarded(g, { cloudAuthorized: false, restored: 0, cancelled: false, error: 'blocked' })
        finishGuarded(g)
        setStatus('error')
        setMessage(g.route.reason)
        return
      }
      if (g.route.needsApproval) {
        setPending({
          redactedText: g.redaction.redactedText,
          categories: Array.from(new Set(g.entities.map((e) => e.category))),
          count: g.entities.length,
          reason: g.route.reason,
          mapping: Array.from(g.redaction.mapping, ([placeholder, v]) => ({ placeholder, value: v })),
        })
        setStatus('awaiting-approval')
        return
      }
      await execute(g, false, id)
    },
    [privacy, profile, refreshNano, execute, display.language],
  )

  const approve = useCallback(async () => {
    const g = guarded.current
    if (!g) return
    setPending(null)
    await execute(g, true, reqId.current)
  }, [execute])

  const cancel = useCallback(() => {
    const g = guarded.current
    if (g) logGuarded(g, { cloudAuthorized: false, restored: 0, cancelled: true })
    finishGuarded(g)
    guarded.current = null
    reqId.current++
    setPending(null)
    setStatus('idle')
    setMessage('Cancelled. Nothing was sent to the cloud.')
  }, [])

  const clear = useCallback(() => {
    reqId.current++
    finishGuarded(guarded.current)
    guarded.current = null
    setValue(null)
    setMeta(null)
    setPending(null)
    setStatus('idle')
    setMessage(null)
  }, [])

  return { status, value, meta, message, pending, run, approve, cancel, clear, setValue }
}
