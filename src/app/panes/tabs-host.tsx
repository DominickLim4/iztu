import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { registerCommands, useModules, type PaneTab, type PaneTabs } from '@/kernel'
import { ConfirmDialog } from '@/ui'
import { useNotesTabs } from '@/app/notes-host'
import { withModuleTabs, type TabSource } from '@/app/note-slots'
import { parseHash, routeOfPlace, type Route } from '@/app/router'
import { strings } from '@/app/strings'
import { focusedPane, paneById, sameRoute } from './layout'
import { usePanes } from './panes-host'
import { shownAfter, tabsToClose, type TabCloseKind } from './tab-close'

// The tabs of the panes, as the shell keeps them: every source's tabs (the slot `paneTabsSlot`) in
// one strip per pane, above whatever the pane shows. Closing goes through here, from the strip, its
// menu, its keys and the palette alike: each source saves what it closes, the pane that showed a
// closed tab shows its neighbour, and tabs whose text could not be saved are asked about before
// anything is dropped. Nothing here names a source.

/** A tab as the strip draws it: with its source and an id unique in the pane. */
export interface ShownTab extends PaneTab {
  id: string
  sourceKey: string
  source: PaneTabs
}

/** The id of a source's tab among all the tabs of a pane. */
export function tabIdOf(sourceKey: string, key: string): string {
  return `${sourceKey}|${key}`
}

interface Asking {
  pane: string
  tabs: readonly ShownTab[]
}

interface TabsHost {
  sources: readonly TabSource[]
  /** The tabs of a pane now, in strip order. */
  tabsOf: (pane: string) => ShownTab[]
  /**
   * Closes tabs of `pane` the way `kind` says, asked on the tab `at` (an id; null for "all"); the
   * pane moves to a neighbour if it showed one that closed. Resolves once they closed (or were
   * kept, the person being asked about them).
   */
  close: (pane: string, kind: TabCloseKind, at: string | null) => Promise<void>
}

const TabsContext = createContext<TabsHost | null>(null)

/** Whether `tab` is what `route` shows. */
export function showsTab(route: Route, tab: PaneTab): boolean {
  return sameRoute(routeOfPlace(tab.place), route)
}

function shownTabs(sources: readonly TabSource[], pane: string): ShownTab[] {
  return sources.flatMap(({ key: sourceKey, source }) =>
    source
      .tabs(pane)
      .map((tab) => ({ ...tab, id: tabIdOf(sourceKey, tab.key), sourceKey, source })),
  )
}

/** The tabs of `ids` grouped by source, in strip order. */
function bySource(tabs: readonly ShownTab[], ids: readonly string[]) {
  const groups = new Map<PaneTabs, ShownTab[]>()
  for (const tab of tabs) {
    if (!ids.includes(tab.id)) continue
    const group = groups.get(tab.source) ?? []
    group.push(tab)
    groups.set(tab.source, group)
  }
  return [...groups]
}

export function PaneTabsProvider({ children }: { children: ReactNode }) {
  const notes = useNotesTabs()
  const modules = useModules()
  const panes = usePanes()
  const sources = useMemo(
    () => withModuleTabs(notes === null ? {} : { notes }, modules),
    [modules, notes],
  )
  const [asking, setAsking] = useState<Asking | null>(null)

  /** Moves the pane off tabs that closed, if it showed one: to the neighbour, or that tab's list. */
  const moveOff = useCallback(
    (pane: string, order: readonly ShownTab[], closed: readonly string[]) => {
      const route = paneById(panes.store.getSnapshot(), pane)?.route ?? null
      if (route === null) return
      const shown = order.find((tab) => showsTab(route, tab)) ?? null
      const next = shownAfter(
        order.map((tab) => tab.id),
        closed,
        shown?.id ?? null,
      )
      if (next === undefined || shown === null) return
      const tab = next === null ? undefined : order.find((each) => each.id === next)
      if (tab !== undefined) panes.navigateIn(pane, routeOfPlace(tab.place))
      else if (shown.source.home !== undefined) {
        panes.navigateIn(pane, parseHash(shown.source.home.href()))
      }
    },
    [panes],
  )

  const host = useMemo<TabsHost>(() => {
    const tabsOf = (pane: string) => shownTabs(sources, pane)
    return {
      sources,
      tabsOf,
      async close(pane, kind, at) {
        const order = tabsOf(pane)
        const closing = tabsToClose(
          order.map((tab) => tab.id),
          kind,
          at,
        )
        if (closing.length === 0) return
        const kept: ShownTab[] = []
        await Promise.all(
          bySource(order, closing).map(async ([source, tabs]) => {
            const left = await source.close(
              pane,
              tabs.map((tab) => tab.key),
            )
            kept.push(...tabs.filter((tab) => left.includes(tab.key)))
          }),
        )
        const keptIds = kept.map((tab) => tab.id)
        moveOff(
          pane,
          order,
          closing.filter((id) => !keptIds.includes(id)),
        )
        if (kept.length > 0) {
          setAsking({ pane, tabs: order.filter((tab) => keptIds.includes(tab.id)) })
        }
      },
    }
  }, [moveOff, sources])

  /** "Fechar e descartar": the tabs asked about close, dropping what they could not save. */
  const discard = async (ask: Asking) => {
    const order = host.tabsOf(ask.pane)
    const ids = ask.tabs.map((tab) => tab.id)
    await Promise.all(
      bySource(order, ids).map(([source, tabs]) =>
        source.discard(
          ask.pane,
          tabs.map((tab) => tab.key),
        ),
      ),
    )
    moveOff(ask.pane, order, ids)
  }

  const count = asking?.tabs.length ?? 1
  return (
    <TabsContext value={host}>
      {children}
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(open) => {
          if (!open) setAsking(null)
        }}
        title={strings.tabs.unsaved.title(count)}
        description={strings.tabs.unsaved.body(count)}
        confirmLabel={strings.tabs.unsaved.confirm}
        cancelLabel={strings.tabs.unsaved.cancel(count)}
        onConfirm={() => {
          const ask = asking
          setAsking(null)
          if (ask !== null) void discard(ask)
        }}
      />
    </TabsContext>
  )
}

