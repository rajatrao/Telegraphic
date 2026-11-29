import { useCallback, useEffect, useState } from 'react'
import { listVoices, onVoicesChanged, speak, speechSupported, stopSpeaking } from '../services/speechService'

export function useSpeechSynthesis(rate: number, voiceURI: string | null) {
  const [speaking, setSpeaking] = useState(false)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(listVoices)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => onVoicesChanged(() => setVoices(listVoices())), [])
  useEffect(() => () => stopSpeaking(), [])

  const say = useCallback(
    (text: string) => {
      setError(null)
      speak(text, { rate, voiceURI, onStart: () => setSpeaking(true), onEnd: () => setSpeaking(false), onError: setError })
    },
    [rate, voiceURI],
  )
  const stop = useCallback(() => {
    stopSpeaking()
    setSpeaking(false)
  }, [])

  return { say, stop, speaking, voices, supported: speechSupported(), error }
}
