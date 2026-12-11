import type { ReactNode, Ref } from 'react'

type Tone = 'light' | 'dark'

export function SeatDots({ filled, max, size = 'md', tone = 'dark' }: { filled: number; max: number; size?: 'md' | 'lg'; tone?: Tone }) {
  const dot = size === 'lg' ? 'size-5' : 'size-3'
  const on = filled >= max ? 'border-go-soft bg-go-soft' : 'border-signal bg-signal'
  const onLight = filled >= max ? 'border-go bg-go' : 'border-ink bg-ink'
  const off = tone === 'light' ? 'border-muted' : 'border-dim'
  return (
    <span role="img" aria-label={`${filled} of ${max} seats filled`} className="inline-flex items-center gap-1">
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={`${dot} rounded-full border-2 ${i < filled ? (tone === 'light' ? onLight : on) : off}`} />
      ))}
    </span>
  )
}

/** A radio/checkbox styled as a tap chip. The native input keeps keyboard and screen reader behaviour. */
export function ChoiceChip(props: {
  type?: 'radio' | 'checkbox'
  name: string
  checked: boolean
  onChange: () => void
  children: ReactNode
  tone?: Tone
  fill?: boolean
  inputRef?: Ref<HTMLInputElement>
}) {
  const { type = 'radio', name, checked, onChange, children, tone = 'dark', fill = false, inputRef } = props
  const look =
    tone === 'light'
      ? checked
        ? 'border-ink bg-ink text-white'
        : 'border-line bg-card text-ink hover:border-muted'
      : checked
        ? 'border-signal bg-signal text-ink'
        : 'border-edge bg-raised text-white hover:border-dim'
  return (
    <label className={`relative ${fill ? 'flex' : 'inline-flex'}`}>
      <input ref={inputRef} type={type} name={name} checked={checked} onChange={onChange} className="peer sr-only" />
      <span
        className={`flex min-h-12 w-full cursor-pointer select-none items-center rounded-lg border px-3.5 text-base font-semibold leading-tight transition-colors duration-150 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky-600 ${fill ? 'justify-center text-center' : ''} ${look}`}
      >
        {children}
      </span>
    </label>
  )
}

export const btn = {
  base: 'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg font-semibold transition-colors duration-150 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-sky-600 disabled:cursor-not-allowed disabled:opacity-50',
  primary: 'bg-signal text-ink hover:bg-signal-soft',
  success: 'bg-go text-white hover:brightness-110',
  ghost: 'border border-edge bg-raised text-white hover:border-dim',
  ghostLight: 'border border-line bg-card text-ink hover:border-muted',
  danger: 'border border-stop-soft/50 bg-raised text-stop-soft hover:border-stop-soft',
  dangerLight: 'border border-stop/40 bg-card text-stop hover:border-stop',
}

/** Shared text-field look per surface. */
export const field = {
  light: 'mt-1 block min-h-12 w-full rounded-lg border border-line bg-card px-3 text-base text-ink placeholder:text-muted focus-visible:border-ink focus-visible:outline-2 focus-visible:outline-sky-600',
  dark: 'mt-1 block min-h-12 w-full rounded-lg border border-edge bg-raised px-3 text-base text-white placeholder:text-dim focus-visible:border-dim focus-visible:outline-2 focus-visible:outline-sky-600',
}
