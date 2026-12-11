import { DEFAULT_PIN, isValidPin, NO_PIN_FAILS, type PinGuard } from './todaLogic'

// shortcut: the PIN and lock live in this device's localStorage, so it keeps commuters off the board on a shared phone
// but is not security (clearing site data removes it); move to Supabase Auth if dispatch actions must be protected.
const PIN_KEY = 'toda:dispatcherPin'
const LOCK_KEY = 'toda:locked'
const GUARD_KEY = 'toda:pinGuard'

const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* private mode: lasts for this page only */
  }
}

export const getPin = () => {
  const pin = read(PIN_KEY)
  return pin && isValidPin(pin) ? pin : DEFAULT_PIN
}
export const savePin = (pin: string) => write(PIN_KEY, pin)
export const isLocked = () => read(LOCK_KEY) === '1'
export const setLocked = (locked: boolean) => write(LOCK_KEY, locked ? '1' : '0')

/** Wrong-PIN count and lockout end, kept across reloads so refreshing doesn't reset the limit. */
export const getPinGuard = (): PinGuard => {
  try {
    const g = JSON.parse(read(GUARD_KEY) ?? 'null') as PinGuard | null
    return g && Number.isFinite(g.fails) && Number.isFinite(g.lockedUntil) ? g : NO_PIN_FAILS
  } catch {
    return NO_PIN_FAILS
  }
}
export const savePinGuard = (g: PinGuard) => write(GUARD_KEY, JSON.stringify(g))
