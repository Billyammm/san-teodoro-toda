import { useEffect, useState, useSyncExternalStore } from 'react'
import type { ActionResult, TodaState } from '../types/toda'
import { getSyncEngine } from '../services/syncEngine'

export function useToda() {
  const engine = getSyncEngine()
  return {
    state: useSyncExternalStore(engine.subscribe, engine.getState),
    status: useSyncExternalStore(engine.subscribe, engine.getStatus),
    mode: engine.mode,
  }
}

/** Re-renders every `ms` so elapsed timers tick. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

export const formatElapsed = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return s < 3600 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

export interface Toast {
  id: number
  message: string
  tone: 'ok' | 'error'
  action?: { label: string; onClick: () => void }
}
let toasts: Toast[] = []
const toastListeners = new Set<() => void>()
const setToasts = (next: Toast[]) => {
  toasts = next
  toastListeners.forEach((l) => l())
}

export const dismissToast = (id: number) => setToasts(toasts.filter((t) => t.id !== id))

/** A toast with an action (e.g. Undo) stays 8 s so there is time to reach it. */
export function showToast(message: string, tone: Toast['tone'] = 'ok', action?: Toast['action']) {
  const id = Date.now() + Math.random()
  setToasts([...toasts.slice(-2), { id, message, tone, action }])
  setTimeout(() => dismissToast(id), action ? 8000 : tone === 'error' ? 5000 : 3500)
}

export const useToasts = () =>
  useSyncExternalStore((l) => (toastListeners.add(l), () => toastListeners.delete(l)), () => toasts)

/**
 * Runs a pure action against the live state and commits it. A rule violation goes to `onFieldError`
 * when the caller can show it next to the field, otherwise to a toast. Save failures always toast.
 */
export function run(action: (s: TodaState) => ActionResult, okMessage?: string, onFieldError?: (message: string) => void): boolean {
  const engine = getSyncEngine()
  const result = action(engine.getState())
  if (result.error !== undefined) {
    if (onFieldError) onFieldError(result.error)
    else showToast(result.error, 'error')
    return false
  }
  engine.commit(result.state).then(
    () => okMessage && showToast(okMessage),
    (err: unknown) => showToast(`Not saved: ${err instanceof Error ? err.message : String(err)}`, 'error'),
  )
  return true
}
