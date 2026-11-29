import { useCallback } from 'react'
import { useAppState } from './useAppState'
import { ES } from '../i18n/es'

export type Lang = 'en' | 'es'

export function translate(lang: Lang, s: string, vars?: Record<string, string | number>): string {
  let out = lang === 'es' ? (ES[s] ?? s) : s
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v))
  return out
}

/** UI text in the user's language. English text is the key; missing Spanish falls back to English. */
export function useT() {
  const { display } = useAppState()
  return useCallback((s: string, vars?: Record<string, string | number>) => translate(display.language, s, vars), [display.language])
}

export function useLang(): Lang {
  return useAppState().display.language
}
