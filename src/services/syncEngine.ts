import { createClient } from '@supabase/supabase-js'
import type { TodaState } from '../types/toda'
import { seedState } from '../lib/todaLogic'

export type SyncMode = 'demo' | 'supabase'

/** Whether this screen is receiving updates, and when it last did. Replaced (not mutated) on change. */
export interface SyncStatus {
  online: boolean
  lastSyncAt: number
}

export interface SyncEngine {
  mode: SyncMode
  getState(): TodaState
  getStatus(): SyncStatus
  subscribe(listener: () => void): () => void
  /** Applies the next state locally right away, then persists it. Rejects if the backend refused it. */
  commit(next: TodaState): Promise<void>
  reset(): Promise<void>
}

const STORAGE_KEY = 'toda:state:v2' // v2: San Teodoro sitio routes; v1 tabs reseed
const EMPTY: TodaState = { routes: [], queue: [], pings: [], trips: [] }

const isState = (v: unknown): v is TodaState =>
  !!v && typeof v === 'object' && (['routes', 'queue', 'pings', 'trips'] as const).every((k) => Array.isArray((v as TodaState)[k]))

/** Zero-config mode: localStorage holds the state, BroadcastChannel tells the other tabs. */
function createDemoEngine(): SyncEngine {
  const listeners = new Set<() => void>()
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('toda-sync') : null
  const read = (): TodaState | null => {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
      return isState(parsed) ? parsed : null
    } catch {
      return null
    }
  }
  const write = (s: TodaState) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s))
    } catch (err) {
      console.warn('Could not save demo state (storage full or blocked); it will last for this tab only.', err)
    }
  }
  let state = read() ?? seedState()
  let status: SyncStatus = { online: true, lastSyncAt: Date.now() }
  write(state)
  const apply = (next: TodaState) => {
    state = next
    status = { online: true, lastSyncAt: Date.now() }
    listeners.forEach((l) => l())
  }
  if (channel) channel.onmessage = (e: MessageEvent) => isState(e.data) && apply(e.data)
  else window.addEventListener('storage', (e) => e.key === STORAGE_KEY && apply(read() ?? state))

  const commit = async (next: TodaState) => {
    apply(next)
    write(next)
    channel?.postMessage(next)
  }
  return {
    mode: 'demo',
    getState: () => state,
    getStatus: () => status,
    subscribe: (l) => (listeners.add(l), () => listeners.delete(l)),
    commit,
    reset: () => commit(seedState()),
  }
}

const TABLES = { routes: 'routes', queue: 'queue_entries', pings: 'commuter_pings', trips: 'trip_logs' } as const
type Row = { id: string } & Record<string, unknown>

/** Rows to upsert and ids to delete to turn `prev` into `next`. Missing keys equal undefined/null. */
export function diffRows(prev: Row[], next: Row[]) {
  const before = new Map(prev.map((r) => [r.id, r]))
  const same = (a: Row, b: Row) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => (a[k] ?? null) === (b[k] ?? null))
  const nextIds = new Set(next.map((r) => r.id))
  return {
    upserts: next.filter((r) => !before.has(r.id) || !same(before.get(r.id)!, r)),
    deletes: prev.filter((r) => !nextIds.has(r.id)).map((r) => r.id),
  }
}

const stripNulls = (rows: Row[]) => rows.map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null)) as Row)

/** Production mode: Postgres tables are the source of truth, Realtime tells every screen to refetch. */
function createSupabaseEngine(url: string, key: string): SyncEngine {
  const db = createClient(url, key)
  const listeners = new Set<() => void>()
  let state: TodaState = EMPTY
  let status: SyncStatus = { online: false, lastSyncAt: 0 }
  const emit = () => listeners.forEach((l) => l())
  const apply = (next: TodaState) => {
    state = next
    status = { online: true, lastSyncAt: Date.now() }
    emit()
  }
  const goOffline = () => {
    if (!status.online) return
    status = { ...status, online: false }
    emit()
  }
  const keys = Object.keys(TABLES) as (keyof typeof TABLES)[]

  const fetchAll = async () => {
    const since = Date.now() - 36 * 3600_000 // only what today's screens need
    const [routes, queue, pings, trips] = await Promise.all([
      db.from(TABLES.routes).select('*'),
      db.from(TABLES.queue).select('*').neq('status', 'dispatched'),
      db.from(TABLES.pings).select('*').gte('createdAt', since),
      db.from(TABLES.trips).select('*').gte('dispatchedAt', since),
    ])
    const failed = [routes, queue, pings, trips].find((r) => r.error)
    if (failed?.error) throw failed.error
    return {
      routes: stripNulls(routes.data as Row[]), queue: stripNulls(queue.data as Row[]),
      pings: stripNulls(pings.data as Row[]), trips: stripNulls(trips.data as Row[]),
    } as unknown as TodaState
  }

  const push = async (prev: TodaState, next: TodaState) => {
    for (const k of keys) {
      const { upserts, deletes } = diffRows(prev[k] as unknown as Row[], next[k] as unknown as Row[])
      if (upserts.length) {
        const { error } = await db.from(TABLES[k]).upsert(upserts)
        if (error) throw error
      }
      if (deletes.length) {
        const { error } = await db.from(TABLES[k]).delete().in('id', deletes)
        if (error) throw error
      }
    }
  }

  const refresh = () =>
    fetchAll().then(apply, (err) => {
      console.error('Supabase fetch failed', err)
      goOffline()
    })
  let timer: ReturnType<typeof setTimeout> | undefined
  // shortcut: any change refetches the whole (small, same-day) dataset; switch to per-row patches if terminals get busy.
  const scheduleRefresh = () => {
    clearTimeout(timer)
    timer = setTimeout(refresh, 150)
  }

  const channel = db.channel('toda-terminal')
  for (const k of keys) channel.on('postgres_changes', { event: '*', schema: 'public', table: TABLES[k] }, scheduleRefresh)
  channel.subscribe((s) => {
    if (s === 'SUBSCRIBED') void refresh() // also catches changes missed while disconnected
    else goOffline() // CHANNEL_ERROR, TIMED_OUT, CLOSED
  })
  window.addEventListener('offline', goOffline)
  window.addEventListener('online', () => void refresh())

  fetchAll()
    .then(async (s) => {
      if (s.routes.length === 0) {
        await push(EMPTY, seedState()) // first launch: seed the barangay defaults
        return refresh()
      }
      apply(s)
    })
    .catch((err) => {
      console.error('Supabase init failed', err)
      goOffline()
    })

  return {
    mode: 'supabase',
    getState: () => state,
    getStatus: () => status,
    subscribe: (l) => (listeners.add(l), () => listeners.delete(l)),
    // shortcut: last write wins per row (e.g. two dispatchers tapping +1 Seat at once); move seat changes to an RPC if that happens.
    async commit(next) {
      const prev = state
      apply(next)
      try {
        await push(prev, next)
      } catch (err) {
        await refresh()
        throw err
      }
    },
    async reset() {
      for (const k of keys) {
        const { error } = await db.from(TABLES[k]).delete().neq('id', '')
        if (error) throw error
      }
      await push(EMPTY, seedState())
      await refresh()
    },
  }
}

let engine: SyncEngine | undefined

export function getSyncEngine(): SyncEngine {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  return (engine ??= url && key ? createSupabaseEngine(url, key) : createDemoEngine())
}
