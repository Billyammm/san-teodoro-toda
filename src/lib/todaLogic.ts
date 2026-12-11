import type { ActionResult, CommuterPing, QueueEntry, RouteOption, TodaState, TripLog } from '../types/toda'

// Pure state transitions. Every screen and both sync modes go through these.

export const MAX_SEATS = 4

export const DEFAULT_ROUTES: RouteOption[] = [
  { id: 'to-bayan', name: 'San Teodoro → Bayan ng Mabini (Poblacion)', baseFare: 20, estimatedMinutes: 15 },
  { id: 'to-sitio', name: 'Bayan ng Mabini → San Teodoro (Sitios)', baseFare: 20, estimatedMinutes: 15 },
  { id: 'intra', name: 'Intra-Barangay: Proper ↔ Balanoy / Guitisan / Aguada', baseFare: 15, estimatedMinutes: 6 },
  { id: 'special', name: 'Special Trip (Charter — San Teodoro / Mabini)', baseFare: 80, estimatedMinutes: 20 },
]

/**
 * Quick-tap pickup points, in the order commuters see them. `routeId` is the usual destination (sitios head to Bayan,
 * Bayan heads home); `pickupMinutes` is a rough ride from the Proper terminal, used for the "on the way" estimate.
 */
export const LANDMARKS: { label: string; routeId: string; pickupMinutes: number }[] = [
  { label: 'Proper (Terminal)', routeId: 'to-bayan', pickupMinutes: 1 },
  { label: 'Balanoy', routeId: 'to-bayan', pickupMinutes: 4 },
  { label: 'Guitisan', routeId: 'to-bayan', pickupMinutes: 5 },
  { label: 'Aguada', routeId: 'to-bayan', pickupMinutes: 6 },
  { label: 'Bayan ng Mabini (Waiting Area)', routeId: 'to-sitio', pickupMinutes: 2 },
]

/** Where commuters at a pickup point can go: the usual route first. Bayan riders go home or charter. */
export const destinationsFor = (landmark: string) =>
  LANDMARKS.find((l) => l.label === landmark)?.routeId === 'to-sitio' ? ['to-sitio', 'special'] : ['to-bayan', 'intra', 'special']

/** Tricycles for the Sitios return trip wait at Bayan; every other route leaves from the Proper terminal. */
export const routeOrigin = (routeId: string) => (routeId === 'to-sitio' ? 'Bayan' : 'Proper')

export const pickupMinutes = (landmark: string) => LANDMARKS.find((l) => l.label === landmark)?.pickupMinutes

export const QUICK_TAGS = ['With Cargo/Groceries', 'Student', 'Senior/PWD']

export const QUICK_BODY_NUMBERS = Array.from({ length: 20 }, (_, i) => `ST-${String(i + 1).padStart(3, '0')}`)

const uid = () => crypto.randomUUID()

export function seedState(now = Date.now()): TodaState {
  const min = 60_000
  const entry = (bodyNumber: string, routeId: string, seatsFilled: number, ago: number, driverName?: string): QueueEntry => ({
    id: uid(), bodyNumber, driverName, routeId, status: 'waiting', seatsFilled, maxSeats: MAX_SEATS, position: 0, checkedInAt: now - ago * min,
  })
  return {
    routes: DEFAULT_ROUTES.map((r) => ({ ...r })),
    queue: normalizeQueue([
      entry('ST-001', 'to-bayan', 2, 25, 'Mang Ramon'),
      entry('ST-004', 'to-sitio', 1, 18, 'Kuya Jun'),
      entry('ST-009', 'to-bayan', 0, 11),
      entry('ST-012', 'to-sitio', 0, 6, 'Mang Edwin'),
    ]),
    pings: [
      { id: uid(), purokLandmark: 'Balanoy', routeId: 'to-bayan', passengerCount: 2, note: 'With Cargo/Groceries', status: 'waiting', createdAt: now - 6 * min },
      { id: uid(), purokLandmark: 'Aguada', routeId: 'to-bayan', passengerCount: 1, note: 'Student', status: 'waiting', createdAt: now - 3 * min },
    ],
    trips: [],
  }
}

export const activeQueue = (queue: QueueEntry[]) =>
  queue.filter((e) => e.status !== 'dispatched').sort((a, b) => a.position - b.position || a.checkedInAt - b.checkedInAt)

