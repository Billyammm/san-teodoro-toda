import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, LogIn, Minus, Plus, Send, Users, Volume2, VolumeX, X } from 'lucide-react'
import type { CommuterPing, QueueEntry, TodaState } from '../types/toda'
import { playDispatchChime } from '../lib/audio'
import {
  activeQueue, adjustSeats, assignBlocker, assignPing, checkIn, claimedPingIds, dispatchTrip, leadFor, plural, QUICK_BODY_NUMBERS,
  releasePing, removeFromQueue, routeName, shortRoute, undoDispatch,
} from '../lib/todaLogic'
import { formatElapsed, run, showToast, useNow, useToda } from '../lib/useToda'
import { ChoiceChip, SeatDots, btn, field } from './ui'

const MUTE_KEY = 'toda:muted'

const PanelTitle = ({ id, children, aside }: { id: string; children: ReactNode; aside?: ReactNode }) => (
  <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-edge px-4 py-2">
    <h2 id={id} className="flex items-baseline gap-2 font-display text-xl font-bold uppercase tracking-wide text-white">
      {children}
    </h2>
    {aside}
  </div>
)

/** Most recently active body numbers first, so regulars are at the top of the check-in grid. */
function quickBodies(state: TodaState) {
  const seen = new Map<string, number>()
  for (const t of state.trips) seen.set(t.bodyNumber, Math.max(seen.get(t.bodyNumber) ?? 0, t.dispatchedAt))
  for (const e of state.queue) seen.set(e.bodyNumber, Math.max(seen.get(e.bodyNumber) ?? 0, e.dispatchedAt ?? e.checkedInAt))
  return [...QUICK_BODY_NUMBERS].sort((a, b) => (seen.get(b) ?? 0) - (seen.get(a) ?? 0) || a.localeCompare(b))
}

