import { useT } from '../hooks/useT'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ArrowLeft, Check, CloudOff, Loader2, Pencil, Plus, Sparkles, Square, Trash2, Volume2, X } from 'lucide-react'
import { useAppState } from '../hooks/useAppState'
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis'
import { track } from '../services/analyticsService'
import { approveAndSave, deleteBoard, generateBoard, listBoards, planBoard, type GeneratedBoard } from '../services/phraseBoardService'
import { knownNames } from '../services/profileService'
import { subscribeStore } from '../services/offlineService'
import { getSyncSnapshot, subscribeSync } from '../services/syncService'
import { finishGuarded, logGuarded, type GuardedRequest } from '../services/guardedAI'
import type { PhraseBoard } from '../types/phraseboard'
import type { BoardDraft } from '../utils/validation'
import { Button, Card, InferenceBadge, Notice, PageHeader } from '../components/common/ui'
import ApprovalPanel from '../components/privacy/ApprovalPanel'

const PRESETS = ["Doctor's appointment", 'Pharmacy visit', 'Family dinner', 'Phone call with the bank', 'Ordering at a café', 'Hair appointment']

function SyncBadge({ b }: { b: PhraseBoard }) {
  const t = useT()
  return (
    <span className="flex flex-wrap gap-2 text-sm font-semibold">
      {b.savedLocallyAt && <span className="rounded-full bg-sage-soft px-3 py-1 text-forest">{t("Saved · Available offline")}</span>}
      {b.syncState === 'synced' && b.lastSyncedAt ? (
        <span className="rounded-full bg-sage-soft px-3 py-1 text-forest">{t('Last synchronized {d}', { d: new Date(b.lastSyncedAt).toLocaleString() })}</span>
      ) : (
        <span className="rounded-full bg-amber-soft px-3 py-1">{t("Pending synchronization")}</span>
      )}
    </span>
  )
}

