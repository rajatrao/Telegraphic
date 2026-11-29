import { useT } from '../../hooks/useT'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import { track, trackPage } from '../../services/analyticsService'
import { Activity, BookHeart, ClipboardList, MessageSquareText, Settings, ShieldCheck, Wifi, WifiOff } from 'lucide-react'
import { useAppState } from '../../hooks/useAppState'
import { stopSpeaking } from '../../services/speechService'

const NAV = [
  { to: '/', label: 'Speak', Icon: MessageSquareText, end: true },
  { to: '/prepare', label: 'Prepare', Icon: ClipboardList },
  { to: '/my-words', label: 'My Words', Icon: BookHeart },
  { to: '/privacy', label: 'Privacy Shield', Icon: ShieldCheck },
  { to: '/diagnostics', label: 'Diagnostics', Icon: Activity },
  { to: '/settings', label: 'Settings', Icon: Settings },
]

function NanoPill() {
  const t = useT()
  const { nano } = useAppState()
  const txt =
    nano === 'available'
      ? t("Gemini Nano ready")
      : nano === 'downloadable' || nano === 'downloading'
        ? t("Gemini Nano not downloaded")
        : nano === 'checking'
          ? t("Checking Gemini Nano")
          : t("Gemini Nano unavailable")
  const ok = nano === 'available'
  return (
    <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold ${ok ? 'bg-sage-soft text-forest' : 'bg-amber-soft text-ink'}`}>
      <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${ok ? 'bg-forest' : 'bg-amber'}`} />
      {txt}
    </span>
  )
}

export default function AppShell() {
  const t = useT()
  const { online, display, setDisplay } = useAppState()
  const location = useLocation()
  useEffect(() => trackPage(location.pathname), [location.pathname])
  return (
    <div className="min-h-dvh pb-24 md:pb-0">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-xl focus:bg-card focus:p-3">
        {t("Skip to content")}
      </a>
      <header className="border-b border-line bg-cream/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3 md:px-6">
          <NavLink to="/" className="flex items-center gap-3" aria-label="Telegraphic home">
            <span aria-hidden className="grid h-11 w-11 place-items-center rounded-2xl bg-forest text-xl font-black text-white">T</span>
            <span>
              <span className="block text-xl font-bold text-forest">Telegraphic</span>
              <span className="block text-sm text-muted">{t("Helping people say what they mean.")}</span>
            </span>
          </NavLink>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div role="radiogroup" aria-label={t('Language')} className="inline-flex rounded-full border-2 border-line bg-card p-0.5 text-sm font-bold">
              {(['en', 'es'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  role="radio"
                  aria-checked={display.language === l}
                  aria-label={l === 'en' ? 'English' : 'Español'}
                  onClick={() => {
                    if (l !== display.language) track('language_changed', { lang: l })
                    setDisplay({ ...display, language: l, voiceURI: null })
                  }}
                  className={`min-h-9 min-w-11 rounded-full px-2 ${display.language === l ? 'bg-forest text-white' : 'text-forest'}`}
                >
                  {l.toUpperCase()}
                </button>
              ))}
            </div>
            <NanoPill />
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${online ? 'bg-sage-soft text-forest' : 'bg-danger-soft text-danger'}`}>
              {online ? <Wifi size={16} aria-hidden /> : <WifiOff size={16} aria-hidden />}
              {online ? t('Online') : t('Offline')}
            </span>
          </div>
        </div>
        <nav aria-label="Main" className="mx-auto hidden max-w-6xl gap-1 px-4 pb-2 md:flex md:px-6">
          {NAV.map(({ to, label, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `inline-flex min-h-12 items-center gap-2 rounded-2xl px-4 text-lg font-semibold ${isActive ? 'bg-forest text-white' : 'text-forest hover:bg-sage-soft'}`
              }
            >
              <Icon size={20} aria-hidden />
              {t(label)}
            </NavLink>
          ))}
        </nav>
      </header>

      <main id="main" className="mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-8">
        <Outlet />
      </main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-line bg-cream md:hidden">
        {NAV.map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => stopSpeaking()}
            className={({ isActive }) => `flex min-h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${isActive ? 'text-forest' : 'text-muted'}`}
          >
            <Icon size={22} aria-hidden />
            {t(label === 'Privacy Shield' ? 'Privacy' : label)}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
