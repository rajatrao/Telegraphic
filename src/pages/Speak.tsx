import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Eraser, Images, Loader2, Save, Sparkles, Square, Volume2 } from 'lucide-react'
import { useAppState } from '../hooks/useAppState'
import { useDebounce } from '../hooks/useDebounce'
import { useHybridAI } from '../hooks/useHybridAI'
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis'
import { loadDraft, saveDraft } from '../services/offlineService'
import { newId } from '../services/profileService'
import { TOPICS } from '../data/topics'
import { warmUpOnDevice } from '../services/aiService'
import { isFirebaseConfigured } from '../services/firebase'
import { SPEAK_SPEC } from '../hooks/useHybridAI'
import SentenceCard from '../components/suggestions/SentenceCard'
import ApprovalPanel from '../components/privacy/ApprovalPanel'
import WordFinder from '../components/speak/WordFinder'
import PictureBoard from '../components/speak/PictureBoard'
import ListenReply from '../components/speak/ListenReply'
import { Button, Notice } from '../components/common/ui'

export default function Speak() {
  const { privacy, profile, setProfile, display, refreshNano, nano } = useAppState()
  const [mode, setMode] = useState<'say' | 'reply'>('say')
  const [input, setInput] = useState('')
  const [topic, setTopic] = useState<string | null>(null)
  const [showPics, setShowPics] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [ownWords, setOwnWords] = useState('')
  const [saved, setSaved] = useState<string | null>(null)
  const ai = useHybridAI({ privacy, profile, refreshNano })
  const tts = useSpeechSynthesis(display.speechRate, display.voiceURI)
  const debounced = useDebounce(input, display.debounceMs)
  const lastAuto = useRef('')
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    loadDraft().then((d) => d && setInput(d))
  }, [])
  // Warm Gemini Nano on the device so the first suggestion isn't a cold start.
  useEffect(() => {
    if (nano === 'available' && isFirebaseConfigured) void warmUpOnDevice(SPEAK_SPEC)
  }, [nano])
  useEffect(() => {
    saveDraft(input).catch(() => {})
    setOwnWords(input.trim())
  }, [input])

  // Debounced automatic suggestions: only routes that stay on the device (see useHybridAI).
  useEffect(() => {
    const t = debounced.trim()
    if (!display.autoSuggest || !t || t === lastAuto.current) return
    if (t.split(/\s+/).length < 2 && t.length < 4) return
    lastAuto.current = t
    ai.generate(t, false)
  }, [debounced, display.autoSuggest]) // eslint-disable-line react-hooks/exhaustive-deps

  const topics = useMemo(
    () => (profile.vocabulary.length ? [{ id: 'mine', label: 'My words', words: profile.vocabulary }, ...TOPICS] : TOPICS),
    [profile.vocabulary],
  )
  const topicWords = useMemo(() => {
    const t = topics.find((x) => x.id === topic)
    if (!t) return []
    if (t.id === 'people' && profile.people.length) return [...profile.people.map((p) => p.name), ...t.words]
    if (t.id === 'places' && profile.places.length) return [...profile.places, ...t.words]
    return t.words
  }, [topic, profile, topics])

  function addWord(w: string) {
    setInput((cur) => (cur.trim() ? `${cur.trim()} ${w}` : w))
    inputRef.current?.focus()
  }

  function clearAll() {
    setInput('')
    lastAuto.current = ''
    setSelectedId(null)
    ai.clear()
    tts.stop()
    inputRef.current?.focus()
  }

  const selectedText =
    selectedId === 'own' ? ownWords : ai.suggestions.find((s) => s.id === selectedId)?.text ?? ''

  async function saveSelected() {
    const text = selectedText.trim()
    if (!text) return
    if (profile.savedSentences.some((s) => s.text === text)) {
      setSaved('Already in My Words.')
      return
    }
    await setProfile({ ...profile, savedSentences: [{ id: newId(), text, createdAt: Date.now() }, ...profile.savedSentences] })
    setSaved('Saved to My Words on this device.')
  }

  const loading = ai.status === 'loading'

  const tabs = (
    <div role="tablist" aria-label="Speak mode" className="mb-6 inline-flex rounded-2xl border-2 border-line bg-card p-1">
      {(
        [
          ['say', 'Say something'],
          ['reply', 'Reply to someone'],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          role="tab"
          type="button"
          aria-selected={mode === id}
          onClick={() => {
            tts.stop()
            setMode(id)
          }}
          className={`min-h-12 rounded-xl px-5 text-lg font-semibold ${mode === id ? 'bg-forest text-white' : 'text-forest hover:bg-sage-soft'}`}
        >
          {label}
        </button>
      ))}
    </div>
  )

  if (mode === 'reply')
    return (
      <>
        {tabs}
        <ListenReply say={tts.say} stop={tts.stop} speaking={tts.speaking} />
      </>
    )

  return (
    <>
    {tabs}
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <section aria-labelledby="speak-title" className="space-y-4">
        <h1 id="speak-title" className="text-3xl font-bold text-forest md:text-4xl">
          What do you want to say?
        </h1>
        <label className="block">
          <span className="sr-only">Type the words you want to say</span>
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                lastAuto.current = input.trim()
                ai.generate(input, true)
              }
            }}
            placeholder="Type the words you want to say..."
            rows={3}
            className="w-full rounded-3xl border-2 border-line bg-card p-5 text-3xl leading-snug shadow-[var(--shadow-soft)] placeholder:text-muted/70 focus:border-forest"
          />
        </label>

        <div className="flex flex-wrap gap-3">
          <Button size="lg" onClick={() => ((lastAuto.current = input.trim()), ai.generate(input, true))} disabled={!input.trim() || loading} icon={loading ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}>
            Suggest sentences
          </Button>
          <Button size="lg" variant="secondary" onClick={clearAll} disabled={!input && !ai.suggestions.length} icon={<Eraser aria-hidden />}>
            Clear
          </Button>
        </div>

        <div>
          <div role="group" aria-label="Word topics" className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={showPics}
              aria-controls="pics-title"
              onClick={() => setShowPics((v) => !v)}
              className={`inline-flex min-h-12 items-center gap-2 rounded-full border-2 px-4 text-lg font-semibold ${showPics ? 'border-amber bg-amber text-white' : 'border-amber/50 bg-card text-amber hover:border-amber'}`}
            >
              <Images size={20} aria-hidden /> Pictures
            </button>
            {topics.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={topic === t.id}
                onClick={() => setTopic((cur) => (cur === t.id ? null : t.id))}
                className={`min-h-12 rounded-full border-2 px-4 text-lg font-semibold ${topic === t.id ? 'border-forest bg-forest text-white' : 'border-line bg-card text-forest hover:border-forest'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          {topic && (
            <div role="group" aria-label="Add a word" className="mt-3 flex flex-wrap gap-2 rounded-3xl bg-sage-soft p-3">
              {topicWords.map((w) => (
                <button key={w} type="button" onClick={() => addWord(w)} className="min-h-12 rounded-2xl bg-card px-4 text-xl font-semibold text-ink shadow-sm hover:outline-2 hover:outline-forest">
                  + {w}
                </button>
              ))}
              {topic === 'people' && !profile.people.length && (
                <Link to="/my-words" className="min-h-12 self-center px-2 text-lg font-semibold text-forest underline">
                  Add your people in My Words
                </Link>
              )}
            </div>
          )}
        </div>

        <p className="text-base text-muted">
          {nano === 'available'
            ? 'Suggestions appear as you type, using Gemini Nano on this device.'
            : 'Gemini Nano is not ready on this device. Press "Suggest sentences" to continue.'}{' '}
          Nothing is ever spoken until you press Speak.
        </p>

        {showPics && <PictureBoard onPick={addWord} />}

        <WordFinder onPick={addWord} />
      </section>

      <section aria-labelledby="suggestions-title" aria-busy={loading} className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="suggestions-title" className="text-2xl font-bold text-forest">
            Suggestions
          </h2>
          {loading && (
            <span role="status" className="inline-flex items-center gap-2 text-lg text-muted">
              <Loader2 className="animate-spin" size={20} aria-hidden /> Finding sentences…
            </span>
          )}
        </div>

        {ai.pending && <ApprovalPanel {...ai.pending} mappingPreview={ai.pending.mapping} onApprove={ai.approve} onCancel={ai.cancel} />}
        {ai.message && ai.status !== 'loading' && <Notice tone={ai.status === 'error' ? 'error' : 'warn'}>{ai.message}</Notice>}

        {ai.suggestions.map((s, i) => (
          <SentenceCard
            key={s.id}
            label={`Suggestion ${i + 1} · ${s.style}`}
            text={s.text}
            selected={selectedId === s.id}
            onSelect={() => setSelectedId(s.id)}
            onChange={(t) => ai.updateSuggestion(s.id, t)}
            onSpeak={tts.say}
            meta={{ source: s.source, durationMs: s.durationMs, model: s.model, restored: s.restored }}
            stale={loading || (ai.forText !== '' && ai.forText !== input.replace(/\s+/g, ' ').trim())}
          />
        ))}

        {ownWords && (
          <SentenceCard
            label="Keep my original words"
            text={ownWords}
            selected={selectedId === 'own'}
            onSelect={() => setSelectedId('own')}
            onChange={setOwnWords}
            onSpeak={tts.say}
          />
        )}

        {ai.rejected.length > 0 && (
          <details className="rounded-2xl border border-line bg-cream p-4 text-base">
            <summary className="cursor-pointer text-lg font-semibold text-forest">
              {ai.rejected.length} suggestion{ai.rejected.length > 1 ? 's were' : ' was'} hidden because {ai.rejected.length > 1 ? 'they' : 'it'} changed your meaning
            </summary>
            <ul className="mt-2 list-disc space-y-1 pl-6">
              {ai.rejected.map((r, i) => (
                <li key={i}>
                  “{r.text}” — {r.reasons.join('; ')}
                </li>
              ))}
            </ul>
          </details>
        )}

        {selectedText && (
          <div className="z-30 rounded-3xl md:sticky border-2 border-forest bg-forest p-5 text-white shadow-lg md:bottom-4">
            <div className="text-sm font-bold uppercase tracking-wide text-white/80">Ready to say</div>
            <p className="mt-1 text-3xl font-bold leading-snug">{selectedText}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              {tts.speaking ? (
                <Button variant="amber" size="lg" onClick={tts.stop} icon={<Square aria-hidden />}>
                  Stop speaking
                </Button>
              ) : (
                <Button variant="amber" size="lg" onClick={() => tts.say(selectedText)} icon={<Volume2 aria-hidden />}>
                  Speak
                </Button>
              )}
              <Button variant="secondary" size="lg" onClick={saveSelected} icon={<Save aria-hidden />}>
                Save to My Words
              </Button>
            </div>
            {saved && <p className="mt-2 text-lg" role="status">{saved}</p>}
            {tts.error && <p className="mt-2 text-lg" role="alert">{tts.error}</p>}
          </div>
        )}
      </section>
    </div>
    </>
  )
}
