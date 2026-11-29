import { getAuth, onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth'
import { collection, deleteDoc, doc, getDocs, getFirestore, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore'
import { getFirebaseApp } from './firebase'
import { dequeue, getBoard, isOnline, loadProfileLocal, pendingSync, putBoardRaw, subscribeOnline } from './offlineService'

/**
 * Firestore sync for user-approved data only (profile + approved phrase boards).
 * Layout: users/{uid}/profile/main and users/{uid}/phraseBoards/{boardId}.
 * Temporary PII mappings, drafts and typed fragments are never synced.
 */

export type SyncStatus = 'disabled' | 'signed-out' | 'idle' | 'syncing' | 'offline' | 'error'

let status = 'disabled' as SyncStatus
let lastSyncedAt = null as number | null
let lastError = null as string | null
let running = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function subscribeSync(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}
export function getSyncState() {
  return { status, lastSyncedAt, lastError }
}
let snapshot: { status: SyncStatus; lastSyncedAt: number | null; lastError: string | null } = { status, lastSyncedAt, lastError }
export function getSyncSnapshot() {
  if (snapshot.status !== status || snapshot.lastSyncedAt !== lastSyncedAt || snapshot.lastError !== lastError) {
    snapshot = { status, lastSyncedAt, lastError }
  }
  return snapshot
}

function set(s: SyncStatus, err: string | null = null) {
  status = s
  lastError = err
  emit()
}

export function currentUser(): User | null {
  const app = getFirebaseApp()
  return app ? getAuth(app).currentUser : null
}

/** Opt-in: anonymous Firebase Auth account used only to own this user's Firestore records. */
export async function enableSync(): Promise<User> {
  const app = getFirebaseApp()
  if (!app) throw new Error('Firebase is not configured.')
  const auth = getAuth(app)
  const cred = auth.currentUser ? { user: auth.currentUser } : await signInAnonymously(auth)
  localStorage.setItem('telegraphic.sync.enabled', 'true')
  set('idle')
  void syncNow()
  return cred.user
}

export function syncEnabled(): boolean {
  return localStorage.getItem('telegraphic.sync.enabled') === 'true'
}

export async function disableSync(): Promise<void> {
  localStorage.removeItem('telegraphic.sync.enabled')
  set('signed-out')
}

export function initSync(): void {
  const app = getFirebaseApp()
  if (!app) {
    set('disabled')
    return
  }
  onAuthStateChanged(getAuth(app), (u) => {
    if (!syncEnabled()) set('signed-out')
    else if (u) {
      set(isOnline() ? 'idle' : 'offline')
      void syncNow()
    }
  })
  subscribeOnline((on) => {
    if (!syncEnabled()) return
    set(on ? 'idle' : 'offline')
    if (on) void syncNow()
  })
}

export async function syncNow(): Promise<void> {
  const app = getFirebaseApp()
  const user = currentUser()
  if (!app || !user || !syncEnabled()) return
  if (!isOnline()) {
    set('offline')
    return
  }
  if (running) return // prevents duplicate concurrent syncs
  running = true
  set('syncing')
  try {
    const db = getFirestore(app)
    for (const item of await pendingSync()) {
      if (item.collection === 'profile') {
        const p = await loadProfileLocal()
        if (p) await setDoc(doc(db, 'users', user.uid, 'profile', 'main'), { ...p, serverUpdatedAt: serverTimestamp() })
      } else if (item.op === 'delete') {
        await deleteDoc(doc(db, 'users', user.uid, 'phraseBoards', item.docId))
      } else {
        const b = await getBoard(item.docId)
        if (b && b.approved) {
          await setDoc(doc(db, 'users', user.uid, 'phraseBoards', b.id), {
            id: b.id,
            title: b.title,
            scenario: b.scenario,
            categories: b.categories,
            approved: true,
            createdAt: b.createdAt,
            updatedAt: b.updatedAt,
            serverUpdatedAt: serverTimestamp(),
          })
          const now = Date.now()
          // Re-read so a newer local edit made during the upload is not marked synced.
          const cur = await getBoard(b.id)
          if (cur && cur.updatedAt === b.updatedAt) await putBoardRaw({ ...cur, syncState: 'synced', lastSyncedAt: now })
        }
      }
      await dequeue(item.key, item.queuedAt)
    }
    lastSyncedAt = Date.now()
    set('idle')
  } catch (e) {
    set('error', e instanceof Error ? e.message.slice(0, 160) : 'Sync failed')
  } finally {
    running = false
  }
}

/** Deletes this user's Firestore data. Returns a human-readable result. */
export async function deleteCloudData(): Promise<string> {
  const app = getFirebaseApp()
  const user = currentUser()
  if (!app || !user) return 'There was no cloud copy to delete.'
  const db = getFirestore(app)
  const boards = await getDocs(collection(db, 'users', user.uid, 'phraseBoards'))
  const batch = writeBatch(db)
  boards.forEach((d) => batch.delete(d.ref))
  batch.delete(doc(db, 'users', user.uid, 'profile', 'main'))
  await batch.commit()
  await disableSync()
  return 'The synced copy in Firebase was deleted too.'
}
