import { ArrowRightToLine, CircleAlert, CircleX, Columns2, ListX, X } from 'lucide-react'
import {
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
  openContextMenuFromKeyboard,
} from '@/ui'
import { routeHref, routeOfPlace, type Route } from '@/app/router'
import { strings } from '@/app/strings'
import { usePaneActions } from './pane-actions'
import { usePanes } from './panes-host'
import { showsTab, usePaneTabs, useTabsHost, type ShownTab } from './tabs-host'
import type { TabCloseKind } from './tab-close'

// A pane's strip of tabs, above whatever the pane shows: every source's tabs, as a browser's. One
// tab stop; arrows move between tabs, Enter or Space shows one, Delete closes one, Alt+Shift+arrows
// move one, Shift+F10 (or the menu key) opens its menu. The pointer closes a tab with its ×, the
// middle button, or the menu (right click); tabs are dragged into another order or another pane.

const text = strings.tabs
const DRAG_TYPE = 'application/x-study-dom-tab'

/** What a dragged tab carries: its source, its key and the pane it comes from. */
interface Dragged {
  source: string
  key: string
  pane: string
}

function readDragged(value: string): Dragged | null {
  try {
    const parsed: unknown = JSON.parse(value)
    if (typeof parsed !== 'object' || parsed === null) return null
    const { source, key, pane } = parsed as Record<string, unknown>
    if (typeof source !== 'string' || typeof key !== 'string' || typeof pane !== 'string') {
      return null
    }
    return { source, key, pane }
  } catch {
    return null
  }
}

/** The id of the element a pane's selected tab controls: the pane's content. */
export function tabPanelId(pane: string): string {
  return `app-tabpanel-${pane}`
}

/** The id of a pane's tab at `index`. */
export function tabElementId(pane: string, index: number): string {
  return `app-tab-${pane}-${String(index)}`
}

function TabMark({ tab }: { tab: ShownTab }) {
  if (tab.state === 'alert') return <CircleAlert className="app-tab-alert" aria-hidden="true" />
  if (tab.state === 'unsaved') return <span className="app-tab-dot" aria-hidden="true" />
  return null
}

export interface TabStripProps {
  pane: string
  /** What the pane shows: the tab that leads there is the selected one. */
  route: Route
  /** The pane's own controls, at the end of the strip. */
  end?: ReactNode
}

