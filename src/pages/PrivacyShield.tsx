import { useState, useSyncExternalStore } from 'react'
import { Eraser, ScanSearch, ShieldCheck, Trash2 } from 'lucide-react'
import { useAppState } from '../hooks/useAppState'
import { usePrivacyShield } from '../hooks/usePrivacyShield'
import { clearPrivacyEvents, getPrivacyEvents, subscribePrivacy } from '../services/privacyService'
import { clearAllLocal } from '../services/offlineService'
import { deleteCloudData } from '../services/syncService'
import { Button, Card, Notice, PageHeader, Toggle } from '../components/common/ui'
import PrivacyNotice from '../components/privacy/PrivacyNotice'
import { analyticsAllowed, initAnalytics, setAnalyticsAllowed } from '../services/analyticsService'
import { CATEGORY_LABELS, PII_CATEGORIES } from '../types/pii'

const SAMPLE = 'Please tell Sarah Johnson that my phone number is 512-555-0198.'

export default function PrivacyShield() {
  const { privacy, setPrivacy, reloadProfile } = useAppState()
  const shield = usePrivacyShield()
  const [text, setText] = useState(SAMPLE)
  const [customDraft, setCustomDraft] = useState('')
  const [deleteMsg, setDeleteMsg] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const events = useSyncExternalStore(subscribePrivacy, getPrivacyEvents)
  const [analytics, setAnalytics] = useState(analyticsAllowed)

  const set = (patch: Partial<typeof privacy>) => setPrivacy({ ...privacy, ...patch })

  async function deleteEverything() {
    const cloud = await deleteCloudData().catch((e: unknown) => `Cloud copy could not be deleted: ${String(e).slice(0, 120)}`)
    await clearAllLocal()
    shield.clear()
    clearPrivacyEvents()
    await reloadProfile()
    setConfirmDelete(false)
    setDeleteMsg(`Deleted everything stored on this device. ${cloud}`)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Privacy Shield"
        subtitle="Finds personal details on this device and hides them before anything is allowed to reach Gemini Cloud. It helps, but it cannot catch everything."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-2xl font-bold text-forest">Where AI can run</h2>
          <Toggle
            checked={privacy.localOnly}
            onChange={(v) => set({ localOnly: v })}
            label="Local-only mode"
            description="Only Gemini Nano on this device. Prepare and cloud personalization are turned off."
          />
          <Toggle
            checked={privacy.allowCloudForSpeak}
            disabled={privacy.localOnly}
            onChange={(v) => set({ allowCloudForSpeak: v })}
            label="Speak may use Gemini Cloud"
            description="Only when Gemini Nano is not ready, only when you press Suggest, and personal details are hidden and shown to you first."
          />
          <Toggle
            checked={privacy.allowCloudForPrepare}
            disabled={privacy.localOnly}
            onChange={(v) => set({ allowCloudForPrepare: v })}
            label="Prepare may use Gemini Cloud"
            description="Phrase boards are written by Gemini Cloud from the scenario you type."
          />
          <Toggle
            checked={privacy.allowCloudPersonalization}
            disabled={privacy.localOnly}
            onChange={(v) => set({ allowCloudPersonalization: v })}
            label="Cloud personalization"
            description="My Words can ask Gemini Cloud for suggestions. You approve every change."
          />
          <Toggle
            checked={analytics}
            onChange={(v) => {
              setAnalyticsAllowed(v)
              setAnalytics(v)
              if (v) initAnalytics()
              else location.reload() // unloads Google Tag Manager
            }}
            label="Anonymous usage analytics"
            description="Google Tag Manager counts page views and which features are used (for example, on device or in the cloud). It never receives your words, suggestions, photos, speech or personal details."
          />
        </Card>

        <Card>
          <h2 className="text-2xl font-bold text-forest">What to look for</h2>
          <p className="text-base text-muted">Turning a type off means it will not be hidden. It does not give permission to send anything.</p>
          <div className="mt-2 grid sm:grid-cols-2">
            {PII_CATEGORIES.map((c) => (
              <Toggle
                key={c}
                checked={privacy.enabledCategories[c]}
                onChange={(v) => set({ enabledCategories: { ...privacy.enabledCategories, [c]: v } })}
                label={CATEGORY_LABELS[c]}
              />
            ))}
          </div>
          <form
            className="mt-3 flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              const t = customDraft.trim()
              if (t && !privacy.customTerms.includes(t)) set({ customTerms: [...privacy.customTerms, t] })
              setCustomDraft('')
            }}
          >
            <label className="flex-1">
              <span className="sr-only">Add a custom sensitive word</span>
              <input
                value={customDraft}
                onChange={(e) => setCustomDraft(e.target.value)}
                placeholder="Always hide this word…"
                className="min-h-12 w-full rounded-2xl border-2 border-line bg-white px-4 text-lg"
              />
            </label>
            <Button type="submit" variant="secondary" disabled={!customDraft.trim()}>
              Add
            </Button>
          </form>
          {privacy.customTerms.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {privacy.customTerms.map((t) => (
                <li key={t}>
                  <button
                    type="button"
                    onClick={() => set({ customTerms: privacy.customTerms.filter((x) => x !== t) })}
                    className="min-h-11 rounded-full bg-sage-soft px-4 text-lg"
                    aria-label={`Remove ${t}`}
                  >
                    {t} ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <h2 className="flex items-center gap-2 text-2xl font-bold text-forest">
          <ScanSearch aria-hidden /> Try it
        </h2>
        <p className="text-base text-muted">Runs only on this device. The sample uses a made-up name and a 555 test number.</p>
        <label className="mt-3 block">
          <span className="sr-only">Text to check</span>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} className="w-full rounded-2xl border-2 border-line bg-white p-4 text-xl" />
        </label>
        <div className="mt-3 flex flex-wrap gap-3">
          <Button onClick={() => shield.check(text)} icon={<ShieldCheck aria-hidden />} disabled={!text.trim()}>
            Check for personal details
          </Button>
          <Button variant="secondary" onClick={shield.clear} icon={<Eraser aria-hidden />} disabled={!shield.result}>
            Clear temporary mapping
          </Button>
        </div>
        {shield.result && (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="text-lg font-bold">Found {shield.result.entities.length}</h3>
              <ul className="mt-1 space-y-1 text-lg">
                {shield.result.entities.map((e, i) => (
                  <li key={i}>
                    <span className="rounded-full bg-amber-soft px-2 py-0.5 text-sm font-bold">{e.category}</span> {e.value}{' '}
                    <span className="text-sm text-muted">({e.method})</span>
                  </li>
                ))}
                {!shield.result.entities.length && <li className="text-muted">Nothing detected.</li>}
              </ul>
            </div>
            <div>
              <h3 className="text-lg font-bold">What the cloud would see</h3>
              <p className="mt-1 rounded-2xl bg-cream p-3 font-mono text-lg">{shield.result.redactedText}</p>
              <h3 className="mt-3 text-lg font-bold">Kept on this device (temporary)</h3>
              <ul className="mt-1 font-mono text-lg">
                {shield.result.mapping.map((m) => (
                  <li key={m.placeholder}>
                    {m.placeholder} = {m.value}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="text-2xl font-bold text-forest">Recent Privacy Shield activity</h2>
        <p className="text-base text-muted">Counts and categories only. Your words and the hidden values are never recorded here.</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-base">
            <thead className="text-sm uppercase text-muted">
              <tr>
                <th className="p-2">Time</th>
                <th className="p-2">Feature</th>
                <th className="p-2">Detected</th>
                <th className="p-2">Types</th>
                <th className="p-2">Hidden</th>
                <th className="p-2">Route</th>
                <th className="p-2">Cloud OK</th>
                <th className="p-2">Restored</th>
                <th className="p-2">Result</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.at + e.route} className="border-t border-line">
                  <td className="p-2">{new Date(e.at).toLocaleTimeString()}</td>
                  <td className="p-2">{e.operation}</td>
                  <td className="p-2">{e.entityCount}</td>
                  <td className="p-2">{e.categories.join(', ') || '—'}</td>
                  <td className="p-2">{e.redactedCount}</td>
                  <td className="p-2">
                    {e.operation === 'diagnostic' ? 'local check' : e.route}
                    {e.requestedMode ? ` (${e.requestedMode})` : ''}
                  </td>
                  <td className="p-2">{e.cloudAuthorized ? 'yes' : 'no'}</td>
                  <td className="p-2">{e.placeholdersRestored}</td>
                  <td className="p-2">{e.cancelled ? 'cancelled' : e.error ? `failed: ${e.error}` : e.actualSource ?? 'ok'}</td>
                </tr>
              ))}
              {!events.length && (
                <tr>
                  <td className="p-2 text-muted" colSpan={9}>
                    No activity yet in this session.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <PrivacyNotice />

      <Card className="border-danger/40">
        <h2 className="text-2xl font-bold text-danger">Delete my information</h2>
        <p className="text-lg">Removes My Words, saved sentences, phrase boards, drafts and settings from this browser, and the synced copy in Firebase if you have one.</p>
        {confirmDelete ? (
          <div className="mt-3 flex flex-wrap gap-3">
            <Button variant="danger" onClick={deleteEverything} icon={<Trash2 aria-hidden />}>
              Yes, delete everything
            </Button>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              Keep my information
            </Button>
          </div>
        ) : (
          <Button className="mt-3" variant="danger" onClick={() => setConfirmDelete(true)} icon={<Trash2 aria-hidden />}>
            Delete stored information
          </Button>
        )}
        {deleteMsg && (
          <div className="mt-3">
            <Notice tone="ok">{deleteMsg}</Notice>
          </div>
        )}
      </Card>
    </div>
  )
}
