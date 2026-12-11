import { useState, type ReactNode } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Download, KeyRound, Printer, RotateCcw, Save, TriangleAlert } from 'lucide-react'
import type { RouteOption } from '../types/toda'
import { getPin, savePin } from '../lib/dispatcherLock'
import { DEFAULT_PIN, dailySummary, isValidPin, tripsToCsv, updateRoute } from '../lib/todaLogic'
import { run, showToast, useToda } from '../lib/useToda'
import { getSyncEngine } from '../services/syncEngine'
import { btn, field } from './ui'

const commuterUrl = () => `${window.location.origin}/?view=commuter`

const Card = ({ id, title, aside, children, className = '' }: { id: string; title: string; aside?: ReactNode; children: ReactNode; className?: string }) => (
  <section aria-labelledby={id} className={`rounded-xl border border-line bg-card p-4 ${className}`}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id={id} className="font-display text-xl font-bold uppercase tracking-wide">
        {title}
      </h2>
      {aside}
    </div>
    {children}
  </section>
)

export function SetupView() {
  const { state, mode } = useToda()
  const summary = dailySummary(state.trips)

  const exportCsv = () => {
    const blob = new Blob(['﻿' + tripsToCsv(summary.today)], { type: 'text/csv;charset=utf-8' }) // BOM so Excel reads ₱ and →
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `san-teodoro-toda-trips-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const [resetting, setResetting] = useState(false)
  const reset = () => {
    if (!window.confirm('Reset all queue, ping and trip data to the San Teodoro demo starting point?')) return
    setResetting(true)
    getSyncEngine()
      .reset()
      .then(
        () => showToast('Demo data reset.'),
        (err: unknown) => showToast(`Reset failed: ${err instanceof Error ? err.message : String(err)}`, 'error'),
      )
      .finally(() => setResetting(false))
  }

  return (
    <div className="grid gap-3 text-ink lg:grid-cols-2">
      <Card
        id="summary-title"
        className="lg:col-span-2"
        title={`Today · ${new Date().toLocaleDateString('en-PH', { dateStyle: 'long' })}`}
        aside={
          <button type="button" onClick={exportCsv} disabled={summary.tripCount === 0} className={`${btn.base} ${btn.ghostLight} min-h-12 px-4`}>
            <Download className="size-5" aria-hidden /> Export .csv
          </button>
        }
      >
        <dl className="mt-4 grid divide-line border-t border-line sm:grid-cols-3 sm:divide-x">
          <div className="py-3 sm:pr-4">
            <dt className="text-sm font-medium text-muted">Trips dispatched</dt>
            <dd className="font-display text-5xl font-bold tabular-nums">{summary.tripCount}</dd>
          </div>
          <div className="py-3 sm:px-4">
            <dt className="text-sm font-medium text-muted">Passengers served</dt>
            <dd className="font-display text-5xl font-bold tabular-nums">{summary.passengers}</dd>
          </div>
          <div className="py-3 sm:pl-4">
            <dt className="text-sm font-medium text-muted">Trips per body number</dt>
            <dd className="mt-1">
              {summary.perBody.length === 0 ? (
                <span className="text-muted">No trips yet today.</span>
              ) : (
                <ul className="space-y-0.5">
                  {summary.perBody.map(([body, n]) => (
                    <li key={body} className="flex justify-between gap-3">
                      <span className="font-display text-lg font-semibold">{body}</span>
                      <span className="tabular-nums">
                        {n} trip{n === 1 ? '' : 's'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </dd>
          </div>
        </dl>
      </Card>

      <Card
        id="qr-title"
        title="Waiting Shed QR Poster"
        aside={
          <button type="button" onClick={() => window.print()} className={`${btn.base} ${btn.primary} min-h-12 px-4`}>
            <Printer className="size-5" aria-hidden /> Print Poster
          </button>
        }
      >
        <div id="qr-poster" className="mx-auto mt-4 max-w-sm border-[6px] border-ink bg-white text-center text-ink">
          <div className="bg-signal px-5 py-4">
            <p className="font-display text-sm font-semibold uppercase tracking-widest">Brgy. San Teodoro · Mabini, Batangas</p>
            <p className="font-display text-4xl font-bold uppercase leading-none">San Teodoro TODA Express</p>
          </div>
          <div className="px-5 pb-5">
            <div className="mx-auto mt-4 w-fit">
              <QRCodeSVG value={commuterUrl()} size={220} level="M" marginSize={2} title="QR code: open the San Teodoro TODA commuter page" />
            </div>
            <p className="mt-3 font-display text-2xl font-bold uppercase">I-scan para tumawag ng tricycle</p>
            <p className="text-base text-muted">Scan to tell the Proper terminal you're waiting. No login needed.</p>
            <ol className="mx-auto mt-3 max-w-xs list-decimal pl-6 text-left text-base">
              <li>Piliin kung nasaan ka: Proper, Balanoy, Guitisan, Aguada o Bayan</li>
              <li>Pindutin ang "Tawagin ang tricycle"</li>
            </ol>
            <p className="mt-3 break-all font-mono text-xs text-muted">{commuterUrl()}</p>
          </div>
        </div>
      </Card>

      <div className="space-y-3">
        <Card id="routes-title" title="Routes & Fares">
          <div className="mt-3 divide-y divide-line border-t border-line">
            {state.routes.map((r) => (
              <RouteEditor key={`${r.id}:${r.name}:${r.baseFare}:${r.estimatedMinutes}`} route={r} />
            ))}
          </div>
        </Card>

        <PinEditor />

        {mode === 'demo' && ( // live terminals never get a one-tap wipe
          <Card id="reset-title" title="Demo Data">
            <p className="mt-1 text-muted">
              Restores 4 queued tricycles (ST-001, ST-004, ST-009, ST-012) on the Bayan and Sitio routes, 2 waiting commuters at Balanoy and Aguada, and
              clears today's trips on every open tab.
            </p>
            <button type="button" onClick={reset} disabled={resetting} className={`${btn.base} ${btn.dangerLight} mt-3 min-h-12 px-4`}>
              <RotateCcw className={`size-5 ${resetting ? 'motion-safe:animate-spin' : ''}`} aria-hidden /> {resetting ? 'Resetting…' : 'Reset Demo Data'}
            </button>
          </Card>
        )}
      </div>
    </div>
  )
}

function PinEditor() {
  const [pin, setPin] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isDefault, setIsDefault] = useState(() => getPin() === DEFAULT_PIN)
  const pinInput = (label: string, value: string, set: (v: string) => void) => (
    <label className="text-sm font-medium">
      {label}
      <input
        name={label === 'New PIN' ? 'newPin' : 'repeatPin'}
        type="password"
        inputMode="numeric"
        autoComplete="new-password"
        maxLength={4}
        value={value}
        onChange={(e) => {
          set(e.target.value.replace(/\D/g, '').slice(0, 4))
          setError(null)
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'pin-error' : undefined}
        className={`${field.light} font-display text-xl tracking-[0.4em]`}
      />
    </label>
  )
  return (
    <Card id="pin-title" title="Dispatcher PIN">
      <p className="mt-1 text-muted">Needed to leave the Commuter screen and to open Setup on this device. Stored on this device only.</p>
      {isDefault && (
        <p className="mt-3 flex items-start gap-2 rounded-lg border border-stop/40 bg-stop/8 px-3 py-2 text-stop">
          <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
          <span>
            <strong>Still using the default PIN {DEFAULT_PIN}.</strong> Anyone who knows it can open the board. Set a new one below.
          </span>
        </p>
      )}
      <form
        noValidate
        className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault()
          if (!isValidPin(pin)) return setError('Use exactly 4 digits.')
          if (pin !== confirm) return setError('The two PINs do not match.')
          savePin(pin)
          setIsDefault(pin === DEFAULT_PIN)
          setPin('')
          setConfirm('')
          setError(null)
          showToast('Dispatcher PIN updated on this device.')
        }}
      >
        {pinInput('New PIN', pin, setPin)}
        {pinInput('Repeat PIN', confirm, setConfirm)}
        <button type="submit" className={`${btn.base} ${btn.ghostLight} min-h-12 px-4`}>
          <KeyRound className="size-5" aria-hidden /> Save PIN
        </button>
        {error && (
          <p id="pin-error" role="alert" className="rounded-md border border-stop/40 bg-stop/8 px-3 py-2 font-semibold text-stop sm:col-span-3">
            {error}
          </p>
        )}
      </form>
    </Card>
  )
}

function RouteEditor({ route }: { route: RouteOption }) {
  const [draft, setDraft] = useState(route)
  const dirty = JSON.stringify(draft) !== JSON.stringify(route)
  return (
    <form
      className="grid gap-2 py-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault()
        run((s) => updateRoute(s, draft), 'Route saved.')
      }}
    >
      <label className="text-sm font-medium sm:col-span-3">
        Route name
        <input name="routeName" value={draft.name} maxLength={60} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={field.light} />
      </label>
      <label className="text-sm font-medium">
        Fare (₱)
        <input name="fare" type="number" inputMode="numeric" min={0} max={1000} value={draft.baseFare} onChange={(e) => setDraft({ ...draft, baseFare: Number(e.target.value) })} className={field.light} />
      </label>
      <label className="text-sm font-medium">
        Minutes
        <input name="minutes" type="number" inputMode="numeric" min={1} max={120} value={draft.estimatedMinutes} onChange={(e) => setDraft({ ...draft, estimatedMinutes: Number(e.target.value) })} className={field.light} />
      </label>
      <button type="submit" disabled={!dirty} className={`${btn.base} ${btn.ghostLight} min-h-12 px-4`}>
        <Save className="size-5" aria-hidden /> Save
      </button>
    </form>
  )
}
