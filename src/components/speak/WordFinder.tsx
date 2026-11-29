import { useT } from '../../hooks/useT'
import { useState } from 'react'
import { Loader2, Search } from 'lucide-react'
import { useGuardedTask, type ParsedTask } from '../../hooks/useGuardedTask'
import { restore } from '../../services/piiRedactionService'
import type { GuardedRequest } from '../../services/guardedAI'
import { buildWordPrompt, PROMPTS, wordSchema } from '../../utils/promptBuilder'
import { useLang } from '../../hooks/useT'
import { validateWordCandidates } from '../../utils/validation'
import { Button, InferenceBadge, Notice } from '../common/ui'
import ApprovalPanel from '../privacy/ApprovalPanel'

const SPECS = {
  en: { systemInstruction: PROMPTS.en.word.system, examples: PROMPTS.en.word.examples, schema: wordSchema, temperature: 0.3, lang: 'en' as const },
  es: { systemInstruction: PROMPTS.es.word.system, examples: PROMPTS.es.word.examples, schema: wordSchema, temperature: 0.3, lang: 'es' as const },
}

function parseWords(raw: string, g: GuardedRequest): ParsedTask<string[]> {
  const allowed = new Set([...g.redaction.mapping.keys(), ...g.redaction.preexistingTokens])
  const v = validateWordCandidates(raw, allowed)
  if (!v.ok) return { ok: false, error: v.error }
  if (g.route.kind !== 'cloud-redacted') return { ok: true, value: v.words }
  let restored = 0
  const words = v.words.flatMap((w) => {
    const r = restore(w, g.redaction)
    restored += r.restoredCount
    return r.ok ? [r.text] : []
  })
  return words.length ? { ok: true, value: words, restored } : { ok: false, error: 'No usable words came back.' }
}

/** "Can't find a word?" Describe it, and Gemini Nano offers candidates to add to the sentence. */
export default function WordFinder({ onPick }: { onPick: (word: string) => void }) {
  const t = useT()
  const [desc, setDesc] = useState('')
  const lang = useLang()
  const task = useGuardedTask(SPECS[lang], parseWords, 'word_found')
  const loading = task.status === 'loading'

  return (
    <section aria-labelledby="wf-title" className="rounded-3xl border-2 border-line bg-cream p-4">
      <h2 id="wf-title" className="flex items-center gap-2 text-xl font-bold text-forest">
        <Search size={20} aria-hidden /> {t('Can’t find a word?')}
      </h2>
      <form
        className="mt-2 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (desc.trim()) task.run(buildWordPrompt(desc))
        }}
      >
        <label className="min-w-0 flex-1">
          <span className="sr-only">{t("Describe the word you are looking for")}</span>
          <input
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder={t("Describe it… e.g. the thing you drink from")}
            className="min-h-12 w-full rounded-2xl border-2 border-line bg-white px-4 text-lg"
          />
        </label>
        <Button type="submit" variant="secondary" disabled={!desc.trim() || loading} icon={loading ? <Loader2 className="animate-spin" size={18} aria-hidden /> : <Search size={18} aria-hidden />}>
          {t("Find words")}
        </Button>
      </form>
      {task.pending && <div className="mt-3"><ApprovalPanel {...task.pending} mappingPreview={task.pending.mapping} onApprove={task.approve} onCancel={task.cancel} /></div>}
      {task.message && <div className="mt-3"><Notice tone={task.status === 'error' ? 'error' : 'warn'}>{t(task.message)}</Notice></div>}
      {task.value && task.meta && (
        <div className="mt-3" aria-live="polite">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="text-base text-muted">{t("Is it one of these? Tap to add it.")}</span>
            <InferenceBadge source={task.meta.actualSource} durationMs={task.meta.durationMs} model={task.meta.modelVersion} />
          </div>
          <div role="group" aria-label={t('Word candidates')} className="flex flex-wrap gap-2">
            {task.value.map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => {
                  onPick(w)
                  task.clear()
                  setDesc('')
                }}
                className="min-h-12 rounded-2xl border-2 border-forest/30 bg-card px-4 text-xl font-semibold text-ink hover:border-forest"
              >
                + {w}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
