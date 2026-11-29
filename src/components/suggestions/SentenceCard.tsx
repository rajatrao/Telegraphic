import { useT } from '../../hooks/useT'
import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Pencil, Volume2 } from 'lucide-react'
import { Button, InferenceBadge } from '../common/ui'
import type { ActualSource } from '../../types/ai'

interface Props {
  text: string
  label: string
  selected: boolean
  onSelect: () => void
  onChange: (t: string) => void
  onSpeak: (t: string) => void
  meta?: { source: ActualSource; durationMs: number; model?: string; restored?: boolean }
  stale?: boolean
}

export default function SentenceCard({ text, label, selected, onSelect, onChange, onSpeak, meta, stale }: Props) {
  const t = useT()
  const [editing, setEditing] = useState(false)
  const [copied, setCopied] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (editing) ref.current?.focus()
  }, [editing])

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }

  return (
    <article
      aria-label={label}
      className={`rounded-3xl border-2 bg-card p-5 shadow-[var(--shadow-soft)] transition-opacity ${selected ? 'border-forest' : 'border-line'} ${stale ? 'opacity-60' : ''}`}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold uppercase tracking-wide text-muted">{label}</span>
        {meta && <InferenceBadge source={meta.source} durationMs={meta.durationMs} model={meta.model} />}
        {meta?.restored && <span className="rounded-full bg-sage-soft px-3 py-1 text-sm font-semibold text-forest">{t('Names restored on this device')}</span>}
      </div>
      {editing ? (
        <label className="block">
          <span className="sr-only">{t("Edit sentence")}</span>
          <textarea
            ref={ref}
            value={text}
            onChange={(e) => onChange(e.target.value)}
            rows={2}
            className="w-full rounded-2xl border-2 border-forest/40 bg-white p-3 text-2xl leading-snug"
          />
        </label>
      ) : (
        <p className="text-2xl font-semibold leading-snug md:text-3xl">{text}</p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant={selected ? 'primary' : 'secondary'} size="sm" onClick={onSelect} aria-pressed={selected} icon={<Check size={18} aria-hidden />}>
          {selected ? t("Selected") : t("Select")}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setEditing((e) => !e)} icon={<Pencil size={18} aria-hidden />} aria-pressed={editing}>
          {editing ? t("Done") : t("Edit")}
        </Button>
        <Button variant="amber" size="sm" onClick={() => onSpeak(text)} disabled={!text.trim()} icon={<Volume2 size={18} aria-hidden />}>
          {t("Speak")}
        </Button>
        <Button variant="ghost" size="sm" onClick={copy} icon={<Copy size={18} aria-hidden />}>
          {copied ? t("Copied") : t("Copy")}
        </Button>
      </div>
    </article>
  )
}
