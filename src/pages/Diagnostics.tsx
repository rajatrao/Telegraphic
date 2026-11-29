import { useState, useSyncExternalStore } from 'react'
import { Cloud, Cpu, Download, KeyRound, Loader2, ShieldCheck, Shuffle } from 'lucide-react'
import { useAppState } from '../hooks/useAppState'
import { browserInfo, cloudModelName, initNano, testAppCheck, testInference, testPrivacyShield, type DiagResult } from '../services/diagnosticsService'
import { getAppCheckStatus, isFirebaseConfigured } from '../services/firebase'
import { getPrivacyEvents, subscribePrivacy } from '../services/privacyService'
import { getSyncSnapshot, subscribeSync } from '../services/syncService'
import { Button, Card, PageHeader } from '../components/common/ui'

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex flex-wrap justify-between gap-2 border-b border-line py-2 text-lg last:border-0">
      <dt className="text-muted">{k}</dt>
      <dd className="font-semibold">{v}</dd>
    </div>
  )
}

export default function Diagnostics() {
  const { nano, refreshNano, online, privacy } = useAppState()
  const [busy, setBusy] = useState<string | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [results, setResults] = useState<DiagResult[]>([])
  const events = useSyncExternalStore(subscribePrivacy, getPrivacyEvents)
  const sync = useSyncExternalStore(subscribeSync, getSyncSnapshot)
  const lastEvent = events.find((e) => e.operation !== 'diagnostic') ?? events[0]

  async function run(label: string, fn: () => Promise<DiagResult>) {
    setBusy(label)
    try {
      const r = await fn()
      setResults((x) => [r, ...x])
    } finally {
      setBusy(null)
      refreshNano()
    }
  }

  const last = results[0]

  return (
    <div className="space-y-6">
      <PageHeader title="Hybrid AI diagnostics" subtitle="Every button runs a real test. Test prompts are fixed and fictional, so none of your words are used or shown." />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 text-2xl font-bold text-forest">This device</h2>
          <dl>
            <Row k="Browser" v={browserInfo()} />
            <Row k="Gemini Nano availability" v={nano} />
            {progress !== null && <Row k="Model download" v={`${(progress * 100).toFixed(1)}%`} />}
            <Row k="Firebase configured" v={isFirebaseConfigured ? 'yes' : 'no (.env missing)'} />
            <Row k="App Check" v={isFirebaseConfigured ? getAppCheckStatus() : 'not configured'} />
            <Row k="Cloud model requested" v={cloudModelName} />
            <Row k="Network" v={online ? 'online' : 'offline'} />
            <Row k="Firestore sync" v={`${sync.status}${sync.lastSyncedAt ? ` · last ${new Date(sync.lastSyncedAt).toLocaleTimeString()}` : ''}`} />
          </dl>
        </Card>
        <Card>
          <h2 className="mb-2 text-2xl font-bold text-forest">Last request</h2>
          <dl>
            <Row k="Requested mode" v={last?.requestedMode ?? lastEvent?.requestedMode ?? '—'} />
            <Row k="Actual inference source" v={last?.actualSource ?? lastEvent?.actualSource ?? '—'} />
            <Row k="Model identifier" v={last ? (last.model ?? 'not reported by SDK') : '—'} />
            <Row k="Measured duration" v={last?.durationMs !== undefined ? `${Math.round(last.durationMs)} ms` : '—'} />
            <Row k="Result" v={last ? (last.ok ? 'success' : 'failed') : '—'} />
            <Row k="PII detection ran" v={lastEvent ? (lastEvent.detectionRan ? 'yes' : 'no') : '—'} />
            <Row k="Entities / redacted" v={lastEvent ? `${lastEvent.entityCount} / ${lastEvent.redactedCount}` : '—'} />
            <Row k="Cloud consent (Speak / Prepare / My Words)" v={privacy.localOnly ? 'local-only' : `${privacy.allowCloudForSpeak ? 'on' : 'off'} / ${privacy.allowCloudForPrepare ? 'on' : 'off'} / ${privacy.allowCloudPersonalization ? 'on' : 'off'}`} />
          </dl>
        </Card>
      </div>

      <Card>
        <h2 className="mb-3 text-2xl font-bold text-forest">Run a test</h2>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" disabled={!!busy || nano === 'available'} onClick={() => run('init', () => initNano(setProgress))} icon={<Download aria-hidden />}>
            {nano === 'available' ? 'Gemini Nano ready' : 'Download Gemini Nano'}
          </Button>
          <Button disabled={!!busy || !isFirebaseConfigured} onClick={() => run('device', () => testInference('only_on_device'))} icon={<Cpu aria-hidden />}>
            Test On-Device AI
          </Button>
          <Button disabled={!!busy || !isFirebaseConfigured || !online} onClick={() => run('cloud', () => testInference('only_in_cloud'))} icon={<Cloud aria-hidden />}>
            Test Cloud AI
          </Button>
          <Button disabled={!!busy || !isFirebaseConfigured} onClick={() => run('hybrid', () => testInference('prefer_on_device'))} icon={<Shuffle aria-hidden />}>
            Test Hybrid AI
          </Button>
          <Button disabled={!!busy} onClick={() => run('shield', testPrivacyShield)} icon={<ShieldCheck aria-hidden />}>
            Test Privacy Shield
          </Button>
          <Button variant="secondary" disabled={!!busy || !isFirebaseConfigured} onClick={() => run('appcheck', testAppCheck)} icon={<KeyRound aria-hidden />}>
            Test App Check
          </Button>
        </div>
        {busy && (
          <p role="status" className="mt-3 inline-flex items-center gap-2 text-lg text-muted">
            <Loader2 className="animate-spin" size={20} aria-hidden /> Running {busy} test…
          </p>
        )}
        {!isFirebaseConfigured && <p className="mt-3 text-lg text-muted">AI tests need the Firebase web config in .env. Privacy Shield and Gemini Nano download work without it.</p>}
      </Card>

      <section aria-live="polite" className="space-y-3">
        {results.map((r, i) => (
          <article key={i} className={`rounded-2xl border p-4 ${r.ok ? 'border-forest/30 bg-sage-soft' : 'border-danger/30 bg-danger-soft'}`}>
            <div className="text-lg font-bold">
              {new Date(r.at).toLocaleTimeString()} · {r.name} · {r.ok ? 'PASSED' : 'FAILED'}
            </div>
            <div className="mt-1 text-base">
              {r.requestedMode && <>requested <code>{r.requestedMode}</code> → actual <code>{r.actualSource ?? 'n/a'}</code> · </>}
              {r.durationMs !== undefined && <>{Math.round(r.durationMs)} ms · </>}
              {r.requestedMode && <>model {r.model ?? 'not reported'} · </>}
              {r.validSuggestions !== undefined && <>{r.validSuggestions} valid suggestions</>}
            </div>
            <p className="mt-1 whitespace-pre-wrap text-base">{r.detail}</p>
          </article>
        ))}
      </section>
    </div>
  )
}
