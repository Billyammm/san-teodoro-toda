import { useRef, useState, type ReactNode } from 'react'
import { Check, MapPin, Send } from 'lucide-react'
import type { CommuterPing, RouteOption } from '../types/toda'
import { activeQueue, closePing, createPing, destinationsFor, LANDMARKS, leadFor, pickupMinutes, pingRank, plural, QUICK_TAGS, routeOrigin, shortRoute } from '../lib/todaLogic'
import { setLang, useLang, useT } from '../lib/lang'
import { formatElapsed, run, useNow, useToda } from '../lib/useToda'
import { ChoiceChip, SeatDots, btn, field } from './ui'

const MY_PING_KEY = 'toda:myPing'
const readMyPing = () => {
  try {
    return localStorage.getItem(MY_PING_KEY)
  } catch {
    return null
  }
}
const saveMyPing = (id: string | null) => {
  try {
    if (id) localStorage.setItem(MY_PING_KEY, id)
    else localStorage.removeItem(MY_PING_KEY)
  } catch {
    /* private mode: tracker lasts for this page only */
  }
}

/** Commuter-facing destination names: [Tagalog, English]. */
const DESTINATION_LABEL: Record<string, [string, string]> = {
  'to-bayan': ['Bayan ng Mabini', 'Mabini town proper (Bayan)'],
  'to-sitio': ['Pauwi sa San Teodoro', 'Home to San Teodoro'],
  intra: ['Dito lang sa San Teodoro', 'Within San Teodoro'],
  special: ['Arkila (Special trip)', 'Charter (Special trip)'],
}
type T = ReturnType<typeof useT>
const destinationLabel = (r: RouteOption, t: T) => (DESTINATION_LABEL[r.id] ? t(...DESTINATION_LABEL[r.id]) : shortRoute(r.name))
const fareLabel = (r: RouteOption, t: T) =>
  r.id === 'special' ? t(`₱${r.baseFare} buong tricycle`, `₱${r.baseFare} whole tricycle`) : t(`₱${r.baseFare} bawat tao`, `₱${r.baseFare} per person`)
const fareTotal = (r: RouteOption, pax: number) => (r.id === 'special' ? r.baseFare : r.baseFare * pax)

/** Tagalog line with its English gloss underneath, so both readers find their language. */
const Bilingual = ({ tl, en, className = '' }: { tl: ReactNode; en: string; className?: string }) =>
  useLang() === 'en' ? (
    <span className={`block ${className}`}>{en}</span>
  ) : (
    <span className={`block ${className}`}>
      {tl}
      <span className="block text-sm font-normal normal-case tracking-normal text-muted" lang="en">
        {en}
      </span>
    </span>
  )

/** Tagalog / English switch at the top of the commuter screen. */
function LangSwitch() {
  const lang = useLang()
  return (
    <fieldset className="flex items-center justify-end gap-2">
      <legend className="sr-only">Wika · Language</legend>
      {(
        [
          ['tl', 'Tagalog'],
          ['en', 'English'],
        ] as const
      ).map(([id, label]) => (
        <ChoiceChip key={id} tone="light" name="lang" checked={lang === id} onChange={() => setLang(id)}>
          <span lang={id === 'en' ? 'en' : 'fil'}>{label}</span>
        </ChoiceChip>
      ))}
    </fieldset>
  )
}

const Step = ({ n, tl, en }: { n: number; tl: string; en: string }) => (
  <legend className="flex items-start gap-2 font-semibold">
    <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-ink font-display text-sm text-white" aria-hidden>
      {n}
    </span>
    <Bilingual tl={tl} en={en} />
  </legend>
)

