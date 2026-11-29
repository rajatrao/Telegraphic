import { useT } from '../../hooks/useT'
import { useEffect, useRef, useState } from 'react'
import { Download, Ear, Loader2, MessageCircleReply, Mic, Square, Volume2 } from 'lucide-react'
import { useGuardedTask, type ParsedTask } from '../../hooks/useGuardedTask'
import { restore } from '../../services/piiRedactionService'
import type { GuardedRequest } from '../../services/guardedAI'
import { installLocalSpeech, listenOnce, localSpeechAvailability, type LocalSpeechAvailability } from '../../services/speechRecognitionService'
import { buildReplyPrompt, parseReplyPrompt, PROMPTS, speakSchema } from '../../utils/promptBuilder'
import { useLang } from '../../hooks/useT'
import { speechTag } from '../../services/speechService'
import { validateSuggestions, type RawSuggestion, type Rejected } from '../../utils/validation'
import { Button, Notice } from '../common/ui'
import ApprovalPanel from '../privacy/ApprovalPanel'
import SentenceCard from '../suggestions/SentenceCard'

const SPECS = {
  en: { systemInstruction: PROMPTS.en.reply.system, examples: PROMPTS.en.reply.examples, schema: speakSchema, temperature: 0.4, lang: 'en' as const },
  es: { systemInstruction: PROMPTS.es.reply.system, examples: PROMPTS.es.reply.examples, schema: speakSchema, temperature: 0.4, lang: 'es' as const },
}

interface Replies {
  items: (RawSuggestion & { id: string; restored: boolean })[]
  rejected: Rejected[]
}

function parseReplies(raw: string, g: GuardedRequest): ParsedTask<Replies> {
  const seen = parseReplyPrompt(g.route.kind === 'cloud-redacted' ? g.redaction.redactedText : g.prompt)
  // The user's own words must survive; what the other person said may be reused but isn't required.
  const v = validateSuggestions(raw, seen.myWords, seen.heard)
  if (!v.ok) return { ok: false, error: v.error }
  let restored = 0
  const items = v.suggestions.flatMap((s) => {
    if (g.route.kind !== 'cloud-redacted') return [{ ...s, id: crypto.randomUUID(), restored: false }]
    const r = restore(s.text, g.redaction)
    restored += r.restoredCount
    return r.ok ? [{ ...s, text: r.text, id: crypto.randomUUID(), restored: true }] : []
  })
  return items.length ? { ok: true, value: { items, rejected: v.rejected }, restored } : { ok: false, error: 'No reply passed the checks.' }
}

interface Props {
  say: (t: string) => void
  stop: () => void
  speaking: boolean
}

