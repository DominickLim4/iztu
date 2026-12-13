import { useCallback, useSyncExternalStore } from 'react'
import { useModuleHost } from '@/kernel'
import { loadedTimer, subscribeTimer } from './timer'

// The focus timer's segment in the top bar: first of the modules' segments (Atenção, the app's, is
// at 20, the player at 30). Drawn at once, empty; the timer fills it when its code arrives.

export function FocusTopBarPiece({ className }: { className?: string }) {
  const host = useModuleHost()
  const timer = useSyncExternalStore(subscribeTimer, loadedTimer)
  const say = useCallback(
    (message: string, tone: 'positive' | 'negative' = 'positive', ending = false) => {
      // A session's ending is a break: news held by the attention mode comes out after it.
      host.announce(message, tone, ending ? { ending: true } : {})
    },
    [host],
  )
  const look = className === undefined ? 'app-module-focus' : `${className} app-module-focus`
  if (timer === null) return <div className={look} />
  const { FocusTimer } = timer.code
  return (
    <div className={look}>
      <FocusTimer
        controller={timer.controller}
        topic={host.subjectHere}
        labelOf={host.subjectLabel}
        announce={say}
      />
    </div>
  )
}