export function TerminalBoard({ split = false }: { split?: boolean }) {
  const { state } = useToda()
  const now = useNow()
  const queue = activeQueue(state.queue)
  const waiting = state.pings.filter((p) => p.status === 'waiting').sort((a, b) => a.createdAt - b.createdAt)
  const enRoute = state.pings.filter((p) => p.status === 'claimed')

  const [muted, setMuted] = useState(() => localStorage.getItem(MUTE_KEY) === '1')
  const [announcement, setAnnouncement] = useState('')
  const seen = useRef<Set<string> | null>(null)
  const waitingKey = waiting.map((p) => p.id).join()
  useEffect(() => {
    const fresh = waiting.filter((p) => seen.current && !seen.current.has(p.id))
    if (fresh.length) {
      if (!muted) playDispatchChime()
      setAnnouncement(`New ping: ${fresh.map((p) => `${plural(p.passengerCount, 'rider')} at ${p.purokLandmark}`).join('; ')}`)
    }
    seen.current = new Set(waiting.map((p) => p.id))
  }, [waitingKey]) // only react to a changed set of waiting pings, not every render

  const toggleMute = () => {
    localStorage.setItem(MUTE_KEY, muted ? '0' : '1')
    setMuted(!muted)
  }

  const [routeId, setRouteId] = useState(state.routes[0]?.id ?? '')
  const [checkInOpen, setCheckInOpen] = useState(queue.length === 0) // folded away once trikes are queued
  const [customBody, setCustomBody] = useState('')
  const [driverName, setDriverName] = useState('')
  const [bodyError, setBodyError] = useState<string | null>(null)
  const bodyInput = useRef<HTMLInputElement>(null)
  const checkInSummary = useRef<HTMLElement>(null)
  const queuedBodies = new Set(queue.map((e) => e.bodyNumber))
  const doCheckIn = (body: string, onFieldError?: (message: string) => void) => {
    if (run((s) => checkIn(s, body, routeId, driverName), `${body.trim().toUpperCase()} checked in · ${shortRoute(routeName(state, routeId))}`, onFieldError)) {
      setCustomBody('')
      setDriverName('')
      setBodyError(null)
    }
  }
  const checkInFor = (id: string) => {
    setRouteId(id)
    setCheckInOpen(true)
    requestAnimationFrame(() => {
      checkInSummary.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
      checkInSummary.current?.focus()
    })
  }

  const assign = (p: CommuterPing) => {
    const target = queue.find((e) => e.routeId === p.routeId && e.seatsFilled + p.passengerCount <= e.maxSeats)
    run((s) => assignPing(s, p.id), target ? `${target.bodyNumber} is heading to ${p.purokLandmark}` : undefined)
  }
  const nextAssignable = waiting.find((p) => !assignBlocker(state, p))

  return (
    <div className={`grid overflow-hidden rounded-xl bg-board text-white ${split ? 'xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]' : 'lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]'}`}>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      <div className={`min-w-0 border-edge ${split ? 'xl:border-r' : 'lg:border-r'}`}>
        <section aria-labelledby="pings-title">
          <PanelTitle
            id="pings-title"
            aside={
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!nextAssignable}
                  onClick={() => nextAssignable && assign(nextAssignable)}
                  className={`${btn.base} ${btn.ghost} min-h-11 px-3 text-sm`}
                >
                  <Send className="size-4" aria-hidden /> Assign oldest
                </button>
                <button type="button" onClick={toggleMute} aria-pressed={muted} className={`${btn.base} ${btn.ghost} min-h-11 px-3 text-sm ${muted ? 'text-signal-soft' : ''}`}>
                  {muted ? <VolumeX className="size-4" aria-hidden /> : <Volume2 className="size-4" aria-hidden />}
                  Mute chime
                </button>
              </div>
            }
          >
            Incoming Pings
            <span className="font-display text-2xl text-signal tabular-nums">
              {waiting.length}
              <span className="sr-only"> waiting</span>
            </span>
          </PanelTitle>

          <div className="p-3">
            {waiting.length === 0 && <p className="px-1 py-6 text-center text-dim">No commuters waiting. New pings chime and appear here.</p>}
            <ol className="space-y-2">
              {waiting.map((p) => {
                const blocked = assignBlocker(state, p)
                const target = blocked ? undefined : queue.find((e) => e.routeId === p.routeId && e.seatsFilled + p.passengerCount <= e.maxSeats)
                const elapsed = now - p.createdAt
                return (
                  <li key={p.id} className="rounded-lg border border-signal/60 bg-raised p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xl font-bold leading-tight wrap-anywhere">{p.purokLandmark}</p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-dim">
                          <span className="inline-flex items-center gap-1 font-semibold text-white">
                            <Users className="size-4" aria-hidden /> {plural(p.passengerCount, 'rider')}
                          </span>
                          <span>to {shortRoute(routeName(state, p.routeId))}</span>
                          {p.note && <span className="rounded border border-edge px-1.5 text-white">{p.note}</span>}
                        </p>
                      </div>
                      <p className={`shrink-0 font-display text-3xl font-bold leading-none tabular-nums ${elapsed > 5 * 60_000 ? 'text-stop-soft' : 'text-signal-soft'}`}>
                        <span className="sr-only">Waiting for </span>
                        {formatElapsed(elapsed)}
                      </p>
                    </div>
                    {blocked ? (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-edge px-3 py-2">
                        <p className="text-sm text-stop-soft">{blocked}</p>
                        <button type="button" onClick={() => checkInFor(p.routeId)} className={`${btn.base} ${btn.ghost} min-h-11 px-3 text-sm`}>
                          <LogIn className="size-4" aria-hidden /> Check in for this route
                        </button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => assign(p)} className={`${btn.base} ${btn.primary} mt-3 min-h-12 w-full text-base`}>
                        <Send className="size-4" aria-hidden /> Assign to #1 Driver ({target?.bodyNumber})
                      </button>
                    )}
                  </li>
                )
              })}
            </ol>

            {enRoute.length > 0 && (
              <>
                <h3 className="mt-5 px-1 text-sm font-semibold text-dim">En route to pick up</h3>
                <ul className="mt-1.5 divide-y divide-edge rounded-lg border border-edge">
                  {enRoute.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                      <span className="min-w-0 wrap-anywhere">
                        <strong className="font-display text-lg">{p.claimedByBodyNo}</strong> → {p.purokLandmark} · {plural(p.passengerCount, 'rider')}
                      </span>
                      <span className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => run((s) => releasePing(s, p.id, 'waiting'), `${p.purokLandmark} is back in Incoming Pings`)}
                          className={`${btn.base} ${btn.ghost} min-h-11 px-3 text-sm`}
                          aria-label={`Unassign ${p.claimedByBodyNo} from ${p.purokLandmark}`}
                        >
                          Unassign
                        </button>
                        <button
                          type="button"
                          onClick={() => run((s) => releasePing(s, p.id, 'cancelled'), `No-show at ${p.purokLandmark}; seats freed`)}
                          className={`${btn.base} ${btn.danger} min-h-11 px-3 text-sm`}
                          aria-label={`Mark ${p.purokLandmark} as no-show`}
                        >
                          No-show
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </section>

        <details className="group border-t border-edge" open={checkInOpen} onToggle={(e) => setCheckInOpen(e.currentTarget.open)}>
          <summary
            ref={checkInSummary}
            className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-2 px-4 font-display text-xl font-bold uppercase tracking-wide text-white focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-sky-600 [&::-webkit-details-marker]:hidden"
          >
            Check in a tricycle
            <ChevronDown className="size-5 text-dim transition-transform duration-200 group-open:rotate-180" aria-hidden />
          </summary>
          <div className="px-4 pb-4">
            <fieldset>
              <legend className="text-sm font-medium text-dim">Route</legend>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {state.routes.map((r) => (
                  <ChoiceChip key={r.id} name="checkin-route" checked={routeId === r.id} onChange={() => setRouteId(r.id)}>
                    {shortRoute(r.name)}
                  </ChoiceChip>
                ))}
              </div>
            </fieldset>
            <p className="mt-3 text-sm font-medium text-dim" id="quick-label">
              Tap a body number (most recent first)
            </p>
            <div role="group" aria-labelledby="quick-label" className="mt-1.5 grid grid-cols-4 gap-1.5 sm:grid-cols-5">
              {quickBodies(state).map((b) => (
                <button
                  key={b}
                  type="button"
                  disabled={queuedBodies.has(b)}
                  onClick={() => doCheckIn(b)}
                  className={`${btn.base} ${btn.ghost} min-h-12 font-display text-lg tracking-wide disabled:line-through`}
                  aria-label={queuedBodies.has(b) ? `${b}, already in queue` : `Check in ${b}`}
                >
                  {b}
                </button>
              ))}
            </div>
            <form
              className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                doCheckIn(customBody, (message) => {
                  setBodyError(message)
                  bodyInput.current?.focus()
                })
              }}
            >
              <label className="text-sm font-medium text-dim">
                Other body no.
                <input
                  ref={bodyInput}
                  name="bodyNumber"
                  value={customBody}
                  onChange={(e) => {
                    setCustomBody(e.target.value)
                    setBodyError(null)
                  }}
                  aria-invalid={bodyError ? true : undefined}
                  aria-describedby={bodyError ? 'body-error' : undefined}
                  autoComplete="off"
                  maxLength={12}
                  placeholder="ST-021"
                  className={`${field.dark} font-display text-lg uppercase tracking-wide`}
                />
              </label>
              <label className="text-sm font-medium text-dim">
                Driver (optional)
                <input name="driverName" value={driverName} onChange={(e) => setDriverName(e.target.value)} maxLength={40} className={field.dark} />
              </label>
              <button type="submit" className={`${btn.base} ${btn.primary} min-h-12 px-5`}>
                Check In
              </button>
              {bodyError && (
                <p id="body-error" role="alert" className="rounded-md border border-stop-soft/60 bg-stop/20 px-3 py-2 font-semibold text-white sm:col-span-3">
                  {bodyError}
                </p>
              )}
            </form>
          </div>
        </details>
      </div>

      <section aria-labelledby="queue-title" className={`min-w-0 border-t border-edge ${split ? 'xl:border-t-0' : 'lg:border-t-0'}`}>
        <PanelTitle id="queue-title" aside={<span className="text-sm text-dim">First in, first out · {plural(queue.length, 'tricycle')}</span>}>
          Tricycle Queue
        </PanelTitle>
        <div className="p-3">
          {queue.length === 0 && <p className="px-1 py-6 text-center text-dim">Queue is empty. Check in the first tricycle to start the line.</p>}
          <ol className="space-y-2">
            {queue.map((e) => (
              <QueueCard key={e.id} entry={e} route={routeName(state, e.routeId)} lead={leadFor(state.queue, e.routeId)} now={now} />
            ))}
          </ol>
        </div>
      </section>
    </div>
  )
}

