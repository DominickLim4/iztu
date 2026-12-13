import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { getModules, registerModuleCommands, useModuleHost, useModules } from '@/kernel'
import { loadAttentionCode, type AttentionCode } from './code'
import { leanFoldsOf } from './folds'
import { ATTENTION_ID, attentionLabels as text } from './labels'
import { AttentionContext, type AttentionMode } from './mode'
import type { AttentionState } from './state'

// What the attention mode mounts around the shell: its device preferences (read before the first
// render, by its start), its palette commands, and Tela enxuta over the window the shell lends
// (`host.shell`: the sidebar, the panes, the notes' backlinks) and the side lists the modules give
// (`leanFoldSlot`), with the quiet it asks of the frame while on (no numbers, the menu bar's row
// put away, news held until a break). The button and the strip are drawn by the shell (./pieces),
// Configurações › Acessibilidade by its row (./settings-row); they read the mode here. The mode's
// code loads apart from the first page, as soon as the button is shown. Nothing here writes to the
// vault: the strip ticks a task through the module that gives the day's tasks.

/** The mode's code, asked for while `wanted` (the button is shown), then kept. */
export function useAttentionCode(wanted: boolean): AttentionCode | null {
  const [code, setCode] = useState<AttentionCode | null>(null)
  useEffect(() => {
    if (!wanted || code !== null) return
    let alive = true
    loadAttentionCode().then(
      (loaded) => {
        if (alive) setCode(loaded)
      },
      () => undefined,
    )
    return () => {
      alive = false
    }
  }, [code, wanted])
  return code
}

const NO_SUBSCRIPTION = () => () => undefined

export function AttentionProvider({
  children,
  start: state,
}: {
  children: ReactNode
  start: AttentionState
}) {
  const host = useModuleHost()
  const shell = host.shell ?? null
  const { local } = host
  const prefs = useSyncExternalStore(state.subscribe, state.getSnapshot)
  const code = useAttentionCode(prefs.shown)
  // The side lists screens show (a course's topics), as the modules give them.
  const modules = useModules()
  const folds = useMemo(() => leanFoldsOf(modules), [modules])
  const lean = prefs.on && prefs.lean
  const [pickRequest, setPickRequest] = useState(0)
  // The layout before Tela enxuta, read from the device once the mode's code is there.
  const memory = useMemo(
    () => (code === null ? null : code.createLayoutMemory(local)),
    [code, local],
  )
  const stored = useSyncExternalStore(memory?.subscribe ?? NO_SUBSCRIPTION, () =>
    memory?.getSnapshot(),
  )
  const menuBarHidden = stored != null && !stored.menuBarShown
  // The notes' backlinks are known once the notes area is there: they join in then.
  const backlinksKnown = useSyncExternalStore(
    shell?.subscribe ?? NO_SUBSCRIPTION,
    () => shell?.read().backlinksOpen != null,
  )

  // While Tela enxuta is on, the frame keeps quiet: no numbers, the menu bar's row away once the
  // mode put it away, and news other than errors waits for the next break (T2). Taken before the
  // first paint, so the frame never shows its numbers for a moment.
  const hideMenuBar = lean && menuBarHidden
  useLayoutEffect(() => {
    if (!lean || shell === null) return
    return shell.quiet({ counts: true, news: true, menuBar: hideMenuBar })
  }, [hideMenuBar, lean, shell])

  // Tela enxuta follows the preferences (entered once, left once), with the notes' backlinks
  // joining in once the notes area is there.
  const leanShell = useMemo(
    () => (memory === null || shell === null ? null : { shell, folds, memory }),
    [folds, memory, shell],
  )
  useEffect(() => {
    if (code === null || leanShell === null || stored === undefined) return
    code.followLean(leanShell, lean, stored)
  }, [backlinksKnown, code, lean, leanShell, stored])

  useEffect(() => {
    if (!lean || !backlinksKnown || code === null || leanShell === null || stored == null) return
    code.adoptLeanBacklinks(leanShell, stored)
  }, [backlinksKnown, code, lean, leanShell, stored])

  const toggle = useCallback(() => {
    void state.update({ on: !state.getSnapshot().on })
  }, [state])

  const showMenuBar = useCallback(() => {
    if (memory !== null && stored != null) void memory.set({ ...stored, menuBarShown: true })
  }, [memory, stored])

  useEffect(() => {
    const definition = getModules().byId(ATTENTION_ID)
    if (definition === undefined) return
    const words = text.commands
    return registerModuleCommands(definition, [
      {
        id: `${ATTENTION_ID}.toggle`,
        title: prefs.on ? words.turnOff : words.turnOn,
        keywords: [...words.toggleKeywords],
        run: toggle,
        when: () => state.getSnapshot().shown,
      },
      {
        id: `${ATTENTION_ID}.step`,
        title: words.setStep,
        keywords: [...words.stepKeywords],
        run: () => {
          setPickRequest((value) => value + 1)
        },
        when: () => {
          const now = state.getSnapshot()
          return now.on && now.step
        },
      },
      {
        id: `${ATTENTION_ID}.menubar`,
        title: words.showMenuBar,
        keywords: [...words.menuBarKeywords],
        run: showMenuBar,
        when: () => menuBarHidden && shell?.read().navigation === 'menubar',
      },
    ])
  }, [menuBarHidden, prefs.on, shell, showMenuBar, state, toggle])

  const mode = useMemo<AttentionMode>(
    () => ({ prefs, code, lean, update: state.update, toggle, pickRequest, local }),
    [code, lean, local, pickRequest, prefs, state.update, toggle],
  )
  return <AttentionContext value={mode}>{children}</AttentionContext>
}