/** Renumbers active entries 1..n in FIFO order; the first entry of each route is the one boarding. */
export function normalizeQueue(queue: QueueEntry[]): QueueEntry[] {
  const seen = new Set<string>()
  const active = activeQueue(queue).map((e, i) => {
    const status = seen.has(e.routeId) ? 'waiting' : 'boarding'
    seen.add(e.routeId)
    return { ...e, position: i + 1, status } as QueueEntry
  })
  return [...active, ...queue.filter((e) => e.status === 'dispatched')]
}

/** Short label for chips and cards: the destination after "→", else the part before ":" or "(". */
export const shortRoute = (name: string) => (name.includes('→') ? name.split('→').pop()! : name.split(/[:(]/)[0]).trim()

export const DEFAULT_PIN = '1234'
export const isValidPin = (pin: string) => /^\d{4}$/.test(pin)

/** Wrong-PIN tracking. Every PIN_MAX_TRIES misses locks the dialog; each lockout doubles, capped at 15 minutes. */
export const PIN_MAX_TRIES = 5
export const PIN_LOCKOUT_MS = 30_000
export interface PinGuard {
  fails: number
  lockedUntil: number
}
export const NO_PIN_FAILS: PinGuard = { fails: 0, lockedUntil: 0 }

export function checkPinAttempt(guard: PinGuard, correct: boolean, now = Date.now()): { ok: boolean; guard: PinGuard } {
  if (now < guard.lockedUntil) return { ok: false, guard } // locked out: not even checked
  if (correct) return { ok: true, guard: NO_PIN_FAILS }
  const fails = guard.fails + 1
  const rounds = Math.floor(fails / PIN_MAX_TRIES)
  const lockedUntil = fails % PIN_MAX_TRIES === 0 ? now + Math.min(PIN_LOCKOUT_MS * 2 ** (rounds - 1), 15 * 60_000) : 0
  return { ok: false, guard: { fails, lockedUntil } }
}

/** Wrong tries left before the next lockout. */
export const pinTriesLeft = (guard: PinGuard) => PIN_MAX_TRIES - (guard.fails % PIN_MAX_TRIES)

export const routeName = (state: TodaState, routeId: string) =>
  state.routes.find((r) => r.id === routeId)?.name ?? 'Unknown route'

/** The first queued tricycle on a route: the one commuters see as "Boarding". */
export const leadFor = (queue: QueueEntry[], routeId: string) => activeQueue(queue).find((e) => e.routeId === routeId)

const findActive = (state: TodaState, entryId: string) =>
  state.queue.find((e) => e.id === entryId && e.status !== 'dispatched')

export function checkIn(state: TodaState, bodyNumber: string, routeId: string, driverName = '', now = Date.now()): ActionResult {
  const body = bodyNumber.trim().toUpperCase()
  if (!/^[A-Z0-9-]{1,12}$/.test(body)) return { error: 'Enter a body number like ST-001 (letters, numbers, dash).' }
  if (!state.routes.some((r) => r.id === routeId)) return { error: 'Pick a route first.' }
  if (activeQueue(state.queue).some((e) => e.bodyNumber === body)) return { error: `${body} is already in the queue.` }
  const position = activeQueue(state.queue).length + 1
  const entry: QueueEntry = {
    id: uid(), bodyNumber: body, driverName: driverName.trim().slice(0, 40) || undefined, routeId,
    status: 'waiting', seatsFilled: 0, maxSeats: MAX_SEATS, position, checkedInAt: now,
  }
  return { state: { ...state, queue: normalizeQueue([...state.queue, entry]) } }
}

export const clampSeats = (n: number, max = MAX_SEATS) => Math.min(max, Math.max(0, n))

export function adjustSeats(state: TodaState, entryId: string, delta: number): ActionResult {
  const entry = findActive(state, entryId)
  if (!entry) return { error: 'That tricycle is no longer in the queue.' }
  const seatsFilled = clampSeats(entry.seatsFilled + delta, entry.maxSeats)
  return { state: { ...state, queue: state.queue.map((e) => (e.id === entryId ? { ...e, seatsFilled } : e)) } }
}

export function dispatchTrip(state: TodaState, entryId: string, now = Date.now()): ActionResult {
  const entry = findActive(state, entryId)
  if (!entry) return { error: 'That tricycle is no longer in the queue.' }
  if (entry.status !== 'boarding') {
    const lead = leadFor(state.queue, entry.routeId)
    return { error: `${entry.bodyNumber} is not next on its route. Dispatch ${lead?.bodyNumber ?? 'the lead tricycle'} first.` }
  }
  if (entry.seatsFilled < 1) return { error: `${entry.bodyNumber} has no passengers yet. Add a seat before dispatching.` }
  const trip: TripLog = { id: uid(), bodyNumber: entry.bodyNumber, routeName: routeName(state, entry.routeId), passengerCount: entry.seatsFilled, dispatchedAt: now }
  const queue = state.queue.map((e) => (e.id === entryId ? { ...e, status: 'dispatched' as const, dispatchedAt: now } : e))
  // The trike left with its riders, so the pickups it was fetching are done.
  const pings = state.pings.map((p) => (p.status === 'claimed' && p.claimedByBodyNo === entry.bodyNumber ? { ...p, status: 'picked_up' as const } : p))
  return { state: { ...state, queue: normalizeQueue(queue), pings, trips: [...state.trips, trip] } }
}

/** Ids of the pickups a dispatch of this tricycle would close; the screen keeps them so the dispatch can be undone. */
export const claimedPingIds = (state: TodaState, bodyNumber: string) =>
  state.pings.filter((p) => p.status === 'claimed' && p.claimedByBodyNo === bodyNumber).map((p) => p.id)

/** Reverses a dispatch: the tricycle returns to its old place in line, the trip log entry and closed pickups are restored. */
export function undoDispatch(state: TodaState, entryId: string, tripId: string, pingIds: string[]): ActionResult {
  const entry = state.queue.find((e) => e.id === entryId && e.status === 'dispatched')
  if (!entry) return { error: 'That dispatch can no longer be undone.' }
  if (activeQueue(state.queue).some((e) => e.bodyNumber === entry.bodyNumber)) return { error: `${entry.bodyNumber} is already back in the queue.` }
  const back = { ...entry, status: 'waiting' as const, position: entry.position - 0.5 } // sorts just ahead of whoever took its place
  return {
    state: {
      ...state,
      queue: normalizeQueue(state.queue.map((e) => (e.id === entryId ? back : e))),
      trips: state.trips.filter((t) => t.id !== tripId),
      pings: state.pings.map((p) => (pingIds.includes(p.id) && p.status === 'picked_up' ? { ...p, status: 'claimed' as const } : p)),
    },
  }
}

export function removeFromQueue(state: TodaState, entryId: string): ActionResult {
  const entry = findActive(state, entryId)
  if (!entry) return { error: 'That tricycle is no longer in the queue.' }
  // Its pickups go back to waiting so another tricycle can be assigned.
  const pings = state.pings.map((p) =>
    p.status === 'claimed' && p.claimedByBodyNo === entry.bodyNumber ? { ...p, status: 'waiting' as const, claimedByBodyNo: undefined } : p,
  )
  return { state: { ...state, queue: normalizeQueue(state.queue.filter((e) => e.id !== entryId)), pings } }
}

/** The first tricycle on the ping's route that still has room for the whole group. */
export const pickTricycle = (queue: QueueEntry[], ping: CommuterPing) =>
  activeQueue(queue).find((e) => e.routeId === ping.routeId && e.seatsFilled + ping.passengerCount <= e.maxSeats)

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Why a waiting ping can't be assigned yet, or null when a tricycle can take it. One message for button hint and error. */
export function assignBlocker(state: TodaState, ping: CommuterPing): string | null {
  if (!leadFor(state.queue, ping.routeId)) return `No tricycle queued for ${shortRoute(routeName(state, ping.routeId))} yet.`
  if (!pickTricycle(state.queue, ping)) return `No tricycle on ${shortRoute(routeName(state, ping.routeId))} has ${plural(ping.passengerCount, 'free seat')}.`
  return null
}

export function assignPing(state: TodaState, pingId: string): ActionResult {
  const ping = state.pings.find((p) => p.id === pingId)
  if (!ping || ping.status !== 'waiting') return { error: 'That ping was already handled.' }
  const blocked = assignBlocker(state, ping)
  if (blocked) return { error: blocked }
  const trike = pickTricycle(state.queue, ping)!
  return {
    state: {
      ...state,
      queue: state.queue.map((e) => (e.id === trike.id ? { ...e, seatsFilled: e.seatsFilled + ping.passengerCount } : e)),
      pings: state.pings.map((p) => (p.id === pingId ? { ...p, status: 'claimed' as const, claimedByBodyNo: trike.bodyNumber } : p)),
    },
  }
}

export interface PingInput {
  purokLandmark: string
  routeId: string
  passengerCount: number
  note?: string
}

export function createPing(state: TodaState, input: PingInput, id: string = uid(), now = Date.now()): ActionResult {
  const purokLandmark = input.purokLandmark.trim().slice(0, 60)
  if (!purokLandmark) return { error: 'Tell the drivers where you are waiting.' }
  if (!Number.isInteger(input.passengerCount) || input.passengerCount < 1 || input.passengerCount > MAX_SEATS)
    return { error: 'Choose 1 to 4 passengers.' }
  if (!state.routes.some((r) => r.id === input.routeId)) return { error: 'Pick a route.' }
  const ping: CommuterPing = {
    id, purokLandmark, routeId: input.routeId, passengerCount: input.passengerCount,
    note: input.note?.trim().slice(0, 60) || undefined, status: 'waiting', createdAt: now,
  }
  return { state: { ...state, pings: [...state.pings, ping] } }
}

/** Dispatcher side: send a claimed pickup back to waiting (unassign) or close it as a no-show. Either way its seats are freed. */
export function releasePing(state: TodaState, pingId: string, to: 'waiting' | 'cancelled'): ActionResult {
  const ping = state.pings.find((p) => p.id === pingId)
  if (!ping || ping.status !== 'claimed') return { error: 'That pickup is no longer assigned.' }
  const queue = state.queue.map((e) =>
    e.bodyNumber === ping.claimedByBodyNo && e.status !== 'dispatched' ? { ...e, seatsFilled: clampSeats(e.seatsFilled - ping.passengerCount, e.maxSeats) } : e,
  )
  const next = to === 'waiting' ? { ...ping, status: 'waiting' as const, claimedByBodyNo: undefined } : { ...ping, status: 'cancelled' as const }
  return { state: { ...state, queue, pings: state.pings.map((p) => (p.id === pingId ? next : p)) } }
}

/** 1-based place of a waiting ping among all waiting pings (oldest first). */
export const pingRank = (state: TodaState, pingId: string) =>
  state.pings.filter((p) => p.status === 'waiting').sort((a, b) => a.createdAt - b.createdAt).findIndex((p) => p.id === pingId) + 1

/** Commuter boarded or cancelled. Cancelling a claimed ping frees the seats it took. */
export function closePing(state: TodaState, pingId: string, status: 'picked_up' | 'cancelled'): ActionResult {
  const ping = state.pings.find((p) => p.id === pingId)
  if (!ping || (ping.status !== 'waiting' && ping.status !== 'claimed')) return { error: 'This request is already closed.' }
  let queue = state.queue
  if (status === 'cancelled' && ping.status === 'claimed') {
    queue = queue.map((e) =>
      e.bodyNumber === ping.claimedByBodyNo && e.status !== 'dispatched'
        ? { ...e, seatsFilled: clampSeats(e.seatsFilled - ping.passengerCount, e.maxSeats) }
        : e,
    )
  }
  return { state: { ...state, queue, pings: state.pings.map((p) => (p.id === pingId ? { ...p, status } : p)) } }
}

export function updateRoute(state: TodaState, route: RouteOption): ActionResult {
  const name = route.name.trim().slice(0, 60)
  if (!name) return { error: 'Route name cannot be empty.' }
  if (!(route.baseFare >= 0 && route.baseFare <= 1000)) return { error: 'Fare must be between ₱0 and ₱1000.' }
  if (!(route.estimatedMinutes >= 1 && route.estimatedMinutes <= 120)) return { error: 'Travel time must be 1–120 minutes.' }
  return { state: { ...state, routes: state.routes.map((r) => (r.id === route.id ? { ...route, name } : r)) } }
}

export const isSameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString()

export function dailySummary(trips: TripLog[], now = Date.now()) {
  const today = trips.filter((t) => isSameDay(t.dispatchedAt, now))
  const perBody = new Map<string, number>()
  for (const t of today) perBody.set(t.bodyNumber, (perBody.get(t.bodyNumber) ?? 0) + 1)
  return {
    today,
    tripCount: today.length,
    passengers: today.reduce((sum, t) => sum + t.passengerCount, 0),
    perBody: [...perBody].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
  }
}

const csvCell = (v: string | number) => {
  const s = String(v)
  // Leading = + - @ would run as a formula in Excel/Sheets.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function tripsToCsv(trips: TripLog[]): string {
  const rows = trips.map((t) => [t.bodyNumber, t.routeName, t.passengerCount, new Date(t.dispatchedAt).toLocaleString('en-PH')])
  return [['Body Number', 'Route', 'Passengers', 'Dispatched At'], ...rows].map((r) => r.map(csvCell).join(',')).join('\n')
}