function dispatch(e: QueueEntry) {
  const at = Date.now()
  let pingIds: string[] = []
  const ok = run((s) => {
    pingIds = claimedPingIds(s, e.bodyNumber)
    return dispatchTrip(s, e.id, at)
  })
  if (!ok) return
  showToast(`${e.bodyNumber} dispatched with ${plural(e.seatsFilled, 'passenger')}`, 'ok', {
    label: 'Undo',
    onClick: () =>
      run((s) => {
        const trip = s.trips.find((t) => t.bodyNumber === e.bodyNumber && t.dispatchedAt === at)
        return undoDispatch(s, e.id, trip?.id ?? '', pingIds)
      }, `${e.bodyNumber} is back in line`),
  })
}

function QueueCard({ entry: e, route, lead, now }: { entry: QueueEntry; route: string; lead?: QueueEntry; now: number }) {
  const first = e.position === 1
  const routeLead = e.status === 'boarding'
  const full = e.seatsFilled >= e.maxSeats
  const big = routeLead ? 'min-h-14 text-lg' : 'min-h-12 text-base'
  const edge = full ? 'border-go-soft' : first ? 'border-signal' : 'border-edge'
  return (
    <li className={`rounded-lg border bg-raised p-3 ${edge}`} aria-label={`Position ${e.position}: ${e.bodyNumber}`}>
      <div className="flex items-start gap-3">
        <span className={`w-12 shrink-0 font-display font-bold leading-none tabular-nums ${first ? 'text-5xl text-signal' : 'text-3xl text-dim'}`}>
          <span className="sr-only">Position </span>
          {e.position}
        </span>
        <div className="min-w-0 flex-1">
          <p className={`font-display font-bold leading-none tracking-wide ${first ? 'text-4xl' : 'text-2xl'}`}>{e.bodyNumber}</p>
          <p className="mt-1 text-sm text-dim">
            {shortRoute(route)}
            {e.driverName ? ` · ${e.driverName}` : ''} · in line {formatElapsed(now - e.checkedInAt)}
          </p>
          <p className="mt-1 text-sm font-semibold">
            {full ? (
              <span className="text-go-soft">Full · ready to go</span>
            ) : first ? (
              <span className="text-signal">Next to depart</span>
            ) : routeLead ? (
              <span className="text-signal-soft">Boarding · first on this route</span>
            ) : (
              <span className="text-dim">Behind {lead?.bodyNumber}</span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.confirm(`Remove ${e.bodyNumber} from the queue without logging a trip?`) && run((s) => removeFromQueue(s, e.id), `${e.bodyNumber} left the queue`)}
          aria-label={`Remove ${e.bodyNumber} from queue`}
          className={`${btn.base} size-11 shrink-0 text-dim hover:bg-panel hover:text-white`}
        >
          <X className="size-5" aria-hidden />
        </button>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <SeatDots filled={e.seatsFilled} max={e.maxSeats} size={first ? 'lg' : 'md'} />
        <span className="font-display text-lg font-semibold tabular-nums" aria-hidden>
          {e.seatsFilled}/{e.maxSeats}
        </span>
      </div>
      <div className={`mt-2 grid gap-2 ${routeLead ? 'grid-cols-[1fr_1fr_2fr]' : 'grid-cols-2'}`}>
        <button type="button" disabled={e.seatsFilled <= 0} onClick={() => run((s) => adjustSeats(s, e.id, -1))} className={`${btn.base} ${btn.ghost} ${big}`} aria-label={`−1 Seat for ${e.bodyNumber}`}>
          <Minus className="size-5" aria-hidden /> Seat
        </button>
        <button type="button" disabled={full} onClick={() => run((s) => adjustSeats(s, e.id, 1))} className={`${btn.base} ${btn.ghost} ${big}`} aria-label={`+1 Seat for ${e.bodyNumber}`}>
          <Plus className="size-5" aria-hidden /> Seat
        </button>
        {routeLead && (
          <button
            type="button"
            disabled={e.seatsFilled < 1}
            onClick={() => dispatch(e)}
            className={`${btn.base} ${full ? btn.success : btn.primary} ${big} px-2 text-balance`}
            aria-label={`Dispatch Trip for ${e.bodyNumber}`}
            aria-describedby={e.seatsFilled < 1 ? `nodispatch-${e.id}` : undefined}
          >
            <Send className="size-5 shrink-0" aria-hidden /> Dispatch
          </button>
        )}
      </div>
      {routeLead && e.seatsFilled < 1 && (
        <p id={`nodispatch-${e.id}`} className="mt-1.5 text-sm text-dim">
          Add a rider to dispatch.
        </p>
      )}
    </li>
  )
}
