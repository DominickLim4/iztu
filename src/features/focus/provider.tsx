import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { getModules, registerModuleCommands, useModuleHost } from '@/kernel'
import { useOpenVault } from '@/session'
import { FOCUS_ID, PALETTE_MINUTES, focusLabels as text } from './labels'
import {
  focusTimer,
  loadedTimer,
  setLoadedTimer,
  subscribeTimer,
  type FocusCode,
  type LoadedTimer,
} from './timer'

// What the focus timer mounts around the shell while a vault is open: the timer itself, made once
// its code arrives right after the first screen (the session model reaches the event schemas, which
// stay out of the first load), and its three commands, offered by the session's state. A session
// started in one tab is seen by the others: each write is announced on a BroadcastChannel and the
// others read the store again.

let codePromise: Promise<FocusCode> | null = null

function loadFocusCode(): Promise<FocusCode> {
  codePromise ??= import('./index').catch((error: unknown) => {
    codePromise = null
    throw error
  })
  return codePromise
}

export function FocusProvider({ children }: { children: ReactNode }) {
  const host = useModuleHost()
  const vaultId = useOpenVault().info.vaultId
  // Read when the timer asks, so a new host never makes a new timer.
  const hostNow = useRef(host)
  useLayoutEffect(() => {
    hostNow.current = host
  })
  const { local } = host

  useEffect(() => {
    let alive = true
    let made: LoadedTimer | null = null
    const channel =
      typeof BroadcastChannel === 'undefined'
        ? null
        : new BroadcastChannel(`study-dom-focus:${vaultId}`)
    loadFocusCode().then(
      (code) => {
        if (!alive) return
        const controller = code.createFocusController({
          local,
          vaultId,
          device: () => hostNow.current.device(),
          record: (event) => hostNow.current.record(() => event),
          broadcast: () => {
            channel?.postMessage('changed')
          },
        })
        if (channel !== null) {
          channel.onmessage = () => {
            void controller.refresh()
          }
        }
        void controller.refresh()
        made = { code, controller }
        setLoadedTimer(made)
      },
      () => undefined,
    )
    return () => {
      alive = false
      channel?.close()
      // Only the timer this provider made: a provider mounted since keeps its own.
      if (made !== null && loadedTimer() === made) setLoadedTimer(null)
    }
  }, [local, vaultId])

  // The palette's commands, once the timer is made, offered according to the session's state.
  const controller = useSyncExternalStore(subscribeTimer, loadedTimer)?.controller ?? null
  const session = useSyncExternalStore(subscribeTimer, () => focusTimer.running())
  const running = session !== null
  const paused = session?.paused === true
  useEffect(() => {
    const definition = getModules().byId(FOCUS_ID)
    if (controller === null || definition === undefined) return
    return registerModuleCommands(definition, [
      {
        id: `${FOCUS_ID}.start`,
        title: text.commands.start.title,
        keywords: [...text.commands.start.keywords],
        run: async () => {
          const found = await hostNow.current.subjectHere().catch(() => null)
          await controller.start(PALETTE_MINUTES * 60_000, found?.subject)
          hostNow.current.announce(text.started(PALETTE_MINUTES), 'positive')
        },
        when: () => !running,
      },
      {
        id: `${FOCUS_ID}.toggle`,
        title: paused ? text.commands.resume : text.commands.pause,
        keywords: [...text.commands.toggleKeywords],
        run: () => (paused ? controller.resume() : controller.pause()),
        when: () => running,
      },
      {
        id: `${FOCUS_ID}.stop`,
        title: text.commands.stop.title,
        keywords: [...text.commands.stop.keywords],
        run: () => controller.stop(),
        when: () => running,
      },
    ])
  }, [controller, paused, running])

  return children
}
