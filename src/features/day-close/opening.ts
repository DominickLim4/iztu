import { useSyncExternalStore } from 'react'

// Whether "Fechar o dia" is open: one dialog for the page, so Início's block and the palette open
// the same one. Each opening is counted, with its time, which the day is read for; closing keeps
// the opening, so the dialog still shows that day while it leaves.

export interface DayCloseOpening {
  open: boolean
  opening: number
  at: Date
}

let state: DayCloseOpening = { open: false, opening: 0, at: new Date() }
const listeners = new Set<() => void>()

export function setDayCloseOpen(next: boolean): void {
  if (state.open === next) return
  state = next
    ? { open: true, opening: state.opening + 1, at: new Date() }
    : { ...state, open: false }
  for (const listener of [...listeners]) listener()
}

/** Opens "Fechar o dia" from anywhere (Início's block, the palette). */
export function openDayClose(): void {
  setDayCloseOpen(true)
}

export function useDayCloseOpening(): DayCloseOpening {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    () => state,
  )
}
