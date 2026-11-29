import { useT } from '../../hooks/useT'
import { CloudUpload, ShieldCheck, X } from 'lucide-react'
import { Button } from '../common/ui'
import { track } from '../../services/analyticsService'
import { CATEGORY_LABELS, type PiiCategory } from '../../types/pii'

interface Props {
  redactedText: string
  categories: string[]
  count: number
  reason: string
  onApprove: () => void
  onCancel: () => void
  /** Local-only mapping view: shown only on this screen, never logged or sent. */
  mappingPreview?: { placeholder: string; value: string }[]
}

export default function ApprovalPanel({ redactedText, categories, count, reason, onApprove, onCancel, mappingPreview }: Props) {
  const t = useT()
  return (
    <section aria-labelledby="approval-title" className="rounded-3xl border-2 border-amber bg-amber-soft/60 p-5">
      <h2 id="approval-title" className="flex items-center gap-2 text-2xl font-bold text-ink">
        <ShieldCheck aria-hidden /> {t('Privacy Shield: check before sending')}
      </h2>
      <p className="mt-2 text-lg">{t(reason)}</p>
      <p className="mt-3 text-lg">
        {t(count === 1 ? 'Found {n} personal detail:' : 'Found {n} personal details:', { n: count })}{' '}
        {categories.map((c) => t(CATEGORY_LABELS[c as PiiCategory] ?? c)).join(', ')}.
      </p>
      <div className="mt-4">
        <div className="text-sm font-bold uppercase tracking-wide text-muted">{t("This is exactly what Gemini Cloud will receive")}</div>
        <p className="mt-1 rounded-2xl border border-line bg-white p-4 font-mono text-xl">{redactedText}</p>
      </div>
      {mappingPreview && mappingPreview.length > 0 && (
        <div className="mt-4">
          <div className="text-sm font-bold uppercase tracking-wide text-muted">{t("Kept on this device only")}</div>
          <ul className="mt-1 grid gap-1 rounded-2xl border border-line bg-white p-4 text-lg">
            {mappingPreview.map((m) => (
              <li key={m.placeholder}>
                <code>{m.placeholder}</code> = {m.value}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-3">
        <Button onClick={() => (track('cloud_approval', { decision: 'approved' }), onApprove())} icon={<CloudUpload aria-hidden />}>
          {t("Send hidden version to cloud")}
        </Button>
        <Button variant="secondary" onClick={() => (track('cloud_approval', { decision: 'cancelled' }), onCancel())} icon={<X aria-hidden />}>
          {t("Cancel, send nothing")}
        </Button>
      </div>
    </section>
  )
}
