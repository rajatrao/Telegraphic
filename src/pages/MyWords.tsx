import { useT } from '../hooks/useT'
import { useState } from 'react'
import { Download, Loader2, Plus, Sparkles, Trash2, Volume2, X } from 'lucide-react'
import { useAppState } from '../hooks/useAppState'
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis'
import { exportProfileJson, knownNames, newId } from '../services/profileService'
import { executeGuarded, finishGuarded, logGuarded, prepareGuarded, type GuardedRequest } from '../services/guardedAI'
import { restore } from '../services/piiRedactionService'
import { buildPersonalizePrompt, PROMPTS, personalizeSchema } from '../utils/promptBuilder'
import { validateProfileSuggestions, type ProfileSuggestions } from '../utils/validation'
import { Button, Card, InferenceBadge, Notice, PageHeader, Toggle } from '../components/common/ui'
import ApprovalPanel from '../components/privacy/ApprovalPanel'
import type { InferenceResult } from '../types/ai'
import type { Profile, StylePreference } from '../types/user'

function ListEditor({ label, items, onChange, placeholder }: { label: string; items: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const t = useT()
  const [draft, setDraft] = useState('')
  return (
    <div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          const t = draft.trim()
          if (t && !items.includes(t)) onChange([...items, t])
          setDraft('')
        }}
      >
        <label className="flex-1">
          <span className="sr-only">{label}</span>
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={placeholder} className="min-h-12 w-full rounded-2xl border-2 border-line bg-white px-4 text-lg" />
        </label>
        <Button type="submit" variant="secondary" disabled={!draft.trim()} icon={<Plus size={18} aria-hidden />}>
          {t("Add")}
        </Button>
      </form>
      <ul className="mt-3 flex flex-wrap gap-2">
        {items.map((t) => (
          <li key={t}>
            <button type="button" onClick={() => onChange(items.filter((x) => x !== t))} aria-label={`Remove ${t}`} className="min-h-11 rounded-full bg-sage-soft px-4 text-lg">
              {t} <span aria-hidden>✕</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function MyWords() {
  const t = useT()
  const { profile, setProfile, privacy, setPrivacy, nano, display, online } = useAppState()
  const tts = useSpeechSynthesis(display.speechRate, display.voiceURI, display.language)
  const [name, setName] = useState('')
  const [relation, setRelation] = useState('')
  const [pending, setPending] = useState<GuardedRequest | null>(null)
  const [busy, setBusy] = useState(false)
  const [sugg, setSugg] = useState<(ProfileSuggestions & { result: InferenceResult }) | null>(null)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'warn' | 'error'; text: string } | null>(null)

  const save = (p: Partial<Profile>) => setProfile({ ...profile, ...p })

  function exportData() {
    const blob = new Blob([exportProfileJson(profile)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `telegraphic-my-words-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  function startPersonalize() {
    setMsg(null)
    if (!online) return setMsg({ tone: 'warn', text: 'Cloud personalization needs an internet connection.' })
    const sentences = profile.savedSentences.map((s) => s.text)
    if (!sentences.length) return setMsg({ tone: 'warn', text: t("Save a few sentences from Speak first.") })
    const g = prepareGuarded('personalize', buildPersonalizePrompt(sentences), privacy, nano === 'checking' ? 'unavailable' : nano, knownNames(profile), display.language)
    if (g.route.kind === 'blocked') return setMsg({ tone: 'warn', text: t(g.route.reason) })
    if (g.route.needsApproval) return setPending(g)
    void run(g, false)
  }

  async function run(g: GuardedRequest, approved: boolean) {
    setPending(null)
    setBusy(true)
    try {
      const result = await executeGuarded(g, { systemInstruction: PROMPTS[display.language].personalize, schema: personalizeSchema, temperature: 0.3, lang: display.language }, approved)
      const v = validateProfileSuggestions(result.text)
      if (!v.ok || !v.value) throw new Error(v.error)
      let restored = 0
      const phrases = v.value.phrases.flatMap((p) => {
        if (g.route.kind !== 'cloud-redacted') return [p]
        const r = restore(p, g.redaction)
        restored += r.restoredCount
        return r.ok ? [r.text] : []
      })
      const value = { ...v.value, phrases, vocabulary: v.value.vocabulary.filter((w) => !profile.vocabulary.includes(w)) }
      logGuarded(g, { cloudAuthorized: true, restored, cancelled: false, result })
      setSugg({ ...value, result })
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e)
      logGuarded(g, { cloudAuthorized: approved, restored: 0, cancelled: false, error: m })
      setMsg({ tone: 'error', text: m })
    } finally {
      finishGuarded(g)
      setBusy(false)
    }
  }

  async function acceptSuggestion(kind: 'vocabulary' | 'phrases' | 'style', value: string) {
    if (!sugg) return
    if (kind === 'style') {
      await save({ style: value as StylePreference })
      setSugg({ ...sugg, style: undefined })
    } else if (kind === 'vocabulary') {
      await save({ vocabulary: [...profile.vocabulary, value] })
      setSugg({ ...sugg, vocabulary: sugg.vocabulary.filter((x) => x !== value) })
    } else {
      await save({ preferredPhrases: [...profile.preferredPhrases, value] })
      setSugg({ ...sugg, phrases: sugg.phrases.filter((x) => x !== value) })
    }
  }
  function rejectSuggestion(kind: 'vocabulary' | 'phrases' | 'style', value: string) {
    if (!sugg) return
    if (kind === 'style') setSugg({ ...sugg, style: undefined })
    else setSugg({ ...sugg, [kind]: sugg[kind].filter((x) => x !== value) })
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t("My Words")} subtitle={t("People, places and phrases that help Telegraphic sound like you. Stored on this device. You decide what is kept.")} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-2xl font-bold text-forest">{t("People")}</h2>
          <form
            className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
            onSubmit={async (e) => {
              e.preventDefault()
              if (!name.trim()) return
              await save({ people: [...profile.people, { id: newId(), name: name.trim(), relation: relation.trim() || undefined }] })
              setName('')
              setRelation('')
            }}
          >
            <label>
              <span className="sr-only">Name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Name, e.g. Sarah")} className="min-h-12 w-full rounded-2xl border-2 border-line bg-white px-4 text-lg" />
            </label>
            <label>
              <span className="sr-only">Who they are to you</span>
              <input value={relation} onChange={(e) => setRelation(e.target.value)} placeholder={t("Who, e.g. daughter")} className="min-h-12 w-full rounded-2xl border-2 border-line bg-white px-4 text-lg" />
            </label>
            <Button type="submit" variant="secondary" disabled={!name.trim()} icon={<Plus size={18} aria-hidden />}>
              {t("Add")}
            </Button>
          </form>
          <ul className="mt-3 divide-y divide-line">
            {profile.people.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2 text-xl">
                <span className="font-semibold">{p.name}</span>
                {p.relation && <span className="text-muted">— {p.relation}</span>}
                <Button className="ml-auto" variant="ghost" size="sm" aria-label={`Remove ${p.name}`} onClick={() => save({ people: profile.people.filter((x) => x.id !== p.id) })} icon={<Trash2 size={18} aria-hidden />} />
              </li>
            ))}
            {!profile.people.length && <li className="py-2 text-lg text-muted">{t("No people yet. Names here are always treated as private by Privacy Shield.")}</li>}
          </ul>
        </Card>

        <Card>
          <h2 className="text-2xl font-bold text-forest">{t("Places")}</h2>
          <div className="mt-3">
            <ListEditor label="Add a place" placeholder={t("e.g. Home, coffee shop")} items={profile.places} onChange={(places) => save({ places })} />
          </div>
          <h2 className="mt-6 text-2xl font-bold text-forest">{t("How I like to talk")}</h2>
          <div role="radiogroup" aria-label="Sentence style" className="mt-3 flex flex-wrap gap-2">
            {(
              [
                ['natural', t("Natural conversation")],
                ['simple', t("Simple sentences")],
                ['short', t("Short responses")],
              ] as const
            ).map(([v, l]) => (
              <button key={v} type="button" role="radio" aria-checked={profile.style === v} onClick={() => save({ style: v })} className={`min-h-12 rounded-full border-2 px-4 text-lg font-semibold ${profile.style === v ? 'border-forest bg-forest text-white' : 'border-line bg-card text-forest'}`}>
                {t(l)}
              </button>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="text-2xl font-bold text-forest">{t("Words I use often")}</h2>
          <p className="text-base text-muted">{t("These appear as quick-add chips on Speak.")}</p>
          <div className="mt-3">
            <ListEditor label="Add a word" placeholder={t("e.g. garden, crossword")} items={profile.vocabulary} onChange={(vocabulary) => save({ vocabulary })} />
          </div>
          <h2 className="mt-6 text-2xl font-bold text-forest">{t("Phrases I like")}</h2>
          <div className="mt-3">
            <ListEditor label="Add a phrase" placeholder={t("e.g. \"Give me a moment.\"")} items={profile.preferredPhrases} onChange={(preferredPhrases) => save({ preferredPhrases })} />
          </div>
        </Card>

        <Card>
          <h2 className="text-2xl font-bold text-forest">{t("Saved sentences")}</h2>
          <ul className="mt-3 space-y-2">
            {profile.savedSentences.map((s) => (
              <li key={s.id} className="flex items-center gap-2 rounded-2xl bg-cream p-2">
                <button type="button" onClick={() => tts.say(s.text)} className="flex min-h-12 flex-1 items-center gap-3 px-2 text-left text-xl font-semibold">
                  <Volume2 size={22} className="shrink-0 text-amber" aria-hidden />
                  {s.text}
                </button>
                <Button variant="ghost" size="sm" aria-label="Delete saved sentence" onClick={() => save({ savedSentences: profile.savedSentences.filter((x) => x.id !== s.id) })} icon={<Trash2 size={18} aria-hidden />} />
              </li>
            ))}
            {!profile.savedSentences.length && <li className="text-lg text-muted">{t("Choose a sentence on Speak and press “Save to My Words”.")}</li>}
          </ul>
        </Card>
      </div>

      <Card>
        <h2 className="text-2xl font-bold text-forest">{t("Personalize with Gemini Cloud (optional)")}</h2>
        <p className="mt-1 text-lg">
          Sends only your <strong>saved sentences</strong>, with names and other personal details hidden, so Gemini Cloud can suggest words and phrases. You approve each suggestion. Nothing changes on its own.
        </p>
        <Toggle checked={privacy.allowCloudPersonalization && !privacy.localOnly} disabled={privacy.localOnly} onChange={(v) => setPrivacy({ ...privacy, allowCloudPersonalization: v })} label={t("Allow cloud personalization")} />
        <Button className="mt-2" disabled={busy || !privacy.allowCloudPersonalization || privacy.localOnly} onClick={startPersonalize} icon={busy ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}>
          {t("Suggest updates")}
        </Button>
        <div className="mt-3 space-y-3">
          {pending && (
            <ApprovalPanel
              redactedText={pending.redaction.redactedText}
              categories={Array.from(new Set(pending.entities.map((e) => e.category)))}
              count={pending.entities.length}
              reason={t(pending.route.reason)}
              mappingPreview={Array.from(pending.redaction.mapping, ([placeholder, value]) => ({ placeholder, value }))}
              onApprove={() => run(pending, true)}
              onCancel={() => {
                logGuarded(pending, { cloudAuthorized: false, restored: 0, cancelled: true })
                finishGuarded(pending)
                setPending(null)
                setMsg({ tone: 'ok', text: 'Cancelled. Nothing was sent.' })
              }}
            />
          )}
          {msg && <Notice tone={msg.tone}>{t(msg.text)}</Notice>}
          {sugg && (
            <div className="space-y-3 rounded-2xl border border-line bg-cream p-4">
              <InferenceBadge source={sugg.result.actualSource} durationMs={sugg.result.durationMs} model={sugg.result.modelVersion} />
              <p className="text-base text-muted">{t("These are AI suggestions, not facts about you. Keep only what is right.")}</p>
              {[
                ...sugg.vocabulary.map((v) => ['vocabulary', v] as const),
                ...sugg.phrases.map((v) => ['phrases', v] as const),
                ...(sugg.style && sugg.style !== profile.style ? [['style', sugg.style] as const] : []),
              ].map(([k, v]) => (
                <div key={k + v} className="flex flex-wrap items-center gap-2 rounded-xl bg-card p-2">
                  <span className="rounded-full bg-sage-soft px-2 py-0.5 text-sm font-bold">{k === 'phrases' ? 'phrase' : k === 'vocabulary' ? 'word' : 'style'}</span>
                  <span className="flex-1 text-lg">{v}</span>
                  <Button size="sm" onClick={() => acceptSuggestion(k, v)}>
                    {t("Keep")}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => rejectSuggestion(k, v)} icon={<X size={16} aria-hidden />}>
                    {t("No")}
                  </Button>
                </div>
              ))}
              {!sugg.vocabulary.length && !sugg.phrases.length && !(sugg.style && sugg.style !== profile.style) && <p className="text-lg">{t("All suggestions reviewed.")}</p>}
            </div>
          )}
        </div>
      </Card>

      <Card>
        <h2 className="text-2xl font-bold text-forest">{t("My data")}</h2>
        <div className="mt-3 flex flex-wrap gap-3">
          <Button variant="secondary" onClick={exportData} icon={<Download aria-hidden />}>
            {t("Export My Words")}
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              await save({ people: [], places: [], preferredPhrases: [], vocabulary: [], savedSentences: [] })
              setMsg({ tone: 'ok', text: t("My Words cleared on this device.") })
            }}
            icon={<Trash2 aria-hidden />}
          >
            {t("Clear My Words")}
          </Button>
        </div>
        <p className="mt-2 text-base text-muted">{t("To delete everything, including phrase boards and any synced copy, use Privacy Shield.")}</p>
      </Card>
    </div>
  )
}
