/** Browser-native text-to-speech. Never called automatically: only from a Speak button. */

export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
}

export function listVoices(lang: 'en' | 'es' = 'en'): SpeechSynthesisVoice[] {
  if (!speechSupported()) return []
  return window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang))
}

/** BCP-47 tag used for speech output and recognition. Spanish uses Latin American Spanish. */
export function speechTag(lang: 'en' | 'es'): string {
  return lang === 'es' ? 'es-MX' : 'en-US'
}

export function onVoicesChanged(cb: () => void): () => void {
  if (!speechSupported()) return () => {}
  window.speechSynthesis.addEventListener('voiceschanged', cb)
  return () => window.speechSynthesis.removeEventListener('voiceschanged', cb)
}

export interface SpeakOptions {
  lang?: 'en' | 'es'
  rate: number
  voiceURI: string | null
  onStart?: () => void
  onEnd?: () => void
  onError?: (msg: string) => void
}

export function speak(text: string, o: SpeakOptions): void {
  if (!speechSupported()) {
    o.onError?.('Speech is not supported in this browser. You can show the text in large print instead.')
    return
  }
  const synth = window.speechSynthesis
  synth.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.rate = Math.min(1.5, Math.max(0.5, o.rate))
  const lang = o.lang ?? 'en'
  u.lang = speechTag(lang)
  const voices = synth.getVoices()
  // The chosen voice is used only if it speaks this language; otherwise a local voice for the language, or the browser default.
  const chosen = o.voiceURI ? voices.find((v) => v.voiceURI === o.voiceURI && v.lang.toLowerCase().startsWith(lang)) : undefined
  const fallback = voices.find((v) => v.lang === speechTag(lang) && /Paulina|Mónica|Monica/.test(v.name)) ?? voices.find((v) => v.lang === speechTag(lang) && v.localService) ?? voices.find((v) => v.lang.toLowerCase().startsWith(lang))
  const voice = chosen ?? (lang === 'en' ? undefined : fallback)
  if (voice) u.voice = voice
  u.onstart = () => o.onStart?.()
  u.onend = () => o.onEnd?.()
  u.onerror = (e) => {
    if (e.error !== 'canceled' && e.error !== 'interrupted') o.onError?.(`Speech failed: ${e.error}`)
    o.onEnd?.()
  }
  synth.speak(u)
}

export function stopSpeaking(): void {
  if (speechSupported()) window.speechSynthesis.cancel()
}
