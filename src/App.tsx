import { useEffect, useRef, useState } from 'react'
import { Columns2, Lock, Monitor, Settings, Smartphone, WifiOff } from 'lucide-react'
import { CommuterView } from './components/CommuterView'
import { SetupView } from './components/SetupView'
import { TerminalBoard } from './components/TerminalBoard'
import { btn, field } from './components/ui'
import { getPin, getPinGuard, isLocked, savePinGuard, setLocked } from './lib/dispatcherLock'
import { useT } from './lib/lang'
import { DEFAULT_PIN, checkPinAttempt, pinTriesLeft } from './lib/todaLogic'
import { dismissToast, formatElapsed, useNow, useToasts, useToda } from './lib/useToda'

const VIEWS = [
  { id: 'split', label: 'Live Demo', Icon: Columns2 },
  { id: 'commuter', label: 'Commuter', Icon: Smartphone },
  { id: 'board', label: 'Board', Icon: Monitor },
  { id: 'setup', label: 'Setup', Icon: Settings },
] as const
type View = (typeof VIEWS)[number]['id']

const SETUP_OK = 'toda:setupOk' // Setup asks for the PIN once per browser session
const setupAllowed = () => sessionStorage.getItem(SETUP_OK) === '1'

/** ?view= deep link; opening the commuter screen (the QR poster URL) locks this device to it until the PIN is entered. */
function initialView(defaultView: View): View {
  const v = new URLSearchParams(window.location.search).get('view')
  let wanted: View = VIEWS.some((x) => x.id === v) ? (v as View) : defaultView
  if (wanted === 'commuter') setLocked(true)
  if (wanted === 'setup' && !setupAllowed()) wanted = 'board'
  return isLocked() ? 'commuter' : wanted
}

const manila = { timeZone: 'Asia/Manila' } as const

/** Live Philippine time, so the board and commuter phones agree on "now". */
function LiveClock({ compact = false }: { compact?: boolean }) {
  const now = new Date(useNow())
  const time = now.toLocaleTimeString('en-PH', { ...manila, hour: 'numeric', minute: '2-digit', second: '2-digit' })
  const date = now.toLocaleDateString('en-PH', { ...manila, weekday: 'short', month: 'short', day: 'numeric' })
  return (
    <time dateTime={now.toISOString()} className="flex items-baseline gap-2 whitespace-nowrap" aria-label={`Current time ${time}, ${date}`}>
      <span className={`font-display font-bold tabular-nums ${compact ? 'text-lg' : 'text-2xl'}`}>{time}</span>
      <span className="text-sm text-muted">{date}</span>
    </time>
  )
}