export default function Prepare() {
  const t = useT()
  const { privacy, setPrivacy, nano, profile, online, display } = useAppState()
  const tts = useSpeechSynthesis(display.speechRate, display.voiceURI, display.language)
  const [scenario, setScenario] = useState('')
  const [boards, setBoards] = useState<PhraseBoard[]>([])
  const [openId, setOpenId] = useState<string | null>(null)
  const [draft, setDraft] = useState<BoardDraft | null>(null)
  const [gen, setGen] = useState<GeneratedBoard | null>(null)
  const [editing, setEditing] = useState<PhraseBoard | null>(null)
  const [pending, setPending] = useState<GuardedRequest | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'error' | 'ok' | 'warn'; text: string } | null>(null)
  const sync = useSyncExternalStore(subscribeSync, getSyncSnapshot)
  const scenarioRef = useRef('')

  const refresh = useCallback(() => listBoards().then(setBoards), [])
  useEffect(() => {
    refresh()
    return subscribeStore(refresh)
  }, [refresh])

  const cloudBlocked = privacy.localOnly || !privacy.allowCloudForPrepare

  async function start() {
    setMsg(null)
    if (!online) {
      setMsg({ tone: 'warn', text: t("You are offline. Making a new phrase board needs Gemini Cloud. Your saved boards still work.") })
      return
    }
    const g = planBoard(scenario, privacy, nano === 'checking' ? 'unavailable' : nano, knownNames(profile), display.language)
    scenarioRef.current = scenario.trim()
    if (g.route.kind === 'blocked') {
      setMsg({ tone: 'warn', text: t(g.route.reason) })
      return
    }
    if (g.route.needsApproval) {
      setPending(g)
      return
    }
    await run(g, false)
  }

  async function run(g: GuardedRequest, approved: boolean) {
    setPending(null)
    setBusy(true)
    try {
      const r = await generateBoard(g, approved, display.language)
      setGen(r)
      setDraft(r.draft)
      setEditing(null)
      if (r.dropped) setMsg({ tone: 'warn', text: t(r.dropped > 1 ? '{n} phrases were removed because they looked like advice or invented facts.' : '{n} phrase was removed because it looked like advice or invented facts.', { n: r.dropped }) })
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    if (!draft) return
    try {
      track('phrase_board_saved', { lang: display.language })
      const b = await approveAndSave(draft, editing?.scenario ?? scenarioRef.current, gen?.result, editing ?? undefined)
      setDraft(null)
      setGen(null)
      setEditing(null)
      setScenario('')
      await refresh()
      setOpenId(b.id)
      setMsg({ tone: 'ok', text: t("Saved on this device. It works offline.") })
    } catch (e) {
      setMsg({ tone: 'error', text: `Could not save on this device: ${e instanceof Error ? e.message : String(e)}` })
    }
  }

  const open = boards.find((b) => b.id === openId)

  // ---------- Draft editor ----------
  if (draft) {
    const upd = (fn: (d: BoardDraft) => BoardDraft) => setDraft((d) => (d ? fn(structuredClone(d)) : d))
    return (
      <div className="space-y-5">
        <PageHeader title={t("Review your phrase board")} subtitle={t("Change anything you like. Nothing is saved until you approve it.")} />
        {gen && <InferenceBadge source={gen.result.actualSource} durationMs={gen.result.durationMs} model={gen.result.modelVersion} />}
        {gen && gen.restored > 0 && <Notice tone="ok">{t(gen.restored > 1 ? '{n} hidden names were put back on this device.' : '{n} hidden name was put back on this device.', { n: gen.restored })}</Notice>}
        {msg && <Notice tone={msg.tone}>{t(msg.text)}</Notice>}
        <label className="block">
          <span className="text-lg font-semibold">{t("Title")}</span>
          <input value={draft.title} onChange={(e) => upd((d) => ({ ...d, title: e.target.value }))} className="mt-1 min-h-12 w-full rounded-2xl border-2 border-line bg-white px-4 text-2xl font-bold" />
        </label>
        <div className="grid gap-4 md:grid-cols-2">
          {draft.categories.map((c, ci) => (
            <Card key={ci}>
              <div className="flex gap-2">
                <label className="flex-1">
                  <span className="sr-only">{t('Category name')}</span>
                  <input value={c.title} onChange={(e) => upd((d) => ((d.categories[ci].title = e.target.value), d))} className="min-h-12 w-full rounded-xl border-2 border-line bg-white px-3 text-xl font-bold text-forest" />
                </label>
                <Button variant="ghost" size="sm" aria-label={`Remove category ${c.title}`} onClick={() => upd((d) => ((d.categories = d.categories.filter((_, i) => i !== ci)), d))} icon={<Trash2 size={18} aria-hidden />} />
              </div>
              <ul className="mt-3 space-y-2">
                {c.phrases.map((p, pi) => (
                  <li key={pi} className="flex gap-2">
                    <label className="flex-1">
                      <span className="sr-only">{t('Phrase')}</span>
                      <input value={p} onChange={(e) => upd((d) => ((d.categories[ci].phrases[pi] = e.target.value), d))} className="min-h-12 w-full rounded-xl border border-line bg-white px-3 text-lg" />
                    </label>
                    <Button variant="ghost" size="sm" aria-label="Remove phrase" onClick={() => upd((d) => ((d.categories[ci].phrases = d.categories[ci].phrases.filter((_, i) => i !== pi)), d))} icon={<X size={18} aria-hidden />} />
                  </li>
                ))}
              </ul>
              <Button className="mt-2" variant="ghost" size="sm" onClick={() => upd((d) => (d.categories[ci].phrases.push(''), d))} icon={<Plus size={18} aria-hidden />}>
                {t("Add phrase")}
              </Button>
            </Card>
          ))}
        </div>
        <Button variant="secondary" onClick={() => upd((d) => (d.categories.push({ title: 'My phrases', phrases: [''] }), d))} icon={<Plus aria-hidden />}>
          {t("Add category")}
        </Button>
        <div className="flex flex-wrap gap-3">
          <Button size="lg" onClick={save} icon={<Check aria-hidden />}>
            {t("Approve and save")}
          </Button>
          <Button size="lg" variant="secondary" onClick={() => (setDraft(null), setGen(null), setEditing(null))} icon={<X aria-hidden />}>
            {t("Discard")}
          </Button>
        </div>
      </div>
    )
  }

  // ---------- Board view ----------
  if (open) {
    return (
      <div className="space-y-5">
        <Button variant="ghost" onClick={() => (setOpenId(null), tts.stop())} icon={<ArrowLeft aria-hidden />}>
          {t("All phrase boards")}
        </Button>
        <PageHeader title={open.title} subtitle={open.scenario} />
        <SyncBadge b={open} />
        {msg && <Notice tone={msg.tone}>{t(msg.text)}</Notice>}
        {tts.speaking && (
          <Button variant="amber" onClick={tts.stop} icon={<Square aria-hidden />}>
            {t("Stop speaking")}
          </Button>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          {open.categories.map((c) => (
            <Card key={c.id}>
              <h2 className="text-2xl font-bold text-forest">{c.title}</h2>
              <ul className="mt-3 space-y-2">
                {c.phrases.map((p, i) => (
                  <li key={i}>
                    <button type="button" onClick={() => tts.say(p)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-cream px-4 py-2 text-left text-xl font-semibold hover:bg-sage-soft">
                      <Volume2 size={22} className="shrink-0 text-amber" aria-hidden />
                      <span>{p}</span>
                      <span className="sr-only">(speak)</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => (setEditing(open), setGen(null), setDraft({ title: open.title, categories: open.categories.map((c) => ({ title: c.title, phrases: [...c.phrases] })) }))} icon={<Pencil aria-hidden />}>
            {t("Edit")}
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              await deleteBoard(open.id)
              setOpenId(null)
              refresh()
            }}
            icon={<Trash2 aria-hidden />}
          >
            {t("Delete")}
          </Button>
        </div>
      </div>
    )
  }

  // ---------- Home ----------
  return (
    <div className="space-y-6">
      <PageHeader title={t("Prepare")} subtitle={t("The cloud prepares. The device performs. Make a phrase board before a conversation, then use it anywhere, even offline.")} />
      <Card>
        <label className="block">
          <span className="text-xl font-semibold">{t("What conversation is coming up?")}</span>
          <input
            value={scenario}
            onChange={(e) => setScenario(e.target.value)}
            placeholder={t("Prepare for doctor's appointment")}
            className="mt-2 min-h-14 w-full rounded-2xl border-2 border-line bg-white px-4 text-2xl"
          />
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button key={p} type="button" onClick={() => setScenario(t(p))} className="min-h-12 rounded-full border-2 border-line bg-card px-4 text-lg font-semibold text-forest hover:border-forest">
              {t(p)}
            </button>
          ))}
        </div>
        <p className="mt-4 text-lg text-muted">
          {t("Gemini Cloud writes the phrases. Privacy Shield hides personal details first and shows you what will be sent. These are phrases for talking, not medical advice.")}
        </p>
        {cloudBlocked && (
          <div className="mt-3 space-y-3">
            <Notice tone="warn">{privacy.localOnly ? 'Local-only mode is on, so new phrase boards cannot be made. Saved boards still work.' : t("Gemini Cloud is off for Prepare.")}</Notice>
            {!privacy.localOnly && (
              <Button variant="secondary" onClick={() => setPrivacy({ ...privacy, allowCloudForPrepare: true })}>
                {t("Allow Gemini Cloud for Prepare")}
              </Button>
            )}
          </div>
        )}
        <div className="mt-4">
          <Button size="lg" disabled={!scenario.trim() || busy || cloudBlocked} onClick={start} icon={busy ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}>
            {busy ? t("Preparing…") : t("Make phrase board")}
          </Button>
        </div>
      </Card>

      {pending && (
        <ApprovalPanel
          redactedText={pending.redaction.redactedText}
          categories={Array.from(new Set(pending.entities.map((e) => e.category)))}
          count={pending.entities.length}
          reason={t(pending.route.reason)}
          mappingPreview={Array.from(pending.redaction.mapping, ([placeholder, value]) => ({ placeholder, value }))}
          onApprove={() => run(pending, true)}
          onCancel={() => {
            logCancel(pending)
            setPending(null)
            setMsg({ tone: 'ok', text: 'Cancelled. Nothing was sent.' })
          }}
        />
      )}
      {msg && <Notice tone={msg.tone}>{t(msg.text)}</Notice>}

      <section>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-bold text-forest">{t("Saved phrase boards")}</h2>
          {!online && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sage-soft px-3 py-1 text-sm font-semibold text-forest">
              <CloudOff size={16} aria-hidden /> Offline: saved boards still work
            </span>
          )}
          {sync.status === 'error' && <span className="text-sm text-danger">Sync error: {sync.lastError}</span>}
        </div>
        {boards.length === 0 && <p className="text-lg text-muted">{t("No phrase boards yet.")}</p>}
        <div className="grid gap-4 md:grid-cols-2">
          {boards.map((b) => (
            <button key={b.id} type="button" onClick={() => setOpenId(b.id)} className="rounded-3xl border-2 border-line bg-card p-5 text-left shadow-[var(--shadow-soft)] hover:border-forest">
              <div className="text-2xl font-bold text-forest">{b.title}</div>
              <div className="mt-1 text-lg text-muted">
                {t('{c} categories · {p} phrases', { c: b.categories.length, p: b.categories.reduce((n, c) => n + c.phrases.length, 0) })}
              </div>
              <div className="mt-3">
                <SyncBadge b={b} />
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}

function logCancel(g: GuardedRequest) {
  logGuarded(g, { cloudAuthorized: false, restored: 0, cancelled: true })
  finishGuarded(g)
}