export function CommuterView() {
  const { state } = useToda()
  const now = useNow()
  const lang = useLang()
  const t = useT()
  const [myPingId, setMyPingId] = useState(readMyPing)
  const mine = state.pings.find((p) => p.id === myPingId)
  const myPing = mine && (mine.status === 'waiting' || mine.status === 'claimed') ? mine : undefined

  const [landmark, setLandmark] = useState<string | null>(null) // a LANDMARKS label or 'custom'
  const [customText, setCustomText] = useState('')
  const [destination, setDestination] = useState<string | null>(null)
  const [pax, setPax] = useState(1)
  const [tags, setTags] = useState<string[]>([])
  const [whereError, setWhereError] = useState<string | null>(null)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const firstLandmark = useRef<HTMLInputElement>(null)
  const customInput = useRef<HTMLInputElement>(null)

  const destinationIds = landmark === 'custom' ? state.routes.map((r) => r.id) : landmark ? destinationsFor(landmark) : []
  const destinations = destinationIds.map((id) => state.routes.find((r) => r.id === id)).filter((r): r is RouteOption => !!r)
  const route = destinations.find((r) => r.id === destination) ?? destinations[0]
  const pickLandmark = (l: string) => {
    setLandmark(l)
    setDestination(null) // fall back to that spot's usual destination
    setWhereError(null)
  }

  const canSend = landmark !== null && !!route && (landmark !== 'custom' || customText.trim().length > 0)

  const send = () => {
    const where = landmark === 'custom' ? customText : landmark!
    const id = crypto.randomUUID()
    if (run((s) => createPing(s, { purokLandmark: where, routeId: route!.id, passengerCount: pax, note: tags.join(', ') }, id), undefined, setWhereError)) {
      saveMyPing(id)
      setMyPingId(id)
      setLandmark(null)
      setDestination(null)
      setCustomText('')
      setTags([])
      setPax(1)
    }
  }

  const forget = () => {
    saveMyPing(null)
    setMyPingId(null)
    setConfirmCancel(false)
  }
  const close = (status: 'picked_up' | 'cancelled') => {
    if (!myPing) return
    if (run((s) => closePing(s, myPing.id, status), status === 'picked_up' ? t('Ingat sa biyahe! Safe trip.', 'Have a safe trip!') : t('Kinansela ang tawag mo. Request cancelled.', 'Request cancelled.'))) forget()
  }

  return (
    <div className="space-y-3 text-ink" lang={lang === 'en' ? 'en' : 'fil'}>
      <LangSwitch />
      {myPing ? (
        <Tracker
          ping={myPing}
          now={now}
          confirmCancel={confirmCancel}
          onBoarded={() => close('picked_up')}
          onCancel={() => (myPing.status === 'claimed' && !confirmCancel ? setConfirmCancel(true) : close('cancelled'))}
          onKeep={() => setConfirmCancel(false)}
        />
      ) : mine ? (
        // The terminal closed this request (trike dispatched with them, or marked a no-show).
        <section aria-labelledby="closed-title" className="rounded-xl border border-line bg-card p-4" role="status">
          <h2 id="closed-title" className="font-display text-2xl font-bold uppercase tracking-wide">
            {mine.status === 'picked_up' ? t('Ingat sa biyahe!', 'Have a safe trip!') : t('Isinara ang tawag mo', 'Your request was closed')}
          </h2>
          <p className="mt-1 text-muted">
            {mine.status === 'picked_up'
              ? t(`Umalis na ang ${mine.claimedByBodyNo ?? 'tricycle'}. Safe trip.`, `${mine.claimedByBodyNo ?? 'Your tricycle'} has left the terminal.`)
              : t('The terminal closed your request. Tumawag ulit kung naghihintay ka pa.', 'The terminal closed your request. Call again if you are still waiting.')}
          </p>
          <button type="button" onClick={forget} className={`${btn.base} ${btn.primary} mt-4 min-h-12 w-full text-base`}>
            {mine.status === 'picked_up' ? t('Sige', 'OK') : t('Tumawag ulit · Call again', 'Call again')}
          </button>
        </section>
      ) : (
        <form
          aria-labelledby="ping-title"
          className="rounded-xl border border-line bg-card p-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            if (canSend) return send()
            const custom = landmark === 'custom'
            setWhereError(
              custom
                ? t('Isulat kung saan ka, hal. "Balanoy Crossing". Type your landmark.', 'Type your landmark, e.g. "Balanoy Crossing".')
                : t('Pindutin muna kung nasaan ka. Tap where you are first.', 'Tap where you are first.'),
            )
            ;(custom ? customInput : firstLandmark).current?.focus()
          }}
        >
          <h2 id="ping-title" className="font-display text-2xl font-bold uppercase leading-tight tracking-wide">
            <Bilingual tl="Tumawag ng tricycle" en="Call a tricycle from the terminal" />
          </h2>

          <fieldset className="mt-4" aria-describedby={whereError ? 'where-error' : undefined} aria-invalid={whereError ? true : undefined}>
            <Step n={1} tl="Nasaan ka?" en="Where are you?" />
            <div className="mt-2 flex flex-wrap gap-2">
              {LANDMARKS.map((l, i) => (
                <ChoiceChip key={l.label} tone="light" name="landmark" checked={landmark === l.label} onChange={() => pickLandmark(l.label)} inputRef={i === 0 ? firstLandmark : undefined}>
                  {l.label}
                </ChoiceChip>
              ))}
              <ChoiceChip tone="light" name="landmark" checked={landmark === 'custom'} onChange={() => pickLandmark('custom')}>
                {t('Ibang lugar · Other', 'Somewhere else')}
              </ChoiceChip>
            </div>
            {landmark === 'custom' && (
              <label className="mt-3 block text-sm font-medium">
                {t('Saan ka mismo? ', 'Your landmark')}
                {lang === 'tl' && <span className="font-normal text-muted">Your landmark</span>}
                <input
                  ref={customInput}
                  name="landmark"
                  value={customText}
                  onChange={(e) => {
                    setCustomText(e.target.value)
                    setWhereError(null)
                  }}
                  aria-invalid={whereError ? true : undefined}
                  aria-describedby={whereError ? 'where-error' : undefined}
                  maxLength={60}
                  placeholder={t('hal. Malapit sa kapilya ng San Teodoro', 'e.g. Near San Teodoro Chapel')}
                  className={field.light}
                />
              </label>
            )}
            {whereError && (
              <p id="where-error" role="alert" className="mt-2 rounded-md border border-stop/40 bg-stop/8 px-3 py-2 text-base font-semibold text-stop">
                {whereError}
              </p>
            )}
          </fieldset>

          {destinations.length > 0 && (
            <fieldset className="mt-5">
              <Step n={2} tl="Papunta saan?" en="Where are you going?" />
              <div className="mt-2 grid gap-2">
                {destinations.map((r) => (
                  <ChoiceChip key={r.id} tone="light" fill name="destination" checked={route?.id === r.id} onChange={() => setDestination(r.id)}>
                    <span className="flex w-full items-center justify-between gap-3 py-1.5 text-left">
                      <span>{destinationLabel(r, t)}</span>
                      <span className="shrink-0 text-sm font-medium tabular-nums">{fareLabel(r, t)}</span>
                    </span>
                  </ChoiceChip>
                ))}
              </div>
            </fieldset>
          )}

          <fieldset className="mt-5">
            <Step n={destinations.length ? 3 : 2} tl="Ilan kayo?" en="How many riders?" />
            <div className="mt-2 grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map((n) => (
                <ChoiceChip key={n} tone="light" fill name="pax" checked={pax === n} onChange={() => setPax(n)}>
                  <span className="flex flex-col py-1.5">
                    <span className="font-display text-2xl leading-none">{n}</span>
                    <span className="text-xs font-medium">{t('tao', n === 1 ? 'rider' : 'riders')}</span>
                  </span>
                </ChoiceChip>
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-5">
            <legend className="text-sm font-medium text-muted">{t('Dagdag na tala (optional note)', 'Optional note')}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {QUICK_TAGS.map((t) => (
                <ChoiceChip
                  key={t}
                  tone="light"
                  type="checkbox"
                  name="tags"
                  checked={tags.includes(t)}
                  onChange={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])}
                >
                  {t}
                </ChoiceChip>
              ))}
            </div>
          </fieldset>

          {canSend && route && (
            <p className="mt-5 flex items-baseline justify-between gap-3 border-t border-line pt-3 text-base">
              <span className="min-w-0 wrap-anywhere">
                {landmark === 'custom' ? customText.trim() : landmark} → {destinationLabel(route, t)}
              </span>
              <span className="shrink-0 font-display text-2xl font-bold tabular-nums">≈ ₱{fareTotal(route, pax)}</span>
            </p>
          )}
          <button type="submit" className={`${btn.base} ${btn.primary} mt-3 min-h-14 w-full text-lg ${canSend ? '' : 'opacity-60'}`}>
            <Send className="size-5" aria-hidden /> {t('Tawagin ang tricycle', 'Call a tricycle')}
          </button>
          <p className="mt-1.5 text-center text-sm text-muted">{canSend ? t('Makikita agad ng terminal · Notify terminal drivers', 'The terminal drivers see it right away') : t('Pindutin muna kung nasaan ka · Pick your location first', 'Pick your location first')}</p>
        </form>
      )}

      <Pulse />
    </div>
  )
}

