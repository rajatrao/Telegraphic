import { EMPTY_PROFILE, type Person, type Profile } from '../types/user'
import { loadProfileLocal, saveProfileLocal } from './offlineService'

/** User-approved personal vocabulary. Stored locally first; synced only when signed in. */

export async function loadProfile(): Promise<Profile> {
  const p = await loadProfileLocal()
  return p ? { ...EMPTY_PROFILE, ...p } : structuredClone(EMPTY_PROFILE)
}

export async function saveProfile(p: Profile): Promise<Profile> {
  const next = { ...p, updatedAt: Date.now() }
  await saveProfileLocal(next)
  return next
}

export function knownNames(p: Profile): string[] {
  return p.people.flatMap((x: Person) => [x.name, ...x.name.split(/\s+/).filter((n) => n.length > 2)])
}

export function newId(): string {
  return crypto.randomUUID()
}

export function exportProfileJson(p: Profile): string {
  return JSON.stringify({ exportedAt: new Date().toISOString(), app: 'Telegraphic', profile: p }, null, 2)
}
