import { useT } from '../../hooks/useT'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Cloud, Cpu, HelpCircle } from 'lucide-react'
import type { ActualSource } from '../../types/ai'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'amber'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-forest text-white hover:bg-forest-deep',
  secondary: 'bg-card text-forest border-2 border-forest/25 hover:border-forest',
  ghost: 'bg-transparent text-forest hover:bg-sage-soft',
  danger: 'bg-card text-danger border-2 border-danger/40 hover:border-danger',
  amber: 'bg-amber text-white hover:brightness-95',
}

export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  children,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; icon?: ReactNode }) {
  const sz = size === 'lg' ? 'min-h-14 px-6 text-xl' : size === 'sm' ? 'min-h-11 px-3 text-base' : 'min-h-12 px-4 text-lg'
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${sz} ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-3xl border border-line bg-card p-5 shadow-[var(--shadow-soft)] ${className}`}>{children}</div>
}

export function PageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="mb-6">
      <h1 className="text-3xl font-bold text-forest md:text-4xl">{title}</h1>
      {subtitle && <p className="mt-2 max-w-2xl text-lg text-muted">{subtitle}</p>}
    </header>
  )
}

/** Shows where inference ACTUALLY ran, from SDK metadata, plus the measured duration. */
export function InferenceBadge({ source, durationMs, model }: { source: ActualSource; durationMs: number; model?: string }) {
  const t = useT()
  const map = {
    on_device: { label: 'ON_DEVICE', cls: 'bg-sage-soft text-forest', Icon: Cpu, title: 'Ran on this device with Gemini Nano' },
    in_cloud: { label: 'IN_CLOUD', cls: 'bg-amber-soft text-amber', Icon: Cloud, title: 'Ran on Gemini Cloud' },
    unknown: { label: 'SOURCE UNKNOWN', cls: 'bg-line text-ink', Icon: HelpCircle, title: 'The SDK did not report a source' },
  }[source]
  return (
    <span title={t(map.title)} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ${map.cls}`}>
      <map.Icon size={16} aria-hidden />
      {map.label} · {(durationMs / 1000).toFixed(2)} s{model ? ` · ${model}` : ''}
      <span className="sr-only">{t(map.title)}</span>
    </span>
  )
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
  description?: string
  disabled?: boolean
}) {
  return (
    <label className={`flex min-h-12 cursor-pointer items-start gap-4 rounded-2xl p-3 hover:bg-sage-soft/60 ${disabled ? 'opacity-50' : ''}`}>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 h-6 w-6 shrink-0 accent-[var(--color-forest)]"
      />
      <span>
        <span className="block text-lg font-semibold">{label}</span>
        {description && <span className="block text-base text-muted">{description}</span>}
      </span>
    </label>
  )
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'error' | 'ok'; children: ReactNode }) {
  const cls = {
    info: 'bg-sage-soft text-forest',
    ok: 'bg-sage-soft text-forest',
    warn: 'bg-amber-soft text-ink',
    error: 'bg-danger-soft text-danger',
  }[tone]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-2xl px-4 py-3 text-lg ${cls}`}>
      {children}
    </div>
  )
}