function Tracker(props: {
  ping: CommuterPing
  now: number
  confirmCancel: boolean
  onBoarded: () => void
  onCancel: () => void
  onKeep: () => void
}) {
  const { ping, now, confirmCancel, onBoarded, onCancel, onKeep } = props
  const { state } = useToda()
  const t = useT()
  const route = state.routes.find((r) => r.id === ping.routeId)
  const lead = leadFor(state.queue, ping.routeId)
  const minutes = pickupMinutes(ping.purokLandmark)
  const claimed = ping.status === 'claimed'
  return (
    <section aria-labelledby="tracker-title" className="overflow-hidden rounded-xl border border-line bg-card">
      <div role="status" aria-live="polite">
        {claimed ? (
          <div className="bg-go px-4 py-4 text-white">
            <h2 id="tracker-title" className="font-display text-sm font-semibold uppercase tracking-widest text-white/85">
              {t('Papunta na sa iyo · Driver assigned', 'Driver assigned')}
            </h2>
            {t(
              <p className="mt-1 text-xl font-bold leading-snug wrap-anywhere">
                Papunta na ang {ping.claimedByBodyNo} sa {ping.purokLandmark}
                {minutes ? ` (~${minutes} min)` : ''}
              </p>,
              null,
            )}
            <p className={`mt-1 wrap-anywhere ${t('text-sm text-white/85', 'text-xl font-bold leading-snug')}`} lang="en">
              Tricycle {ping.claimedByBodyNo} is on the way to {ping.purokLandmark}!{minutes ? ` (~${minutes} mins)` : ''}
            </p>
          </div>
        ) : (
          <div className="px-4 pt-4">
            <h2 id="tracker-title" className="font-display text-2xl font-bold uppercase leading-tight tracking-wide">
              <Bilingual tl="Hinihintay ang driver" en="Waiting for a driver" />
            </h2>
            <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-line pt-3">
              <div>
                <dt className="text-sm text-muted">{t('Pila ng tawag · Your place', 'Your place in line')}</dt>
                <dd className="font-display text-3xl font-bold tabular-nums">#{pingRank(state, ping.id)}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted">{t('Naghihintay · Waiting', 'Waiting for')}</dt>
                <dd className="font-display text-3xl font-bold tabular-nums">{formatElapsed(now - ping.createdAt)}</dd>
              </div>
            </dl>
            <p className="mt-2 text-sm text-muted">
              {lead
                ? t(
                    `Susunod: ${lead.bodyNumber} · ${lead.seatsFilled}/${lead.maxSeats} upuan. Nakita na ng terminal ang tawag mo.`,
                    `Next up: ${lead.bodyNumber} · ${lead.seatsFilled}/${lead.maxSeats} seats. The terminal has seen your request.`,
                  )
                : t(
                    'Wala pang tricycle sa pila para sa rutang ito. Matagal? Lumapit sa terminal sa Proper.',
                    'No tricycle is queued for this route yet. Taking long? Walk to the terminal at Proper.',
                  )}
            </p>
          </div>
        )}
      </div>
      <div className="px-4 pb-4">
        <p className="mt-3 flex items-start gap-1.5 text-sm text-muted wrap-anywhere">
          <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
          {ping.purokLandmark} → {route ? destinationLabel(route, t) : '—'} · {plural(ping.passengerCount, t('tao', 'rider'), t('tao', 'riders'))}
          {ping.note ? ` · ${ping.note}` : ''}
        </p>
        {claimed && (
          <button type="button" onClick={onBoarded} className={`${btn.base} ${btn.success} mt-3 min-h-14 w-full text-lg`}>
            <Check className="size-5" aria-hidden /> {t("Nakasakay na ako · I've boarded", "I've boarded")}
          </button>
        )}
        {confirmCancel ? (
          <div className="mt-3 rounded-lg border border-stop/40 p-3" role="alert">
            <p className="font-semibold">
              {t(
                `Papunta na ang ${ping.claimedByBodyNo}. Sigurado ka bang hindi ka na sasakay?`,
                `${ping.claimedByBodyNo} is already on the way. Are you sure you won't ride?`,
              )}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" onClick={onKeep} className={`${btn.base} ${btn.ghostLight} min-h-12`}>
                {t('Sasakay pa', "I'll still ride")}
              </button>
              <button type="button" onClick={onCancel} className={`${btn.base} ${btn.dangerLight} min-h-12`}>
                {t('Oo, i-cancel', 'Yes, cancel')}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={onCancel} className="mt-2 min-h-12 w-full cursor-pointer rounded-lg text-base font-semibold text-stop underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-sky-600">
            {t('Hindi na ako sasakay · Cancel my request', 'Cancel my request')}
          </button>
        )}
      </div>
    </section>
  )
}