export function TabStrip({ pane, route, end }: TabStripProps) {
  const tabs = usePaneTabs(pane)
  const host = useTabsHost()
  const panes = usePanes()
  const actions = usePaneActions()
  const list = useRef<HTMLDivElement>(null)
  const [menuTab, setMenuTab] = useState<string | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const [dropAt, setDropAt] = useState<number | null>(null)
  // The position the indicator shows, kept in step with every dragover: the drop goes there even
  // when the browser delivers it to the tab list rather than to a tab (the gap between tabs, or
  // Firefox targeting the list when the drop follows the first dragover at once).
  const dropIndex = useRef<number | null>(null)
  const showDrop = (index: number | null) => {
    dropIndex.current = index
    setDropAt(index)
  }

  const shownIndex = tabs.findIndex((tab) => showsTab(route, tab))
  const shownHref = routeHref(route)
  // Each source's own list (the recent notes): a link at the start of the strip.
  const homes = host.sources.flatMap(({ source }) =>
    source.home === undefined ? [] : [source.home],
  )

  const focusTab = (index: number) => {
    list.current?.querySelectorAll<HTMLElement>('[role="tab"]')[index]?.focus()
  }

  const close = (kind: TabCloseKind, tab: ShownTab, keepFocus = false) => {
    const at = tabs.indexOf(tab)
    void host.close(pane, kind, tab.id).then(() => {
      if (!keepFocus) return
      // Delete keeps the keyboard in the strip: on the tab now at that place, or the last one.
      requestAnimationFrame(() => {
        const left = list.current?.querySelectorAll<HTMLElement>('[role="tab"]').length ?? 0
        if (left > 0) focusTab(Math.min(at, left - 1))
      })
    })
  }

  const show = (tab: ShownTab) => {
    panes.navigateIn(pane, routeOfPlace(tab.place))
  }

  /** Moves a tab to position `to` of the strip, among its own source's tabs. */
  const moveTo = (tab: ShownTab, to: number) => {
    const own = tabs.filter((other) => other.source === tab.source)
    const before = tabs.slice(0, Math.max(0, to)).filter((other) => other.source === tab.source)
    const from = own.indexOf(tab)
    const at = before.length
    tab.source.move?.(pane, tab.key, from < at ? at - 1 : at)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLAnchorElement>, index: number, tab: ShownTab) => {
    if (openContextMenuFromKeyboard(event)) return
    if (
      event.altKey &&
      event.shiftKey &&
      (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
    ) {
      event.preventDefault()
      const to = index + (event.key === 'ArrowLeft' ? -1 : 1)
      const own = tabs.filter((other) => other.source === tab.source)
      const within = own.indexOf(tab) + (event.key === 'ArrowLeft' ? -1 : 1)
      tab.source.move?.(pane, tab.key, Math.max(0, Math.min(own.length - 1, within)))
      requestAnimationFrame(() => {
        focusTab(Math.max(0, Math.min(tabs.length - 1, to)))
      })
      return
    }
    let next: number | null = null
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length
    else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = tabs.length - 1
    else if (event.key === 'Delete') {
      event.preventDefault()
      close('one', tab, true)
      return
    } else if (event.key === ' ') {
      event.preventDefault()
      event.currentTarget.click()
      return
    }
    if (next === null) return
    event.preventDefault()
    focusTab(next)
  }

  const indexFromEvent = (event: DragEvent<HTMLElement>, index: number) => {
    const box = event.currentTarget.getBoundingClientRect()
    return event.clientX < box.left + box.width / 2 ? index : index + 1
  }

  /** The middle button closes the tab under the pointer and does nothing else (no new browser tab, no paste). */
  const onMiddleDown = (event: MouseEvent) => {
    if (event.button === 1) event.preventDefault()
  }

  const menu = tabs.find((tab) => tab.id === menuTab) ?? null
  const menuIndex = menu === null ? -1 : tabs.indexOf(menu)
  return (
    <div className="app-tabbar">
      {homes.map((home) => {
        const href = home.href()
        return (
          <a
            key={href}
            className="app-tab-home"
            href={href}
            aria-label={home.label}
            title={home.label}
            aria-current={shownHref === href ? 'page' : undefined}
          >
            <home.Icon aria-hidden="true" />
          </a>
        )
      })}
      <ContextMenu
        onOpenChange={(open) => {
          if (!open) setMenuTab(null)
        }}
      >
        <ContextMenuTrigger asChild>
          <div
            ref={list}
            className="app-tabs"
            role="tablist"
            aria-label={text.label}
            onContextMenu={(event) => {
              const element = (event.target as HTMLElement).closest<HTMLElement>('[data-tab]')
              const id = element?.dataset['tab']
              // Only a tab has a menu; the rest of the strip keeps the browser's.
              if (id === undefined) {
                event.preventDefault()
                return
              }
              setMenuTab(id)
            }}
            onDragOver={(event) => {
              if (!event.dataTransfer.types.includes(DRAG_TYPE)) return
              // Over the strip past the last tab (or an empty strip): the drop goes at the end.
              if (dropIndex.current === null) {
                if (event.target !== event.currentTarget) return
                showDrop(tabs.length)
              }
              event.preventDefault()
              event.dataTransfer.dropEffect = 'move'
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) showDrop(null)
            }}
            onDrop={(event) => {
              const dragged = readDragged(event.dataTransfer.getData(DRAG_TYPE))
              const at = dropIndex.current
              setDragging(null)
              showDrop(null)
              if (dragged === null || at === null) return
              event.preventDefault()
              const here = tabs.find(
                (tab) => tab.sourceKey === dragged.source && tab.key === dragged.key,
              )
              if (here !== undefined) {
                moveTo(here, at)
                return
              }
              // A tab of another pane: it comes here, at that place among its source's tabs.
              const source = host.sources.find(({ key }) => key === dragged.source)?.source
              if (source?.adopt === undefined) return
              const before = tabs.slice(0, at).filter((tab) => tab.source === source).length
              void source.adopt(pane, dragged.key, before).then(() => {
                const tab = source.tabs(pane).find((each) => each.key === dragged.key)
                if (tab !== undefined) panes.navigateIn(pane, routeOfPlace(tab.place))
              })
            }}
          >
            {tabs.map((tab, index) => {
              const selected = index === shownIndex
              const focusable = selected || (shownIndex === -1 && index === 0)
              return (
                <div
                  key={tab.id}
                  className="app-tab"
                  data-tab={tab.id}
                  data-selected={selected || undefined}
                  data-dragging={dragging === tab.id || undefined}
                  data-drop={
                    dropAt === index
                      ? 'before'
                      : dropAt === index + 1 && index === tabs.length - 1
                        ? 'after'
                        : undefined
                  }
                  role="presentation"
                  draggable
                  onMouseDown={onMiddleDown}
                  onAuxClick={(event) => {
                    if (event.button !== 1) return
                    event.preventDefault()
                    close('one', tab)
                  }}
                  onDragStart={(event) => {
                    const dragged: Dragged = { source: tab.sourceKey, key: tab.key, pane }
                    event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(dragged))
                    event.dataTransfer.effectAllowed = 'move'
                    setDragging(tab.id)
                  }}
                  onDragEnd={() => {
                    setDragging(null)
                    showDrop(null)
                  }}
                  onDragOver={(event) => {
                    if (!event.dataTransfer.types.includes(DRAG_TYPE)) return
                    event.preventDefault()
                    event.dataTransfer.dropEffect = 'move'
                    showDrop(indexFromEvent(event, index))
                  }}
                >
                  <a
                    role="tab"
                    id={tabElementId(pane, index)}
                    aria-controls={selected ? tabPanelId(pane) : undefined}
                    href={routeHref(routeOfPlace(tab.place))}
                    className="app-tab-link"
                    aria-selected={selected}
                    aria-keyshortcuts="Delete Shift+F10 Alt+Shift+ArrowLeft Alt+Shift+ArrowRight"
                    aria-description={
                      tab.state === 'unsaved'
                        ? `${text.unsavedHint}. ${text.keysHint}`
                        : tab.state === 'alert'
                          ? `${text.alertHint}. ${text.keysHint}`
                          : text.keysHint
                    }
                    tabIndex={focusable ? 0 : -1}
                    title={tab.hint ?? tab.title}
                    draggable={false}
                    onClick={(event) => {
                      // The pane's own navigation: the tab's pane shows it, focused or not.
                      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) {
                        return
                      }
                      event.preventDefault()
                      show(tab)
                    }}
                    onKeyDown={(event) => {
                      onKeyDown(event, index, tab)
                    }}
                  >
                    <span className="app-tab-title">{tab.title}</span>
                    <TabMark tab={tab} />
                  </a>
                  {/* For the pointer only: a tab list holds only tabs, and the keyboard and
                      assistive technology close a tab with Delete (announced on the tab) or its
                      menu. It never takes the focus. */}
                  <button
                    type="button"
                    className="app-tab-close"
                    aria-hidden="true"
                    title={text.close(tab.title)}
                    tabIndex={-1}
                    onMouseDown={(event) => {
                      event.preventDefault()
                    }}
                    onClick={() => {
                      close('one', tab)
                    }}
                  >
                    <X aria-hidden="true" />
                  </button>
                </div>
              )
            })}
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent label={menu?.title ?? ''}>
          <ContextMenuItem
            icon={<Columns2 aria-hidden="true" />}
            onSelect={() => {
              if (menu !== null) void actions.openBeside(routeOfPlace(menu.place))
            }}
          >
            {text.menu.openBeside}
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            icon={<X aria-hidden="true" />}
            shortcut="Delete"
            onSelect={() => {
              if (menu !== null) close('one', menu)
            }}
          >
            {text.menu.close}
          </ContextMenuItem>
          <ContextMenuItem
            icon={<ListX aria-hidden="true" />}
            disabled={tabs.length < 2}
            onSelect={() => {
              if (menu !== null) close('others', menu)
            }}
          >
            {text.menu.closeOthers}
          </ContextMenuItem>
          <ContextMenuItem
            icon={<ArrowRightToLine aria-hidden="true" />}
            disabled={menuIndex === -1 || menuIndex >= tabs.length - 1}
            onSelect={() => {
              if (menu !== null) close('right', menu)
            }}
          >
            {text.menu.closeRight}
          </ContextMenuItem>
          <ContextMenuItem
            icon={<CircleX aria-hidden="true" />}
            onSelect={() => {
              if (menu !== null) close('all', menu)
            }}
          >
            {text.menu.closeAll}
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      {end}
    </div>
  )
}
