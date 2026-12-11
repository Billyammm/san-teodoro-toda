import { describe, expect, it } from 'vitest'
import type { ActionResult, TodaState } from '../types/toda'
import {
  activeQueue, adjustSeats, assignPing, checkIn, checkPinAttempt, claimedPingIds, closePing, destinationsFor, pingRank, releasePing, removeFromQueue, routeOrigin, undoDispatch, createPing, dailySummary, DEFAULT_ROUTES, dispatchTrip, isValidPin, LANDMARKS,
  NO_PIN_FAILS, pinTriesLeft, seedState, shortRoute, tripsToCsv,
} from './todaLogic'

const ok = (r: ActionResult): TodaState => {
  if (r.error !== undefined) throw new Error(r.error)
  return r.state
}
const empty = (): TodaState => ({ ...seedState(0), queue: [], pings: [] })
const byBody = (s: TodaState, body: string) => activeQueue(s.queue).find((e) => e.bodyNumber === body)!

describe('FIFO queue promotion', () => {
  it('numbers check-ins in arrival order and marks each route lead as boarding', () => {
    let s = empty()
    s = ok(checkIn(s, 'st-001', 'to-bayan'))
    s = ok(checkIn(s, 'ST-002', 'to-bayan'))
    s = ok(checkIn(s, 'ST-003', 'to-sitio'))
    expect(activeQueue(s.queue).map((e) => [e.bodyNumber, e.position, e.status])).toEqual([
      ['ST-001', 1, 'boarding'],
      ['ST-002', 2, 'waiting'],
      ['ST-003', 3, 'boarding'],
    ])
  })

  it('dispatching #1 logs the trip and promotes #2 to #1', () => {
    let s = empty()
    s = ok(checkIn(s, 'ST-001', 'to-bayan'))
    s = ok(checkIn(s, 'ST-002', 'to-bayan'))
    s = ok(adjustSeats(s, byBody(s, 'ST-001').id, 3))
    s = ok(dispatchTrip(s, byBody(s, 'ST-001').id, 1000))
    const q = activeQueue(s.queue)
    expect(q.map((e) => [e.bodyNumber, e.position, e.status])).toEqual([['ST-002', 1, 'boarding']])
    expect(s.trips).toMatchObject([{ bodyNumber: 'ST-001', passengerCount: 3, dispatchedAt: 1000 }])
    expect(s.queue.find((e) => e.bodyNumber === 'ST-001')?.status).toBe('dispatched')
  })

  it('refuses duplicates and empty dispatches', () => {
    let s = ok(checkIn(empty(), 'ST-001', 'to-bayan'))
    expect(checkIn(s, 'st-001', 'to-sitio').error).toMatch(/already/)
    expect(dispatchTrip(s, byBody(s, 'ST-001').id).error).toMatch(/no passengers/)
    s = ok(adjustSeats(s, byBody(s, 'ST-001').id, 1))
    s = ok(dispatchTrip(s, byBody(s, 'ST-001').id))
    expect(checkIn(s, 'ST-001', 'to-bayan').error).toBeUndefined() // can queue again after a trip
  })
})

describe('seat capacity clamping', () => {
  it('keeps seats within 0..4', () => {
    let s = ok(checkIn(empty(), 'ST-001', 'to-bayan'))
    const id = byBody(s, 'ST-001').id
    s = ok(adjustSeats(s, id, -1))
    expect(byBody(s, 'ST-001').seatsFilled).toBe(0)
    for (let i = 0; i < 6; i++) s = ok(adjustSeats(s, id, 1))
    expect(byBody(s, 'ST-001').seatsFilled).toBe(4)
    s = ok(adjustSeats(s, id, -10))
    expect(byBody(s, 'ST-001').seatsFilled).toBe(0)
  })
})

