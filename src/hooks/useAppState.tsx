import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getNanoAvailability } from '../services/aiService'
import { loadPrivacySettings, savePrivacySettings } from '../services/privacyService'
import { loadProfile, saveProfile } from '../services/profileService'
import { isOnline, subscribeOnline } from '../services/offlineService'
import type { NanoAvailability } from '../types/ai'
import type { PrivacySettings } from '../types/privacy'
import { DEFAULT_DISPLAY, EMPTY_PROFILE, type DisplaySettings, type Profile } from '../types/user'

const DISPLAY_KEY = 'telegraphic.display.v1'

function loadDisplay(): DisplaySettings {
  try {
    return { ...DEFAULT_DISPLAY, ...(JSON.parse(localStorage.getItem(DISPLAY_KEY) ?? '{}') as Partial<DisplaySettings>) }
  } catch {
    return DEFAULT_DISPLAY
  }
}

interface AppState {
  profile: Profile
  setProfile: (p: Profile) => Promise<void>
  privacy: PrivacySettings
  setPrivacy: (p: PrivacySettings) => void
  display: DisplaySettings
  setDisplay: (d: DisplaySettings) => void
  nano: NanoAvailability | 'checking'
  refreshNano: () => Promise<NanoAvailability>
  online: boolean
  reloadProfile: () => Promise<void>
}

const Ctx = createContext<AppState | null>(null)

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [profile, setProfileState] = useState<Profile>(EMPTY_PROFILE)
  const [privacy, setPrivacyState] = useState<PrivacySettings>(loadPrivacySettings)
  const [display, setDisplayState] = useState<DisplaySettings>(loadDisplay)
  const [nano, setNano] = useState<NanoAvailability | 'checking'>('checking')
  const [online, setOnline] = useState(isOnline())

  const reloadProfile = useCallback(async () => setProfileState(await loadProfile()), [])
  useEffect(() => {
    reloadProfile()
  }, [reloadProfile])
  useEffect(() => subscribeOnline(setOnline), [])

  const refreshNano = useCallback(async () => {
    const a = await getNanoAvailability(display.language).catch(() => 'unavailable' as const)
    setNano(a)
    return a
  }, [display.language])
  useEffect(() => {
    refreshNano()
  }, [refreshNano])

  useEffect(() => {
    document.documentElement.style.fontSize = `${Math.round(display.textScale * 100)}%`
    document.documentElement.dataset.contrast = display.highContrast ? 'high' : 'normal'
    document.documentElement.lang = display.language
  }, [display.textScale, display.highContrast, display.language])

  const value = useMemo<AppState>(
    () => ({
      profile,
      setProfile: async (p) => setProfileState(await saveProfile(p)),
      privacy,
      setPrivacy: (p) => {
        savePrivacySettings(p)
        setPrivacyState(p)
      },
      display,
      setDisplay: (d) => {
        localStorage.setItem(DISPLAY_KEY, JSON.stringify(d))
        setDisplayState(d)
      },
      nano,
      refreshNano,
      online,
      reloadProfile,
    }),
    [profile, privacy, display, nano, refreshNano, online, reloadProfile],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAppState(): AppState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAppState outside provider')
  return v
}