/** What's at each terminal right now, by where tricycles actually wait. */
function Pulse() {
  const { state } = useToda()
  const t = useT()
  const queue = activeQueue(state.queue)
  const fetching = new Map(state.pings.filter((p) => p.status === 'claimed').map((p) => [p.claimedByBodyNo, p.purokLandmark]))
  const groups = (['Proper', 'Bayan'] as const).map((origin) => ({
    origin,
    routes: state.routes.filter((r) => routeOrigin(r.id) === origin),
    count: queue.filter((e) => routeOrigin(e.routeId) === origin).length,
  }))
  return (
    <section aria-labelledby="pulse-title" className="rounded-xl border border-line bg-card">
      <h2 id="pulse-title" className="flex items-center gap-2 border-b border-line px-4 py-3 font-display text-xl font-bold uppercase tracking-wide">
        <span className="size-2 rounded-full bg-go" aria-hidden />
        {t('Pila ngayon', 'Queue now')} {t(<span className="font-sans text-sm font-normal normal-case tracking-normal text-muted">Terminal pulse</span>, null)}
      </h2>
      {groups.map((g) => (
        <div key={g.origin}>
          <h3 className="bg-paper px-4 py-1.5 text-sm font-semibold text-muted">
            {t(`Sa ${g.origin} · ${g.count} nakapila`, `At ${g.origin} · ${g.count} queued`)}
          </h3>
          <ul className="divide-y divide-line">
            {g.routes.map((r) => {
              const onRoute = queue.filter((e) => e.routeId === r.id)
              const lead = onRoute[0]
              if (!lead)
                return (
                  <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm text-muted">
                    <span>{destinationLabel(r, t)}</span>
                    <span>{t('Wala pang tricycle', 'No tricycle yet')}</span>
                  </li>
                )
              const full = lead.seatsFilled >= lead.maxSeats
              const pickup = fetching.get(lead.bodyNumber)
              const status = pickup
                ? t(`Sumusundo sa ${pickup}`, `Picking up at ${pickup}`)
                : full
                  ? t('Puno · aalis na', 'Full · leaving now')
                  : lead.seatsFilled >= 2
                    ? t('Malapit nang umalis', 'Leaving soon')
                    : t('Naghihintay ng pasahero', 'Waiting for riders')
              return (
                <li key={r.id} className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3 ${full ? 'bg-go/8' : ''}`}>
                  <span className="font-display text-2xl font-bold leading-none">{lead.bodyNumber}</span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      <span className="sr-only">{t('Papunta sa ', 'Going to ')}</span>
                      {destinationLabel(r, t)}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted">
                      <SeatDots filled={lead.seatsFilled} max={lead.maxSeats} tone="light" />
                      <span className={`tabular-nums ${full ? 'font-semibold text-go' : ''}`}>
                        {lead.seatsFilled}/{lead.maxSeats} · {status}
                      </span>
                      {onRoute.length > 1 && <span>+{onRoute.length - 1} {t('kasunod', 'behind')}</span>}
                    </p>
                  </div>
                  <span className="text-sm font-semibold tabular-nums">₱{r.baseFare}</span>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </section>
  )
}
