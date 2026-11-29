import { useT } from '../hooks/useT'
import { useState, useSyncExternalStore } from 'react'
import { CloudUpload, RefreshCw, Volume2 } from 'lucide-react'
import { useAppState } from '../hooks/useAppState'
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis'
import { isFirebaseConfigured } from '../services/firebase'
import { disableSync, enableSync, getSyncSnapshot, subscribeSync, syncEnabled, syncNow } from '../services/syncService'
import { Button, Card, Notice, PageHeader, Toggle } from '../components/common/ui'

export default function Settings() {
  const t = useT()
  const { display, setDisplay, online } = useAppState()
  const tts = useSpeechSynthesis(display.speechRate, display.voiceURI, display.language)
  const sync = useSyncExternalStore(subscribeSync, getSyncSnapshot)
  const [syncMsg, setSyncMsg] = useState<string | null>(null)
  const set = (p: Partial<typeof display>) => setDisplay({ ...display, ...p })

  return (
    <div className="space-y-6">
      <PageHeader title={t("Settings")} subtitle={t("Make Telegraphic comfortable for you.")} />
      <Card className="mb-6">
        <h2 className="text-2xl font-bold text-forest">{t('Language')}</h2>
        <p className="text-base text-muted">{t('Telegraphic and Gemini Nano will use this language for text, suggestions and speech.')}</p>
        <div role="radiogroup" aria-label={t('Language')} className="mt-3 flex flex-wrap gap-2">
          {(
            [
              ['en', 'English'],
              ['es', 'Español'],
            ] as const
          ).map(([v, l]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={display.language === v}
              lang={v}
              onClick={() => set({ language: v, voiceURI: null })}
              className={`min-h-12 rounded-full border-2 px-5 text-lg font-semibold ${display.language === v ? 'border-forest bg-forest text-white' : 'border-line bg-card text-forest'}`}
            >
              {l}
            </button>
          ))}
        </div>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-2xl font-bold text-forest">{t("Reading")}</h2>
          <label className="mt-3 block">
            <span className="text-lg font-semibold">{t('Text size: {n}%', { n: Math.round(display.textScale * 100) })}</span>
            <input type="range" min={1} max={1.6} step={0.05} value={display.textScale} onChange={(e) => set({ textScale: Number(e.target.value) })} className="mt-2 h-8 w-full accent-[var(--color-forest)]" />
          </label>
          <Toggle checked={display.highContrast} onChange={(v) => set({ highContrast: v })} label={t("High contrast")} description={t("Pure white background and darker text.")} />
        </Card>

        <Card>
          <h2 className="text-2xl font-bold text-forest">{t("Speech")}</h2>
          {!tts.supported && <Notice tone="warn">{t("This browser cannot read text aloud. You can still show sentences in large text.")}</Notice>}
          <label className="mt-3 block">
            <span className="text-lg font-semibold">{t('Speaking speed: {n}×', { n: display.speechRate.toFixed(2) })}</span>
            <input type="range" min={0.5} max={1.5} step={0.05} value={display.speechRate} onChange={(e) => set({ speechRate: Number(e.target.value) })} className="mt-2 h-8 w-full accent-[var(--color-forest)]" />
          </label>
          <label className="mt-3 block">
            <span className="text-lg font-semibold">{t("Voice")}</span>
            <select value={display.voiceURI ?? ''} onChange={(e) => set({ voiceURI: e.target.value || null })} className="mt-2 min-h-12 w-full rounded-2xl border-2 border-line bg-white px-3 text-lg">
              <option value="">{t("Browser default")}</option>
              {tts.voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang}){v.localService ? '' : ' · online voice'}
                </option>
              ))}
            </select>
          </label>
          <Button className="mt-3" variant="amber" onClick={() => tts.say(t("Hello. This is how I will sound."))} disabled={!tts.supported} icon={<Volume2 aria-hidden />}>
            {t("Test voice")}
          </Button>
        </Card>

        <Card>
          <h2 className="text-2xl font-bold text-forest">{t("Suggestions")}</h2>
          <Toggle checked={display.autoSuggest} onChange={(v) => set({ autoSuggest: v })} label={t("Suggest while I type")} description={t("Only on this device with Gemini Nano. The cloud is never used automatically.")} />
          <label className="mt-3 block">
            <span className="text-lg font-semibold">{t('Wait after typing: {n} ms', { n: display.debounceMs })}</span>
            <input type="range" min={300} max={2000} step={100} value={display.debounceMs} onChange={(e) => set({ debounceMs: Number(e.target.value) })} className="mt-2 h-8 w-full accent-[var(--color-forest)]" />
          </label>
        </Card>

        <Card>
          <h2 className="text-2xl font-bold text-forest">Backup and sync</h2>
          <p className="text-lg">Saves approved phrase boards and My Words to your own private Firebase space, using an anonymous account. Typed words and hidden values are never synced.</p>
          <p className="mt-2 text-base text-muted">
            Status: {sync.status}
            {sync.lastSyncedAt ? ` · last synchronized ${new Date(sync.lastSyncedAt).toLocaleTimeString()}` : ''}
            {sync.lastError ? ` · ${sync.lastError}` : ''}
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            {syncEnabled() ? (
              <>
                <Button variant="secondary" disabled={!online} onClick={() => syncNow()} icon={<RefreshCw aria-hidden />}>
                  Sync now
                </Button>
                <Button variant="ghost" onClick={() => disableSync()}>
                  Turn off sync
                </Button>
              </>
            ) : (
              <Button
                disabled={!isFirebaseConfigured || !online}
                onClick={async () => {
                  try {
                    await enableSync()
                    setSyncMsg('Sync is on.')
                  } catch (e) {
                    setSyncMsg(`Could not turn on sync: ${e instanceof Error ? e.message : String(e)}`)
                  }
                }}
                icon={<CloudUpload aria-hidden />}
              >
                Turn on sync
              </Button>
            )}
          </div>
          {syncMsg && <p className="mt-2 text-lg">{syncMsg}</p>}
        </Card>
      </div>
      <p className="text-base text-muted">{t("Telegraphic is a communication aid. It is not a medical device and does not provide therapy or treatment.")}</p>
    </div>
  )
}