describe('commuter ping assignment', () => {
  const setup = () => {
    let s = empty()
    s = ok(checkIn(s, 'ST-001', 'to-bayan'))
    s = ok(checkIn(s, 'ST-002', 'to-bayan'))
    s = ok(createPing(s, { purokLandmark: 'Balanoy', routeId: 'to-bayan', passengerCount: 2 }, 'p1'))
    return s
  }

  it('claims for the route lead and adds the group to its seats', () => {
    const s = ok(assignPing(setup(), 'p1'))
    expect(s.pings[0]).toMatchObject({ status: 'claimed', claimedByBodyNo: 'ST-001' })
    expect(byBody(s, 'ST-001').seatsFilled).toBe(2)
    expect(assignPing(s, 'p1').error).toMatch(/already handled/)
  })

  it('skips to the next tricycle on the route when the lead lacks room', () => {
    let s = setup()
    s = ok(adjustSeats(s, byBody(s, 'ST-001').id, 3))
    s = ok(assignPing(s, 'p1'))
    expect(s.pings[0].claimedByBodyNo).toBe('ST-002')
    expect(byBody(s, 'ST-001').seatsFilled).toBe(3)
  })

  it('errors when no tricycle serves the route', () => {
    const s = ok(createPing(setup(), { purokLandmark: 'Bayan ng Mabini (Waiting Area)', routeId: 'to-sitio', passengerCount: 1 }, 'p2'))
    expect(assignPing(s, 'p2').error).toMatch(/No tricycle queued/)
  })

  it('cancelling a claimed ping frees its seats', () => {
    let s = ok(assignPing(setup(), 'p1'))
    s = ok(closePing(s, 'p1', 'cancelled'))
    expect(byBody(s, 'ST-001').seatsFilled).toBe(0)
    expect(closePing(s, 'p1', 'picked_up').error).toMatch(/closed/)
  })

  it('validates commuter input', () => {
    const s = empty()
    expect(createPing(s, { purokLandmark: '  ', routeId: 'to-bayan', passengerCount: 1 }).error).toBeDefined()
    expect(createPing(s, { purokLandmark: 'Guitisan', routeId: 'to-bayan', passengerCount: 5 }).error).toBeDefined()
    expect(createPing(s, { purokLandmark: 'Guitisan', routeId: 'nope', passengerCount: 1 }).error).toBeDefined()
  })
})

describe('daily summary and CSV', () => {
  it('counts only today and neutralises spreadsheet formulas', () => {
    const now = new Date(2026, 11, 11, 15).getTime()
    const trips = [
      { id: '1', bodyNumber: 'ST-001', routeName: 'A, Purok', passengerCount: 3, dispatchedAt: now - 3600_000 },
      { id: '2', bodyNumber: 'ST-001', routeName: '=HYPERLINK()', passengerCount: 2, dispatchedAt: now },
      { id: '3', bodyNumber: 'ST-004', routeName: 'B', passengerCount: 4, dispatchedAt: now - 86_400_000 },
    ]
    const sum = dailySummary(trips, now)
    expect([sum.tripCount, sum.passengers, sum.perBody]).toEqual([2, 5, [['ST-001', 2]]])
    const csv = tripsToCsv(sum.today)
    expect(csv).toContain('"A, Purok"')
    expect(csv).toContain("'=HYPERLINK()")
  })
})

describe('San Teodoro routes, seed data and PIN', () => {
  it('maps every quick-tap pickup point to a real route, in commuter order', () => {
    const ids = new Set(DEFAULT_ROUTES.map((r) => r.id))
    expect(LANDMARKS.map((l) => l.label)).toEqual(['Proper (Terminal)', 'Balanoy', 'Guitisan', 'Aguada', 'Bayan ng Mabini (Waiting Area)'])
    expect(LANDMARKS.every((l) => ids.has(l.routeId))).toBe(true)
  })

  it('seeds 4 tricycles across the Bayan and Sitio routes and 2 waiting pings', () => {
    const s = seedState(0)
    expect(activeQueue(s.queue).map((e) => [e.bodyNumber, e.routeId])).toEqual([
      ['ST-001', 'to-bayan'], ['ST-004', 'to-sitio'], ['ST-009', 'to-bayan'], ['ST-012', 'to-sitio'],
    ])
    expect(s.pings.map((p) => [p.purokLandmark, p.passengerCount, p.routeId])).toEqual([['Balanoy', 2, 'to-bayan'], ['Aguada', 1, 'to-bayan']])
  })

  it('shortens route names for chips', () => {
    expect(DEFAULT_ROUTES.map((r) => shortRoute(r.name))).toEqual(['Bayan ng Mabini (Poblacion)', 'San Teodoro (Sitios)', 'Intra-Barangay', 'Special Trip'])
  })

  it('accepts only 4-digit PINs', () => {
    expect(['1234', '0000'].every(isValidPin)).toBe(true)
    expect(['123', '12345', '12a4', ' 1234', ''].some(isValidPin)).toBe(false)
  })
})

