import { useEffect, useState } from 'react'

// The time now, read again while `running` (each quarter of a second, so that the clock's
// seconds turn on time); still while paused. A training's clock does not count paused time, so a
// value a little old while paused changes nothing on screen.

const TICK_MS = 250

export function useNow(running: boolean, now: () => number): number {
  const [time, setTime] = useState(now)
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => {
      setTime(now())
    }, TICK_MS)
    return () => {
      clearInterval(timer)
    }
  }, [now, running])
  return time
}