export function useTabsHost(): TabsHost {
  const host = useContext(TabsContext)
  if (host === null) throw new Error('useTabsHost needs a PaneTabsProvider above it')
  return host
}

function sameParts(
  a: readonly (readonly PaneTab[])[],
  b: readonly (readonly PaneTab[])[],
): boolean {
  return a.length === b.length && a.every((part, index) => part === b[index])
}

/** The tabs of a pane, drawn again whenever any source's tabs of it change. */
export function usePaneTabs(pane: string): readonly ShownTab[] {
  const { sources } = useTabsHost()
  const cache = useRef<{
    pane: string
    sources: readonly TabSource[]
    parts: readonly (readonly PaneTab[])[]
    shown: readonly ShownTab[]
  } | null>(null)
  const subscribe = useCallback(
    (listener: () => void) => {
      const stops = sources.map(({ source }) => source.subscribe(listener))
      return () => {
        for (const stop of stops) stop()
      }
    },
    [sources],
  )
  const snapshot = useCallback(() => {
    const parts = sources.map(({ source }) => source.tabs(pane))
    const last = cache.current
    if (
      last !== null &&
      last.pane === pane &&
      last.sources === sources &&
      sameParts(last.parts, parts)
    ) {
      return last.shown
    }
    const shown = shownTabs(sources, pane)
    cache.current = { pane, sources, parts, shown }
    return shown
  }, [pane, sources])
  return useSyncExternalStore(subscribe, snapshot)
}

/** The palette's commands for the tabs of the focused pane (the one clicked last). */
export function useTabCommands(): void {
  const host = useTabsHost()
  const { store } = usePanes()

  // A layout effect, like the global shortcut listener: a shortcut (the desktop app's Cmd+W)
  // pressed as soon as the screen appears must find its command already registered.
  useLayoutEffect(() => {
    const titles = strings.commands.tabs
    const group = strings.commands.groups.tabs
    const here = () => {
      const pane = focusedPane(store.getSnapshot())
      const tabs = host.tabsOf(pane.id)
      const at = tabs.findIndex((tab) => showsTab(pane.route, tab))
      return { pane: pane.id, tabs, at, shown: tabs[at]?.id ?? null }
    }
    const run = (kind: TabCloseKind) => async () => {
      const { pane, shown } = here()
      await host.close(pane, kind, shown)
    }
    return registerCommands([
      {
        id: 'tabs.close',
        title: titles.close,
        group,
        keywords: ['fechar', 'aba', 'tab'],
        run: run('one'),
        when: () => here().shown !== null,
      },
      {
        id: 'tabs.close-others',
        title: titles.closeOthers,
        group,
        keywords: ['fechar', 'abas', 'outras', 'tabs'],
        run: run('others'),
        when: () => {
          const { tabs, shown } = here()
          return shown !== null && tabs.length > 1
        },
      },
      {
        id: 'tabs.close-right',
        title: titles.closeRight,
        group,
        keywords: ['fechar', 'abas', 'direita', 'tabs'],
        run: run('right'),
        when: () => {
          const { tabs, at } = here()
          return at !== -1 && at < tabs.length - 1
        },
      },
      {
        id: 'tabs.close-all',
        title: titles.closeAll,
        group,
        keywords: ['fechar', 'abas', 'todas', 'tabs'],
        run: run('all'),
        when: () => here().tabs.length > 0,
      },
    ])
  }, [host, store])
}
