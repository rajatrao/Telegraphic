import { useCallback, useEffect, useState } from 'react'
import { track } from '../services/analyticsService'
import { listVoices, onVoicesChanged, speak, speechSupported, stopSpeaking } from '../services/speechService'

export function useSpeechSynthesis(rate: number, voiceURI: string | null, lang: 'en' | 'es' = 'en') {
  const [speaking, setSpeaking] = useState(false)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => listVoices(lang))
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setVoices(listVoices(lang))
    return onVoicesChanged(() => setVoices(listVoices(lang)))
  }, [lang])
  useEffect(() => () => stopSpeaking(), [])

  const say = useCallback(
    (text: string) => {
      setError(null)
      track('sentence_spoken', { lang })
      speak(text, { lang, rate, voiceURI, onStart: () => setSpeaking(true), onEnd: () => setSpeaking(false), onError: setError })
    },
    [rate, voiceURI, lang],
  )
  const stop = useCallback(() => {
    stopSpeaking()
    setSpeaking(false)
  }, [])

  return { say, stop, speaking, voices, supported: speechSupported(), error }
}
