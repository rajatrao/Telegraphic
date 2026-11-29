/** Browser-native text-to-speech. Never called automatically: only from a Speak button. */

export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
}

export function listVoices(): SpeechSynthesisVoice[] {
  if (!speechSupported()) return []
  return window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'))
}

export function onVoicesChanged(cb: () => void): () => void {
  if (!speechSupported()) return () => {}
  window.speechSynthesis.addEventListener('voiceschanged', cb)
  return () => window.speechSynthesis.removeEventListener('voiceschanged', cb)
}

export interface SpeakOptions {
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
  u.lang = 'en-US'
  const voice = o.voiceURI ? synth.getVoices().find((v) => v.voiceURI === o.voiceURI) : undefined
  if (voice) u.voice = voice // otherwise the browser default voice is used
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
