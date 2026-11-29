import { useT } from '../../hooks/useT'
import { useRef, useState } from 'react'
import { CloudUpload, ImagePlus, Loader2, ScanEye, X } from 'lucide-react'
import { useAppState } from '../../hooks/useAppState'
import { PICTURES } from '../../data/pictures'
import { getNanoImageAvailability, runInference, type ImageInput } from '../../services/aiService'
import { isFirebaseConfigured } from '../../services/firebase'
import { preparePhoto } from '../../services/imageService'
import { decideImageRoute, recordPrivacyEvent } from '../../services/privacyService'
import { PROMPTS, wordSchema } from '../../utils/promptBuilder'
import { track } from '../../services/analyticsService'
import { useLang } from '../../hooks/useT'
import { validateWordCandidates } from '../../utils/validation'
import type { InferenceResult } from '../../types/ai'
import type { RouteDecision } from '../../types/privacy'
import { Button, InferenceBadge, Notice } from '../common/ui'

const specFor = (lang: 'en' | 'es') => ({ systemInstruction: PROMPTS[lang].photo.system, schema: wordSchema, temperature: 0.2, image: true, lang })

/** Tap a picture to add its word, or let Gemini Nano find words in a photo, on the device. */
export default function PictureBoard({ onPick }: { onPick: (word: string) => void }) {
  const { privacy, profile } = useAppState()
  const t = useT()
  const lang = useLang()
  const [cat, setCat] = useState(PICTURES[0].id)
  const [photo, setPhoto] = useState<{ image: ImageInput; previewUrl: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [words, setWords] = useState<string[] | null>(null)
  const [meta, setMeta] = useState<InferenceResult | null>(null)
  const [msg, setMsg] = useState<{ tone: 'error' | 'warn'; text: string } | null>(null)
  const [approval, setApproval] = useState<RouteDecision | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const category = PICTURES.find((c) => c.id === cat) ?? PICTURES[0]
  const items =
    cat === 'people' && profile.people.length
      ? [...profile.people.map((p) => ({ word: p.name, es: p.name, Icon: null })), ...category.items]
      : category.items

  async function onFile(f: File | undefined) {
    setMsg(null)
    setWords(null)
    setMeta(null)
    setApproval(null)
    if (!f) return
    try {
      setPhoto(await preparePhoto(f))
    } catch {
      setMsg({ tone: 'error', text: t("This picture could not be opened. Try a JPEG or PNG photo.") })
    }
  }

  async function analyse(approvedRoute?: RouteDecision) {
    if (!photo) return
    setMsg(null)
    const route = approvedRoute ?? decideImageRoute(await getNanoImageAvailability(lang), privacy, isFirebaseConfigured)
    const log = (extra: { cloudAuthorized: boolean; cancelled: boolean; actualSource?: string; error?: string }) =>
      recordPrivacyEvent({ operation: 'speak', detectionRan: false, entityCount: 0, categories: [], redactedCount: 0, placeholdersRestored: 0, route: route.kind, requestedMode: route.mode, ...extra })
    if (route.kind === 'blocked' || !route.mode) {
      log({ cloudAuthorized: false, cancelled: false, error: 'blocked' })
      setMsg({ tone: 'warn', text: t(route.reason) })
      return
    }
    if (route.needsApproval && !approvedRoute) {
      setApproval(route)
      return
    }
    setApproval(null)
    setBusy(true)
    try {
      const result = await runInference({ ...specFor(lang), mode: route.mode }, PROMPTS[lang].photo.prompt, photo.image)
      const v = validateWordCandidates(result.text, new Set())
      log({ cloudAuthorized: route.mode !== 'only_on_device', cancelled: false, actualSource: result.actualSource, error: v.ok ? undefined : v.error })
      if (!v.ok) throw new Error(v.error)
      track('photo_words', { source: result.actualSource, lang })
      setWords(Array.from(new Set(v.words.map((w) => w.toLowerCase()))))
      setMeta(result)
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e)
      setMsg({ tone: 'error', text: /ONLY_ON_DEVICE|not available/i.test(m) ? t("Gemini Nano could not read this picture on this device. Nothing was sent to the cloud.") : m.slice(0, 160) })
    } finally {
      setBusy(false)
    }
  }

  function removePhoto() {
    setPhoto(null)
    setWords(null)
    setMeta(null)
    setApproval(null)
    setMsg(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <section aria-labelledby="pics-title" className="rounded-3xl border-2 border-line bg-cream p-4">
      <h2 id="pics-title" className="text-xl font-bold text-forest">
        {t("Pictures")}
      </h2>
      <div role="tablist" aria-label={t("Picture topics")} className="mt-2 flex flex-wrap gap-2">
        {PICTURES.map((c) => (
          <button
            key={c.id}
            role="tab"
            type="button"
            aria-selected={cat === c.id}
            onClick={() => setCat(c.id)}
            className={`min-h-11 rounded-full border-2 px-4 text-base font-semibold ${cat === c.id ? 'border-forest bg-forest text-white' : 'border-line bg-card text-forest hover:border-forest'}`}
          >
            {t(c.label)}
          </button>
        ))}
      </div>
      <div role="group" aria-label={t(category.label)} className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
        {items.map(({ word: en, es, Icon }) => {
          const word = lang === 'es' ? es : en
          return (
          <button
            key={en}
            type="button"
            onClick={() => onPick(word)}
            className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-line bg-card p-2 text-lg font-semibold text-ink hover:border-forest"
          >
            {Icon ? (
              <Icon size={34} className="text-forest" aria-hidden />
            ) : (
              <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-forest text-lg font-bold text-white">
                {word[0]}
              </span>
            )}
            {word}
          </button>
          )
        })}
      </div>

      <div className="mt-4 border-t border-line pt-4">
        <h3 className="text-lg font-bold text-forest">{t("Words from a photo")}</h3>
        <p className="text-base text-muted">{t("Gemini Nano looks at the photo on this device. Location data is removed and nothing is uploaded.")}</p>
        <input ref={fileRef} type="file" accept="image/*" className="sr-only" id="photo-input" onChange={(e) => onFile(e.target.files?.[0])} />
        {!photo ? (
          <Button className="mt-2" variant="secondary" onClick={() => fileRef.current?.click()} icon={<ImagePlus aria-hidden />}>
            {t("Take or choose a photo")}
          </Button>
        ) : (
          <div className="mt-2 flex flex-wrap items-start gap-3">
            <img src={photo.previewUrl} alt={t("The photo you chose")} className="h-28 w-auto rounded-2xl border border-line object-cover" />
            <div className="flex flex-col gap-2">
              <Button onClick={() => analyse()} disabled={busy} icon={busy ? <Loader2 className="animate-spin" aria-hidden /> : <ScanEye aria-hidden />}>
                {t("Find words in this photo")}
              </Button>
              <Button variant="ghost" size="sm" onClick={removePhoto} icon={<X size={18} aria-hidden />}>
                {t("Remove photo")}
              </Button>
            </div>
          </div>
        )}
        {approval && (
          <div className="mt-3 rounded-2xl border-2 border-amber bg-amber-soft/60 p-4">
            <p className="text-lg">{t(approval.reason)}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button onClick={() => analyse(approval)} icon={<CloudUpload aria-hidden />}>
                {t("Send this photo to the cloud")}
              </Button>
              <Button variant="secondary" onClick={() => setApproval(null)}>
                {t("Cancel, send nothing")}
              </Button>
            </div>
          </div>
        )}
        {msg && <div className="mt-3"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
        {words && meta && (
          <div className="mt-3" aria-live="polite">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-base text-muted">{t("Tap a word to add it.")}</span>
              <InferenceBadge source={meta.actualSource} durationMs={meta.durationMs} model={meta.modelVersion} />
            </div>
            <div role="group" aria-label={t('Words from the photo')} className="flex flex-wrap gap-2">
              {words.map((w) => (
                <button key={w} type="button" onClick={() => onPick(w)} className="min-h-12 rounded-2xl border-2 border-forest/30 bg-card px-4 text-xl font-semibold text-ink hover:border-forest">
                  + {w}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
