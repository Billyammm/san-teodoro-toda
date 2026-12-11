import { useSyncExternalStore } from 'react'

/** Commuter-screen language, remembered per device. Tagalog mode keeps the English hints underneath. */
export type Lang = 'tl' | 'en'
const KEY = 'toda:lang'
const listeners = new Set<() => void>()

const read = (): Lang => {
  try {
    return localStorage.getItem(KEY) === 'en' ? 'en' : 'tl'
  } catch {
    return 'tl'
  }
}
let lang = read()

export function setLang(next: Lang) {
  lang = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    /* private mode: lasts for this page only */
  }
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const useLang = () => useSyncExternalStore(subscribe, () => lang)

/** Pick the string for the current language: t('Tagalog', 'English'). */
export const useT = () => {
  const l = useLang()
  return <T,>(tl: T, en: T) => (l === 'en' ? en : tl)
}
