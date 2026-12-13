import { useSyncExternalStore } from 'react'
import { focusTimerSlot, useModules, type FocusTimer, type RunningFocus } from '@/kernel'

// The focus timer a module gives (`focusTimerSlot`), for the app's parts that start, end or show a
// session without knowing the module: Estudar agora and the strip of the Atenção mode.

/** The key of the timer in its slot. */
const KEY = 'timer'

const NOTHING = () => undefined

/** The focus timer a module gives; null without one. */
export function useFocusTimer(): FocusTimer | null {
  return useModules().slot(focusTimerSlot).get(KEY)?.value ?? null
}

/** The session running now, followed as it changes; null when none runs or there is no timer. */
export function useRunningFocus(): RunningFocus | null {
  const timer = useFocusTimer()
  return useSyncExternalStore(
    (listener) => timer?.subscribe(listener) ?? NOTHING,
    () => timer?.running() ?? null,
  )
}
