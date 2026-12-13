import { useEffect, useState } from 'react'
import { isVaultFsError, type VaultFS } from '@/platform/types'
import { useOpenVault } from '@/session'
import { countDayClosings, dailyNotePath, pathKey, readNote } from '@/vault'

// Was today closed already? Read from today's daily note, which holds the closings.

/** How many closings today's daily note holds (0 when it does not exist). */
export async function closingsToday(fs: VaultFS, now: Date): Promise<number> {
  try {
    return countDayClosings((await readNote(fs, dailyNotePath(now))).body)
  } catch (error) {
    if (isVaultFsError(error, 'not-found')) return 0
    throw error
  }
}

/**
 * Whether today's daily note has a closing; null while it is read or when it cannot be. Read again
 * when the daily note changes (this tab closing the day, another tab, a sync) and at midnight.
 */
export function useDayClosed(today: string): boolean | null {
  const { fs } = useOpenVault()
  const [closed, setClosed] = useState<{ day: string; closed: boolean } | null>(null)
  useEffect(() => {
    let alive = true
    const read = () => {
      closingsToday(fs, new Date()).then(
        (count) => {
          if (alive) setClosed({ day: today, closed: count > 0 })
        },
        () => {
          if (alive) setClosed(null)
        },
      )
    }
    read()
    const daily = pathKey(dailyNotePath(new Date()))
    const stop = fs.watch((paths) => {
      if (paths.some((path) => path === '' || pathKey(path) === daily)) read()
    })
    return () => {
      alive = false
      stop()
    }
  }, [fs, today])
  return closed?.day === today ? closed.closed : null
}
