import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { PhraseBoard } from '../types/phraseboard'
import type { Profile } from '../types/user'

/**
 * IndexedDB storage: the local source of truth. Firestore sync (when signed in and online)
 * reads the queue in here. Nothing in this database is a temporary PII mapping.
 */

export interface SyncItem {
  /** Dedupe key: one pending item per document. */
  key: string
  collection: 'profile' | 'phraseBoards'
  docId: string
  op: 'upsert' | 'delete'
  queuedAt: number
}

interface TelegraphicDB extends DBSchema {
  kv: { key: string; value: unknown }
  boards: { key: string; value: PhraseBoard }
  syncQueue: { key: string; value: SyncItem }
}

let dbp: Promise<IDBPDatabase<TelegraphicDB>> | null = null

function db() {
  if (!dbp) {
    dbp = openDB<TelegraphicDB>('telegraphic', 1, {
      upgrade(d) {
        d.createObjectStore('kv')
        d.createObjectStore('boards', { keyPath: 'id' })
        d.createObjectStore('syncQueue', { keyPath: 'key' })
      },
    })
  }
  return dbp
}

const listeners = new Set<() => void>()
export function subscribeStore(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}
function changed() {
  listeners.forEach((l) => l())
}

// ---- key/value ----
export async function getKV<T>(key: string): Promise<T | undefined> {
  return (await (await db()).get('kv', key)) as T | undefined
}
export async function setKV(key: string, value: unknown): Promise<void> {
  await (await db()).put('kv', value, key)
  changed()
}

// ---- profile ----
export async function loadProfileLocal(): Promise<Profile | undefined> {
  return getKV<Profile>('profile')
}
export async function saveProfileLocal(p: Profile): Promise<void> {
  await setKV('profile', p)
  await enqueue({ collection: 'profile', docId: 'main', op: 'upsert' })
}

// ---- drafts ----
export async function saveDraft(text: string): Promise<void> {
  await setKV('draft', text)
}
export async function loadDraft(): Promise<string> {
  return (await getKV<string>('draft')) ?? ''
}

// ---- phrase boards ----
export async function listBoards(): Promise<PhraseBoard[]> {
  return (await (await db()).getAll('boards')).sort((a, b) => b.updatedAt - a.updatedAt)
}
export async function getBoard(id: string): Promise<PhraseBoard | undefined> {
  return (await db()).get('boards', id)
}
/** Writes the board and only then marks it as saved locally. Returns the stored copy. */
export async function saveBoardLocal(board: PhraseBoard): Promise<PhraseBoard> {
  const stored: PhraseBoard = { ...board, savedLocallyAt: Date.now(), syncState: board.syncState === 'synced' ? 'pending' : board.syncState }
  const tx = (await db()).transaction('boards', 'readwrite')
  await tx.store.put(stored)
  await tx.done
  await enqueue({ collection: 'phraseBoards', docId: board.id, op: 'upsert' })
  return stored
}
export async function putBoardRaw(board: PhraseBoard): Promise<void> {
  await (await db()).put('boards', board)
  changed()
}
export async function deleteBoardLocal(id: string): Promise<void> {
  await (await db()).delete('boards', id)
  await enqueue({ collection: 'phraseBoards', docId: id, op: 'delete' })
}

// ---- sync queue ----
export async function enqueue(i: Omit<SyncItem, 'key' | 'queuedAt'>): Promise<void> {
  const item: SyncItem = { ...i, key: `${i.collection}/${i.docId}`, queuedAt: Date.now() }
  await (await db()).put('syncQueue', item) // same key overwrites: no duplicate syncs
  changed()
}
export async function pendingSync(): Promise<SyncItem[]> {
  return (await db()).getAll('syncQueue')
}
export async function dequeue(key: string, queuedAt: number): Promise<void> {
  const d = await db()
  const cur = await d.get('syncQueue', key)
  // Only remove if nothing newer was queued while we were syncing.
  if (cur && cur.queuedAt === queuedAt) await d.delete('syncQueue', key)
  changed()
}

/** Removes everything Telegraphic stored in this browser. */
export async function clearAllLocal(): Promise<void> {
  const d = await db()
  await Promise.all([d.clear('kv'), d.clear('boards'), d.clear('syncQueue')])
  Object.keys(localStorage)
    .filter((k) => k.startsWith('telegraphic.'))
    .forEach((k) => localStorage.removeItem(k))
  changed()
}

// ---- connectivity ----
export function isOnline(): boolean {
  return navigator.onLine
}
export function subscribeOnline(l: (online: boolean) => void): () => void {
  const on = () => l(true)
  const off = () => l(false)
  window.addEventListener('online', on)
  window.addEventListener('offline', off)
  return () => {
    window.removeEventListener('online', on)
    window.removeEventListener('offline', off)
  }
}