export default function ListenReply({ say, stop, speaking }: Props) {
  const t = useT()
  const [avail, setAvail] = useState<LocalSpeechAvailability | 'checking'>('checking')
  const [installing, setInstalling] = useState(false)
  const [listening, setListening] = useState(false)
  const [heard, setHeard] = useState('')
  const [mine, setMine] = useState('')
  const [micError, setMicError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [texts, setTexts] = useState<Record<string, string>>({})
  const stopRef = useRef<{ stop: () => void } | null>(null)
  const lang = useLang()
  const tag = speechTag(lang)
  const task = useGuardedTask(SPECS[lang], parseReplies, 'reply_suggestions')

  useEffect(() => {
    localSpeechAvailability(tag).then(setAvail)
    return () => stopRef.current?.stop()
  }, [tag])

  function startListening() {
    setMicError(null)
    setHeard('')
    task.clear()
    setSelected(null)
    setListening(true)
    stopRef.current = listenOnce({
      onText: (t) => setHeard(t),
      onError: (m) => setMicError(m),
      onEnd: () => {
        setListening(false)
        stopRef.current = null
      },
    }, tag)
  }

  async function install() {
    setInstalling(true)
    await installLocalSpeech(tag)
    setAvail(await localSpeechAvailability(tag))
    setInstalling(false)
  }

  const replies = task.value?.items ?? []
  const textOf = (id: string, fallback: string) => texts[id] ?? fallback
  const selectedText = selected ? textOf(selected, replies.find((r) => r.id === selected)?.text ?? '') : ''
  const loading = task.status === 'loading'

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <section aria-labelledby="listen-title" className="space-y-4">
        <h1 id="listen-title" className="text-3xl font-bold text-forest md:text-4xl">
          {t("Reply to someone")}
        </h1>
        <p className="text-lg text-muted">{t("Press Listen when the other person is ready to speak. The microphone only turns on when you press it, and speech is turned into text on this device.")}</p>

        {avail === 'available' && (
          <div className="flex flex-wrap gap-3">
            {listening ? (
              <Button size="lg" variant="amber" onClick={() => stopRef.current?.stop()} icon={<Square aria-hidden />}>
                {t("Stop listening")}
              </Button>
            ) : (
              <Button size="lg" onClick={startListening} icon={<Mic aria-hidden />}>
                {t("Listen")}
              </Button>
            )}
            {listening && (
              <span role="status" className="inline-flex items-center gap-2 text-lg font-semibold text-amber">
                <Ear aria-hidden /> {t('Listening on this device…')}
              </span>
            )}
          </div>
        )}
        {(avail === 'downloadable' || avail === 'downloading') && (
          <div className="space-y-2">
            <Notice tone="warn">{t("On-device speech recognition needs a one-time download.")}</Notice>
            <Button variant="secondary" onClick={install} disabled={installing} icon={installing ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}>
              {t("Download speech recognition")}
            </Button>
          </div>
        )}
        {(avail === 'unsupported' || avail === 'unavailable') && (
          <Notice tone="warn">{t("This browser can’t turn speech into text on the device, and Telegraphic won’t send audio to a server. You can type what they said instead.")}</Notice>
        )}
        {micError && <Notice tone="error">{t(micError)}</Notice>}

        <label className="block">
          <span className="text-lg font-semibold">{t("What they said")}</span>
          <textarea
            value={heard}
            onChange={(e) => setHeard(e.target.value)}
            rows={2}
            placeholder={t("Their words appear here. You can also type them.")}
            className="mt-1 w-full rounded-3xl border-2 border-line bg-card p-4 text-2xl leading-snug"
          />
        </label>
        <label className="block">
          <span className="text-lg font-semibold">{t("My words (optional)")}</span>
          <input
            value={mine}
            onChange={(e) => setMine(e.target.value)}
            placeholder={t("e.g. yes Sunday")}
            className="mt-1 min-h-14 w-full rounded-2xl border-2 border-line bg-card px-4 text-2xl"
          />
        </label>
        <Button size="lg" disabled={!heard.trim() || loading || listening} onClick={() => task.run(buildReplyPrompt(heard, mine))} icon={loading ? <Loader2 className="animate-spin" aria-hidden /> : <MessageCircleReply aria-hidden />}>
          {t("Suggest replies")}
        </Button>
      </section>

      <section aria-labelledby="replies-title" aria-busy={loading} className="space-y-4">
        <h2 id="replies-title" className="text-2xl font-bold text-forest">
          {t("Replies")}
        </h2>
        {task.pending && <ApprovalPanel {...task.pending} mappingPreview={task.pending.mapping} onApprove={task.approve} onCancel={task.cancel} />}
        {task.message && <Notice tone={task.status === 'error' ? 'error' : 'warn'}>{t(task.message)}</Notice>}
        {!replies.length && !task.pending && !task.message && <p className="text-lg text-muted">{t("Replies appear here. Nothing is said until you press Speak.")}</p>}
        {replies.map((r, i) => (
          <SentenceCard
            key={r.id}
            label={t('Reply {n}', { n: i + 1 })}
            text={textOf(r.id, r.text)}
            selected={selected === r.id}
            onSelect={() => setSelected(r.id)}
            onChange={(t) => setTexts((x) => ({ ...x, [r.id]: t }))}
            onSpeak={say}
            meta={task.meta ? { source: task.meta.actualSource, durationMs: task.meta.durationMs, model: task.meta.modelVersion, restored: r.restored } : undefined}
            stale={loading}
          />
        ))}
        {task.value && task.value.rejected.length > 0 && (
          <p className="text-base text-muted">{t('{n} reply hidden because it changed your words or added something new.', { n: task.value.rejected.length })}</p>
        )}
        {selectedText && (
          <div className="z-30 rounded-3xl border-2 border-forest bg-forest p-5 text-white shadow-lg md:sticky md:bottom-4">
            <div className="text-sm font-bold uppercase tracking-wide text-white/80">{t("Ready to say")}</div>
            <p className="mt-1 text-3xl font-bold leading-snug">{selectedText}</p>
            <div className="mt-4">
              {speaking ? (
                <Button variant="amber" size="lg" onClick={stop} icon={<Square aria-hidden />}>
                  {t("Stop speaking")}
                </Button>
              ) : (
                <Button variant="amber" size="lg" onClick={() => say(selectedText)} icon={<Volume2 aria-hidden />}>
                  {t("Speak")}
                </Button>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