describe('wrong-PIN limit', () => {
  const miss = (g: typeof NO_PIN_FAILS, now: number) => checkPinAttempt(g, false, now).guard

  it('locks for 30 s after 5 wrong tries and ignores even the right PIN meanwhile', () => {
    let g = NO_PIN_FAILS
    for (let i = 0; i < 4; i++) g = miss(g, 0)
    expect([g.lockedUntil, pinTriesLeft(g)]).toEqual([0, 1])
    g = miss(g, 1000)
    expect(g.lockedUntil).toBe(31_000)
    expect(checkPinAttempt(g, true, 30_999).ok).toBe(false)
    expect(checkPinAttempt(g, true, 31_000)).toEqual({ ok: true, guard: NO_PIN_FAILS })
  })

  it('doubles the lockout each round, capped at 15 minutes', () => {
    let g = NO_PIN_FAILS
    let now = 0
    const lockouts: number[] = []
    for (let i = 1; i <= 35; i++) {
      g = miss(g, now)
      if (g.lockedUntil) {
        lockouts.push(g.lockedUntil - now)
        now = g.lockedUntil
      }
    }
    expect(lockouts).toEqual([30_000, 60_000, 120_000, 240_000, 480_000, 900_000, 900_000])
  })
})

describe('pickup lifecycle and dispatch safety', () => {
  const setup = () => {
    let s = empty()
    s = ok(checkIn(s, 'ST-001', 'to-bayan'))
    s = ok(checkIn(s, 'ST-002', 'to-bayan'))
    s = ok(createPing(s, { purokLandmark: 'Aguada', routeId: 'to-bayan', passengerCount: 2 }, 'p1', 10))
    s = ok(createPing(s, { purokLandmark: 'Balanoy', routeId: 'to-bayan', passengerCount: 1 }, 'p2', 20))
    return ok(assignPing(s, 'p1'))
  }

  it('only the route lead can be dispatched', () => {
    let s = setup()
    s = ok(adjustSeats(s, byBody(s, 'ST-002').id, 1))
    expect(dispatchTrip(s, byBody(s, 'ST-002').id).error).toMatch(/not next.*ST-001/)
  })

  it('dispatch closes the pickups that tricycle was fetching, and undo restores everything', () => {
    const before = setup()
    const lead = byBody(before, 'ST-001')
    const closed = claimedPingIds(before, 'ST-001')
    const after = ok(dispatchTrip(before, lead.id, 500))
    expect(after.pings.find((p) => p.id === 'p1')?.status).toBe('picked_up')
    expect(byBody(after, 'ST-002').position).toBe(1)
    const undone = ok(undoDispatch(after, lead.id, after.trips[0].id, closed))
    expect(activeQueue(undone.queue).map((e) => [e.bodyNumber, e.position, e.status, e.seatsFilled])).toEqual([
      ['ST-001', 1, 'boarding', 2], ['ST-002', 2, 'waiting', 0],
    ])
    expect(undone.trips).toEqual([])
    expect(undone.pings.find((p) => p.id === 'p1')?.status).toBe('claimed')
    expect(undoDispatch(undone, lead.id, 'x', closed).error).toBeDefined()
  })

  it('removing a tricycle sends its pickups back to waiting', () => {
    const s = setup()
    const after = ok(removeFromQueue(s, byBody(s, 'ST-001').id))
    expect(after.pings.find((p) => p.id === 'p1')).toMatchObject({ status: 'waiting', claimedByBodyNo: undefined })
  })

  it('dispatcher can unassign or mark a no-show, freeing seats', () => {
    const s = setup()
    const unassigned = ok(releasePing(s, 'p1', 'waiting'))
    expect([unassigned.pings[0].status, byBody(unassigned, 'ST-001').seatsFilled]).toEqual(['waiting', 0])
    const noShow = ok(releasePing(s, 'p1', 'cancelled'))
    expect([noShow.pings[0].status, byBody(noShow, 'ST-001').seatsFilled]).toEqual(['cancelled', 0])
    expect(releasePing(noShow, 'p1', 'waiting').error).toBeDefined()
  })

  it('ranks waiting pings oldest first and knows where each route departs', () => {
    const s = setup()
    expect(pingRank(s, 'p2')).toBe(1) // p1 is claimed, so p2 is first in line
    expect([routeOrigin('to-sitio'), routeOrigin('to-bayan')]).toEqual(['Bayan', 'Proper'])
    expect(destinationsFor('Balanoy')).toEqual(['to-bayan', 'intra', 'special'])
    expect(destinationsFor('Bayan ng Mabini (Waiting Area)')).toEqual(['to-sitio', 'special'])
  })
})
