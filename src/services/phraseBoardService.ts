import { executeGuarded, finishGuarded, logGuarded, prepareGuarded, type GuardedRequest } from './guardedAI'
import { restore } from './piiRedactionService'
import { deleteBoardLocal, listBoards, saveBoardLocal } from './offlineService'
import { syncNow } from './syncService'
import { boardSchema, buildPreparePrompt, PROMPTS } from '../utils/promptBuilder'
import { findPlaceholders } from '../utils/placeholderUtils'
import { validatePhraseBoard, type BoardDraft } from '../utils/validation'
import type { InferenceResult, NanoAvailability } from '../types/ai'
import type { PhraseBoard } from '../types/phraseboard'
import type { PrivacySettings } from '../types/privacy'

const specFor = (lang: 'en' | 'es') => ({ systemInstruction: PROMPTS[lang].prepare, schema: boardSchema, temperature: 0.5, lang })

export function planBoard(scenario: string, settings: PrivacySettings, nano: NanoAvailability, names: string[], lang: 'en' | 'es' = 'en'): GuardedRequest {
  return prepareGuarded('prepare', buildPreparePrompt(scenario), settings, nano, names, lang)
}

export interface GeneratedBoard {
  draft: BoardDraft
  result: InferenceResult
  dropped: number
  restored: number
}

/** Runs the approved cloud request, validates the board and restores placeholders locally. */
export async function generateBoard(g: GuardedRequest, approved: boolean, lang: 'en' | 'es' = 'en'): Promise<GeneratedBoard> {
  try {
    const result = await executeGuarded(g, specFor(lang), approved)
    const allowed = new Set([...g.redaction.mapping.keys(), ...g.redaction.preexistingTokens])
    const v = validatePhraseBoard(result.text, allowed)
    if (!v.ok || !v.board) throw new Error(v.error ?? 'Invalid phrase board')
    let restored = 0
    const fix = (t: string) => {
      if (g.route.kind !== 'cloud-redacted' || !findPlaceholders(t).length) return t
      const r = restore(t, g.redaction)
      if (!r.ok) throw new Error('The phrase board contained an unexpected placeholder.')
      restored += r.restoredCount
      return r.text
    }
    const draft: BoardDraft = {
      title: fix(v.board.title),
      categories: v.board.categories.map((c) => ({ title: fix(c.title), phrases: c.phrases.map(fix) })),
    }
    logGuarded(g, { cloudAuthorized: true, restored, cancelled: false, result })
    return { draft, result, dropped: v.dropped, restored }
  } catch (e) {
    logGuarded(g, { cloudAuthorized: approved || !g.route.needsApproval, restored: 0, cancelled: false, error: e instanceof Error ? e.message : String(e) })
    throw e
  } finally {
    finishGuarded(g)
  }
}

export async function approveAndSave(
  draft: BoardDraft,
  scenario: string,
  meta: GeneratedBoard['result'] | undefined,
  existing?: PhraseBoard,
): Promise<PhraseBoard> {
  const now = Date.now()
  const board: PhraseBoard = {
    id: existing?.id ?? crypto.randomUUID(),
    title: draft.title.trim() || 'Phrase board',
    scenario,
    categories: draft.categories
      .map((c, i) => ({ id: `${i}`, title: c.title.trim(), phrases: c.phrases.map((p) => p.trim()).filter(Boolean) }))
      .filter((c) => c.title && c.phrases.length),
    approved: true,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    syncState: 'pending',
    lastSyncedAt: existing?.lastSyncedAt,
    generatedBy: meta ? { source: meta.actualSource, durationMs: meta.durationMs, model: meta.modelVersion } : existing?.generatedBy,
  }
  const stored = await saveBoardLocal(board)
  void syncNow()
  return stored
}

export { listBoards, deleteBoardLocal as deleteBoard }
