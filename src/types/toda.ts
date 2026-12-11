export interface RouteOption {
  id: string
  name: string
  baseFare: number
  estimatedMinutes: number
}

export type QueueStatus = 'waiting' | 'boarding' | 'dispatched'

export interface QueueEntry {
  id: string
  bodyNumber: string
  driverName?: string
  routeId: string
  status: QueueStatus
  seatsFilled: number
  maxSeats: number
  /** FIFO order among active (non-dispatched) entries, 1 = next to depart. */
  position: number
  checkedInAt: number
  dispatchedAt?: number
}

export type PingStatus = 'waiting' | 'claimed' | 'picked_up' | 'cancelled'

export interface CommuterPing {
  id: string
  purokLandmark: string
  routeId: string
  passengerCount: number
  note?: string
  status: PingStatus
  claimedByBodyNo?: string
  createdAt: number
}

export interface TripLog {
  id: string
  bodyNumber: string
  routeName: string
  passengerCount: number
  dispatchedAt: number
}

/** The whole terminal, as synced between screens. Timestamps are epoch ms. */
export interface TodaState {
  routes: RouteOption[]
  queue: QueueEntry[]
  pings: CommuterPing[]
  trips: TripLog[]
}

/** An action either yields the next state or a message for the dispatcher. */
export type ActionResult = { state: TodaState; error?: undefined } | { state?: undefined; error: string }