export default function App() {
  const { mode, status } = useToda()
  const connecting = !status.online && status.lastSyncAt === 0
  const lastUpdate = status.lastSyncAt ? new Date(status.lastSyncAt).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', second: '2-digit' }) : '—'
  const toasts = useToasts()
  const t = useT()
  const views = VIEWS.filter((x) => mode === 'demo' || x.id !== 'split') // the side-by-side demo is only for demo mode
  const [view, setView] = useState(() => initialView(mode === 'demo' ? 'split' : 'board'))
  const [locked, setLockedUi] = useState(isLocked)
  const [pinTarget, setPinTarget] = useState<View | null>(null)

  useEffect(() => {
    const url = new URL(window.location.href)
    url.searchParams.set('view', view)
    window.history.replaceState(null, '', url) // deep link to the current view
  }, [view])

  const show = (v: View) => {
    setView(v)
    requestAnimationFrame(() => document.getElementById('main')?.focus()) // screen readers start at the new view
  }
  const go = (v: View) => {
    if ((locked && v !== 'commuter') || (v === 'setup' && !setupAllowed())) return setPinTarget(v)
    if (v === 'commuter') {
      setLocked(true)
      setLockedUi(true)
    }
    show(v)
  }
  const unlock = (target: View) => {
    sessionStorage.setItem(SETUP_OK, '1')
    setLocked(false)
    setLockedUi(false)
    setPinTarget(null)
    show(target)
  }

  return (
    <div className="min-h-dvh bg-paper font-sans text-ink">
      <a href="#main" className="sr-only rounded-lg bg-signal px-4 py-2 font-semibold text-ink focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50">
        Skip to main content
      </a>

      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 pt-3 pb-2">
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-signal font-display text-xl font-bold text-ink" aria-hidden>
              ST
            </span>
            <div>
              <h1 className="font-display text-2xl font-bold uppercase leading-none tracking-wide">San Teodoro TODA Express</h1>
              {!locked && <p className="mt-0.5 text-sm text-balance text-muted">Proper Terminal · Brgy. San Teodoro, Mabini, Batangas</p>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <LiveClock compact={locked} />
            <p className="flex items-center gap-2 text-sm">
              {status.online ? <span className="size-2 rounded-full bg-go" aria-hidden /> : <WifiOff className="size-4 text-stop" aria-hidden />}
              {locked ? (
                <span className={`font-semibold ${status.online ? '' : 'text-stop'}`}>{status.online ? t('Konektado', 'Connected') : connecting ? t('Kumokonekta…', 'Connecting…') : t('Walang signal', 'No signal')}</span>
              ) : (
                <>
                  <span className={`font-semibold ${status.online ? '' : 'text-stop'}`}>
                    {status.online ? (mode === 'supabase' ? 'Supabase Realtime' : 'Live Demo Sync') : connecting ? 'Connecting…' : 'Offline'}
                  </span>
                  <span className="text-muted tabular-nums">· Last update {lastUpdate}</span>
                </>
              )}
            </p>
          </div>
        </div>

        {!locked && (
          <nav aria-label="Views" className="mx-auto max-w-7xl px-2 sm:px-4">
            <ul className={`grid sm:flex sm:gap-2 ${views.length === 4 ? 'grid-cols-4' : 'grid-cols-3'}`}>
              {views.map(({ id, label, Icon }) => (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => go(id)}
                    aria-current={view === id ? 'page' : undefined}
                    className={`flex min-h-12 w-full cursor-pointer flex-col items-center justify-center gap-0.5 border-b-[3px] px-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-sky-600 sm:flex-row sm:gap-2 sm:px-3 sm:text-base ${
                      view === id ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'
                    }`}
                  >
                    <Icon className="size-5 shrink-0" aria-hidden /> {label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>

      <main id="main" tabIndex={-1} className="mx-auto max-w-7xl px-3 py-4 focus:outline-none sm:px-4">
        {!status.online && !connecting && (
          <p role="alert" className="mb-3 flex items-start gap-2 rounded-lg border border-stop bg-card px-4 py-3">
            <WifiOff className="mt-0.5 size-5 shrink-0 text-stop" aria-hidden />
            <span>
              <strong>Connection lost.</strong> Showing the terminal as of {lastUpdate}; new pings and taps may not reach other screens. Reconnecting
              automatically — check this device's data or Wi-Fi.
            </span>
          </p>
        )}
        {view === 'split' && (
          <>
            <ol aria-label="Try the demo" className="mb-4 flex flex-wrap gap-x-6 gap-y-1 rounded-lg border border-dashed border-line px-4 py-2.5 text-sm text-muted">
              {['Send a ping from the phone', 'Tap Assign to #1 Driver on the board', 'Open a second tab — it syncs there too'].map((t, i) => (
                <li key={t} className="flex items-center gap-2">
                  <span className="grid size-5 place-items-center rounded-full border border-muted font-display text-xs font-bold" aria-hidden>
                    {i + 1}
                  </span>
                  {t}
                </li>
              ))}
            </ol>
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(320px,390px)_minmax(0,1fr)]">
              <div>
                <h2 className="mb-2 font-display text-sm font-semibold uppercase tracking-widest text-muted">Commuter phone</h2>
                <div className="rounded-[2.25rem] bg-ink p-2 shadow-xl shadow-ink/20">
                  <div className="rounded-[1.75rem] bg-paper px-2.5 pt-2 pb-3">
                    <div className="mx-auto mb-2 h-1 w-16 rounded-full bg-line" aria-hidden />
                    <CommuterView />
                  </div>
                </div>
              </div>
              <div className="min-w-0">
                <h2 className="mb-2 font-display text-sm font-semibold uppercase tracking-widest text-muted">Terminal dispatch board</h2>
                <TerminalBoard split />
              </div>
            </div>
          </>
        )}
        {view === 'commuter' && (
          <div className="mx-auto max-w-md">
            <CommuterView />
          </div>
        )}
        {view === 'board' && <TerminalBoard />}
        {view === 'setup' && <SetupView />}
      </main>

      {locked && (
        <footer className="mx-auto max-w-md px-4 pt-2 pb-6 text-center">
          <button type="button" onClick={() => setPinTarget('board')} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm text-muted underline-offset-4 hover:text-ink hover:underline focus-visible:outline-3 focus-visible:outline-sky-600">
            <Lock className="size-3.5" aria-hidden /> {t('Para sa dispatcher', 'For the dispatcher')}
          </button>
        </footer>
      )}

      <PinDialog target={pinTarget} locked={locked} demoHint={mode === 'demo' && getPin() === DEFAULT_PIN} onCancel={() => setPinTarget(null)} onUnlock={unlock} />

      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className={`flex max-w-md items-center gap-3 rounded-lg px-4 py-2 text-base font-semibold text-white shadow-lg ${t.action ? 'pointer-events-auto' : ''} ${t.tone === 'error' ? 'bg-stop' : 'bg-ink'}`}
          >
            <span className="py-1">{t.message}</span>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  t.action?.onClick()
                  dismissToast(t.id)
                }}
                className="min-h-11 shrink-0 cursor-pointer rounded-md px-3 font-bold text-signal underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-sky-400"
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

type PinDialogProps = { target: View | null; locked: boolean; demoHint: boolean; onCancel: () => void; onUnlock: (v: View) => void }
function PinDialog({ target, locked, demoHint, onCancel, onUnlock }: PinDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guard, setGuard] = useState(getPinGuard)
  const now = useNow()
  const waitMs = guard.lockedUntil - now
  const lockedOut = waitMs > 0
  const message = error ?? (lockedOut ? 'Too many wrong tries. PIN entry is paused.' : null)
  useEffect(() => {
    if (!lockedOut) setError((e) => (e?.startsWith('Too many') ? null : e))
  }, [lockedOut])

  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (target && !d.open) {
      setPin('')
      setError(null)
      setGuard(getPinGuard()) // another tab may have counted misses
      d.showModal() // native modal: traps focus, Esc closes
    } else if (!target && d.open) d.close()
  }, [target])

  return (
    <dialog ref={dialog} onClose={onCancel} aria-labelledby="pin-dialog-title" className="fixed inset-0 m-auto h-fit w-[min(92vw,22rem)] rounded-xl bg-card p-5 text-ink shadow-2xl">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          if (!target || lockedOut) return
          if (pin.length < 4) return setError('Enter all 4 digits.') // incomplete entries don't count as a miss
          const result = checkPinAttempt(guard, pin === getPin(), Date.now())
          savePinGuard(result.guard)
          setGuard(result.guard)
          if (result.ok) return onUnlock(target)
          const left = pinTriesLeft(result.guard)
          setError(
            result.guard.lockedUntil
              ? `Too many wrong tries. PIN entry is paused for ${Math.round((result.guard.lockedUntil - Date.now()) / 1000)} seconds.`
              : `Wrong PIN. ${left} ${left === 1 ? 'try' : 'tries'} left before a pause.`,
          )
          setPin('')
          input.current?.focus()
        }}
      >
        <h2 id="pin-dialog-title" className="flex items-center gap-2 font-display text-2xl font-bold uppercase tracking-wide">
          <Lock className="size-5" aria-hidden /> Dispatcher PIN
        </h2>
        <p className="mt-1 text-sm text-muted">
          {locked ? 'This phone is locked to the commuter screen. ' : ''}Enter the 4-digit PIN to open {target === 'setup' ? 'Setup' : target === 'split' ? 'the live demo' : 'the board'}. Ask the TODA
          dispatcher if you don't know it.
        </p>
        {demoHint && <p className="mt-2 rounded-md border border-dashed border-line px-3 py-1.5 text-sm text-muted">Demo PIN: {DEFAULT_PIN}</p>}
        <label className="mt-4 block text-sm font-medium">
          PIN
          <input
            ref={input}
            name="pin"
            autoFocus
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            maxLength={4}
            value={pin}
            onChange={(e) => {
              setPin(e.target.value.replace(/\D/g, '').slice(0, 4))
              setError(null)
            }}
            aria-invalid={message ? true : undefined}
            aria-describedby={message ? 'pin-dialog-error' : undefined}
            className={`${field.light} text-center font-display text-3xl tracking-[0.5em]`}
          />
        </label>
        {message && (
          <p id="pin-dialog-error" role="alert" className="mt-2 rounded-md border border-stop/40 bg-stop/8 px-3 py-2 font-semibold text-stop">
            {message}
          </p>
        )}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => dialog.current?.close()} className={`${btn.base} ${btn.ghostLight} min-h-12`}>
            Cancel
          </button>
          <button type="submit" disabled={lockedOut} className={`${btn.base} ${btn.primary} min-h-12 tabular-nums`}>
            {lockedOut ? `Wait ${formatElapsed(waitMs)}` : 'Unlock'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
