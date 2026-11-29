/**
 * On-device speech-to-text with the Web Speech API, used only by Listen and reply.
 *
 * Privacy rules:
 * - Always `processLocally = true`. Chrome's default speech recognition sends audio to a server,
 *   so Telegraphic never uses that mode. If on-device recognition is unavailable, the user types instead.
 * - The microphone is opened only when the user presses Listen, and stops at the end of one utterance
 *   or when they press Stop. Audio is never stored.
 */

export type LocalSpeechAvailability = 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'unsupported'

interface SRAlternative { transcript: string }
interface SRResult { isFinal: boolean; 0: SRAlternative; length: number }
interface SREvent { resultIndex: number; results: { length: number; [i: number]: SRResult } }
interface SRInstance {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  processLocally: boolean
  onresult: ((e: SREvent) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(track?: MediaStreamTrack): void
  stop(): void
  abort(): void
}
interface SRStatic {
  new (): SRInstance
  available?: (o: { langs: string[]; processLocally: boolean }) => Promise<string>
  install?: (o: { langs: string[]; processLocally: boolean }) => Promise<boolean>
}

function ctor(): SRStatic | null {
  const w = globalThis as unknown as { SpeechRecognition?: SRStatic; webkitSpeechRecognition?: SRStatic }
  return w.SpeechRecognition ?? null // the prefixed version has no on-device option, so it is not used
}

export async function localSpeechAvailability(lang = 'en-US'): Promise<LocalSpeechAvailability> {
  const SR = ctor()
  if (!SR || typeof SR.available !== 'function' || !('processLocally' in SR.prototype)) return 'unsupported'
  try {
    const a = await SR.available({ langs: [lang], processLocally: true })
    return a === 'available' || a === 'downloadable' || a === 'downloading' ? a : 'unavailable'
  } catch {
    return 'unavailable'
  }
}

/** Downloads Chrome's on-device speech model. Must be called from a click. */
export async function installLocalSpeech(lang = 'en-US'): Promise<boolean> {
  const SR = ctor()
  if (!SR?.install) return false
  try {
    return Boolean(await SR.install({ langs: [lang], processLocally: true }))
  } catch {
    return false
  }
}

export interface ListenHandlers {
  onText: (text: string, final: boolean) => void
  onError: (message: string) => void
  onEnd: () => void
}

/**
 * Opens the microphone (getUserMedia, so the browser shows its normal mic indicator), feeds that
 * track to on-device recognition, and closes the microphone again when listening ends.
 */
export function listenOnce(h: ListenHandlers, lang = 'en-US'): { stop: () => void } {
  const SR = ctor()
  if (!SR) {
    h.onError('Speech recognition is not supported in this browser.')
    h.onEnd()
    return { stop: () => {} }
  }
  const r = new SR()
  r.lang = lang
  r.processLocally = true
  r.continuous = false
  r.interimResults = true
  r.maxAlternatives = 1
  let stream: MediaStream | null = null
  let stopped = false
  const release = () => {
    stream?.getTracks().forEach((t) => t.stop())
    stream = null
  }
  let finalText = ''
  r.onresult = (e) => {
    let interim = ''
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i]
      if (res.isFinal) finalText += res[0].transcript
      else interim += res[0].transcript
    }
    h.onText((finalText + interim).trim(), interim === '')
  }
  r.onerror = (e) => {
    const map: Record<string, string> = {
      'not-allowed': 'Microphone permission was not given.',
      'no-speech': 'No speech was heard. Try again.',
      'language-not-supported': 'On-device speech recognition is not available for English on this device.',
      'service-not-allowed': 'On-device speech recognition is not available on this device.',
      aborted: '',
    }
    const m = map[e.error] ?? `Listening stopped (${e.error}).`
    if (m) h.onError(m)
  }
  r.onend = () => {
    release()
    h.onEnd()
  }
  navigator.mediaDevices
    .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    .then((s) => {
      stream = s
      if (stopped) {
        release()
        h.onEnd()
        return
      }
      const track = s.getAudioTracks()[0]
      try {
        r.start(track) // Chrome: recognise this exact microphone track, on the device
      } catch {
        r.start()
      }
    })
    .catch(() => {
      h.onError('Microphone permission was not given.')
      h.onEnd()
    })
  return {
    stop: () => {
      stopped = true
      try {
        r.stop()
      } catch {
        /* not started yet */
      }
    },
  }
}
