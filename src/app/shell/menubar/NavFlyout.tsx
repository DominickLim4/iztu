import { Tooltip as RadixTooltip } from 'radix-ui'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { useToday } from '@/session'
import { getModules, useModules } from '@/kernel'
import { FlyoutMenu } from '@/ui/FlyoutMenu'
import type { MenuBarEntry, MenuBarMenu } from '@/ui/MenuBar'
import { useLogVersion } from '@/app/events-host'
import { useFilesHost } from '@/app/files-host'
import { navigate, useRoute } from '@/app/router'
import { useAreaActions, useNavLayout } from '@/app/shell/nav-layout'
import { areaLabel } from '@/app/shell/nav-model'
import type { NavCounts } from '@/app/shell/NavList'
import { NO_MENU_DATA, useMenuData, type MenuData } from './data'
import { iconsOf } from './icons'
import { buildMenus } from './menus'
import { useModuleMenuData, useModuleMenus } from './module-menus'

// The sidebar's areas open their subpages beside them: resting the pointer on an area (or Right on
// it from the keyboard) opens a menu to its right with what the menu bar's menu of that area lists,
// read the same way (menus.ts). With Enxuto the areas show their icons alone: the menu starts with
// the area's name, and an area with nothing more to list, or the keyboard on one, shows its name in
// a tip. Everything is listened for on the sidebar's <nav> (one listener per kind, not one per
// row), so the rows stay plain links, whatever else (dragging to reorder) they do. This file comes
// with the menu bar's code, after the first screen; what the menus read (and the modules' menus'
// code) only from the first time the pointer or the keyboard reaches the sidebar.

/** The menu bar's (src/ui/MenuBar.tsx): resting this long opens; leaving, this long closes. */
const OPEN_DELAY_MS = 150
const CLOSE_DELAY_MS = 300
/** While a menu is open, the pointer passing over another area on its way right waits this long. */
const SWITCH_GRACE_MS = 120
/** A tip for an area without a menu shows after the pointer rests this long (the app's tooltips). */
const TIP_DELAY_MS = 500

const ROW = 'a.app-nav-item'

type OpenedBy = 'pointer' | 'keyboard'

interface Open {
  area: string
  link: HTMLElement
  rect: DOMRect
  by: OpenedBy
}

interface Tip {
  text: string
  rect: DOMRect
}

export interface NavFlyoutProps {
  /** The sidebar's navigation, whose rows it follows. */
  nav: RefObject<HTMLElement | null>
  /** The counts the sidebar shows (none while a module keeps the frame quiet). */
  counts: NavCounts
  /** Makes sure the sidebar is shown (a folder of "Minhas notas" is revealed in it). */
  showSidebar: () => void
  /** Enxuto: the rows show their icons alone. */
  slim: boolean
}

/** The row's area; none for a row that is no area (Perfil's chip). */
function areaOfRow(row: HTMLElement): string | null {
  return row.dataset['area'] ?? null
}

/** Whether a menu lists anything beyond the way to its own area (a module with no menu of its own). */
function listsMore(area: string, entries: readonly MenuBarEntry[]): boolean {
  const own = entries.filter((entry) => !(entry.kind === 'heading' && entry.title === true))
  const [only] = own
  return !(own.length === 1 && only?.kind === 'item' && only.id === area)
}

/** The menu of an area, when it lists anything more than its own place. */
function menuIn(menus: readonly MenuBarMenu[], area: string | null): MenuBarMenu | null {
  if (area === null) return null
  const menu = menus.find((candidate) => candidate.id === area)
  if (menu === undefined) return null
  return listsMore(area, menu.entries()) ? menu : null
}

type ModuleMenus = ReturnType<typeof useModuleMenus>

/** What the menus read: the vault's (data.ts) and the modules' menus with what they read. */
interface MenuRead {
  data: MenuData
  moduleMenus: ModuleMenus
  moduleMenuData: ReadonlyMap<string, unknown>
}

const NOTHING_READ: MenuRead = {
  data: NO_MENU_DATA,
  moduleMenus: new Map(),
  moduleMenuData: new Map(),
}

/** Reads what the menus list, from when it is mounted (the sidebar reached) on. */
function MenuReader({ onRead }: { onRead: (read: MenuRead) => void }) {
  const layout = useNavLayout()
  const logVersion = useLogVersion()
  const data = useMenuData()
  const moduleMenus = useModuleMenus(layout)
  const moduleMenuData = useModuleMenuData(moduleMenus, logVersion)
  useEffect(() => {
    onRead({ data, moduleMenus, moduleMenuData })
  }, [data, moduleMenuData, moduleMenus, onRead])
  return null
}

export function NavFlyout({ nav, counts, showSidebar, slim }: NavFlyoutProps) {
  const route = useRoute()
  const layout = useNavLayout()
  const areaActions = useAreaActions()
  const modules = useModules()
  const today = useToday()
  const { actions } = useFilesHost()
  // Nothing is read until the pointer or the keyboard first reaches the sidebar.
  const [awake, setAwake] = useState(false)
  const [{ data, moduleMenus, moduleMenuData }, setRead] = useState(NOTHING_READ)
  const icons = useMemo(() => iconsOf(layout), [layout])
  const [open, setOpen] = useState<Open | null>(null)
  const [tip, setTip] = useState<Tip | null>(null)

  const revealFolder = useCallback(
    (path: string) => {
      navigate({ name: 'notes', resume: false })
      showSidebar()
      requestAnimationFrame(() => {
        actions.request({ type: 'reveal', path, open: true })
      })
    },
    [actions, showSidebar],
  )

  const menus = useMemo(
    () =>
      buildMenus(data, {
        route,
        today,
        counts,
        icons,
        layout,
        areaActions,
        moduleMenus,
        moduleMenuData,
        titled: slim,
        go: (next) => {
          navigate(next)
        },
        openDaily: () => {
          void actions.openDaily()
        },
        revealFolder,
      }),
    [
      actions,
      areaActions,
      counts,
      data,
      icons,
      layout,
      moduleMenuData,
      moduleMenus,
      revealFolder,
      route,
      slim,
      today,
    ],
  )

  // What the listeners below read: always the latest, without attaching them again; and the menu
  // that was open last, for where the keyboard goes once it has closed.
  const latest = useRef({ menus, slim, open })
  const lastOpen = useRef<Open | null>(null)
  useLayoutEffect(() => {
    latest.current = { menus, slim, open }
    if (open !== null) lastOpen.current = open
  })

  /** The menu of an area, when it lists anything more than its own place. */
  const menuOf = useCallback((area: string | null) => menuIn(latest.current.menus, area), [])
  /** Whether a row opens a menu: one that lists more, or a module's whose code is still to come. */
  const opensMenu = useCallback(
    (area: string | null) =>
      menuOf(area) !== null || (area !== null && modules.byId(area)?.menu !== undefined),
    [menuOf, modules],
  )

  // Timers: opening (and switching), closing, and a tip.
  const timers = useRef<{
    open: ReturnType<typeof setTimeout> | null
    close: ReturnType<typeof setTimeout> | null
    tip: ReturnType<typeof setTimeout> | null
  }>({ open: null, close: null, tip: null })
  const clear = useCallback((which: 'open' | 'close' | 'tip') => {
    const timer = timers.current[which]
    if (timer !== null) clearTimeout(timer)
    timers.current[which] = null
  }, [])
  useEffect(
    () => () => {
      clear('open')
      clear('close')
      clear('tip')
    },
    [clear],
  )

  /** The row under the pointer, and what to do with it again when the menus change. */
  const hovered = useRef<HTMLElement | null>(null)
  const rehover = useRef<((row: HTMLElement) => void) | null>(null)

  /** Where the keyboard was before a menu opened under the pointer: it goes back there if lost. */
  const before = useRef<HTMLElement | null>(null)

  const show = useCallback(
    (link: HTMLElement, area: string, by: OpenedBy) => {
      clear('open')
      clear('close')
      clear('tip')
      setTip(null)
      if (by === 'pointer' && latest.current.open === null) {
        const active = document.activeElement
        before.current = active instanceof HTMLElement && active !== document.body ? active : null
      }
      setOpen({ area, link, rect: link.getBoundingClientRect(), by })
    },
    [clear],
  )

  const close = useCallback(() => {
    clear('open')
    clear('close')
    setOpen(null)
  }, [clear])

  const closeSoon = useCallback(() => {
    clear('close')
    if (latest.current.open?.by !== 'pointer') return
    timers.current.close = setTimeout(() => {
      timers.current.close = null
      if (latest.current.open?.by === 'pointer') setOpen(null)
    }, CLOSE_DELAY_MS)
  }, [clear])

  /** The tip naming a row (with Enxuto only: otherwise its name is on screen). */
  const tipFor = useCallback((row: HTMLElement): Tip | null => {
    if (!latest.current.slim) return null
    const area = areaOfRow(row)
    const text = area === null ? getModules().entry?.module.label : areaLabel(area)
    return text === undefined ? null : { text, rect: row.getBoundingClientRect() }
  }, [])

  useEffect(() => {
    const element = nav.current
    if (element === null) return
    let last = { x: 0, y: 0, dx: 0, dy: 0 }

    const rowOf = (target: EventTarget | null): HTMLElement | null =>
      target instanceof Element ? target.closest<HTMLElement>(ROW) : null

    const hover = (row: HTMLElement) => {
      clear('open')
      clear('close')
      clear('tip')
      setTip(null)
      const area = areaOfRow(row)
      const menu = menuOf(area)
      const current = latest.current.open
      if (current?.link === row) return
      if (menu === null || area === null) {
        // A row with nothing to list beside it: a menu open for another closes, a tip may show.
        if (current !== null) closeSoon()
        const shown = tipFor(row)
        if (shown !== null) {
          timers.current.tip = setTimeout(() => {
            timers.current.tip = null
            setTip(shown)
          }, TIP_DELAY_MS)
        }
        return
      }
      if (current === null) {
        timers.current.open = setTimeout(() => {
          show(row, area, 'pointer')
        }, OPEN_DELAY_MS)
        return
      }
      // Another menu is open: the pointer heading right, toward it, switches only if it stays.
      const towardMenu = last.dx > 0 && last.dx >= Math.abs(last.dy)
      if (towardMenu) {
        timers.current.open = setTimeout(() => {
          show(row, area, 'pointer')
        }, SWITCH_GRACE_MS)
      } else show(row, area, 'pointer')
    }

    const onPointerMove = (event: PointerEvent) => {
      last = {
        x: event.clientX,
        y: event.clientY,
        dx: event.clientX - last.x,
        dy: event.clientY - last.y,
      }
      // Only a mouse at rest over a row; a press held down is a drag, not a visit.
      if (event.pointerType !== 'mouse' || event.buttons !== 0) return
      const row = rowOf(event.target)
      if (row === hovered.current) return
      hovered.current = row
      if (row === null) {
        clear('open')
        clear('tip')
        setTip(null)
        closeSoon()
        return
      }
      hover(row)
    }
    const onPointerLeave = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      hovered.current = null
      clear('open')
      clear('tip')
      setTip(null)
      closeSoon()
    }
    // A press goes to the row (a click, a drag, a right click): nothing stays open over it.
    const onPress = () => {
      hovered.current = null
      clear('tip')
      setTip(null)
      close()
    }
    const onFocusIn = (event: FocusEvent) => {
      const row = rowOf(event.target)
      if (!row?.matches(':focus-visible')) return
      if (latest.current.open?.link === row) return
      setTip(tipFor(row))
    }
    const onFocusOut = () => {
      clear('tip')
      setTip(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      const row = rowOf(event.target)
      if (row === null) return
      if (event.key === 'Escape') {
        setTip(null)
        return
      }
      if (event.key !== 'ArrowRight' || event.altKey || event.ctrlKey || event.metaKey) return
      const area = areaOfRow(row)
      if (area === null || menuOf(area) === null) return
      event.preventDefault()
      show(row, area, 'keyboard')
    }
    // The rows moved under a menu (the list scrolled): it closes rather than float apart.
    const onScroll = () => {
      setTip(null)
      if (latest.current.open !== null) close()
    }

    const wake = () => {
      setAwake(true)
    }
    rehover.current = hover
    // The pointer that woke this host is already over a row: it counts as resting there.
    hovered.current = element.querySelector<HTMLElement>(`${ROW}:hover`)
    if (hovered.current !== null) hover(hovered.current)
    element.addEventListener('pointerover', wake)
    element.addEventListener('focusin', wake)
    if (element.matches(':hover, :focus-within')) wake()
    element.addEventListener('pointermove', onPointerMove)
    element.addEventListener('pointerleave', onPointerLeave)
    element.addEventListener('pointerdown', onPress)
    element.addEventListener('contextmenu', onPress)
    element.addEventListener('focusin', onFocusIn)
    element.addEventListener('focusout', onFocusOut)
    element.addEventListener('keydown', onKeyDown)
    element.addEventListener('scroll', onScroll, true)
    return () => {
      rehover.current = null
      element.removeEventListener('pointerover', wake)
      element.removeEventListener('focusin', wake)
      element.removeEventListener('pointermove', onPointerMove)
      element.removeEventListener('pointerleave', onPointerLeave)
      element.removeEventListener('pointerdown', onPress)
      element.removeEventListener('contextmenu', onPress)
      element.removeEventListener('focusin', onFocusIn)
      element.removeEventListener('focusout', onFocusOut)
      element.removeEventListener('keydown', onKeyDown)
      element.removeEventListener('scroll', onScroll, true)
    }
  }, [clear, close, closeSoon, menuOf, nav, show, tipFor])

  // A menu that arrives (a module's code, what a menu read) while the pointer rests on its row,
  // with nothing open nor on its way: the row is visited again, now with something to list.
  useEffect(() => {
    const row = hovered.current
    if (row === null || latest.current.open !== null || timers.current.open !== null) return
    if (menuIn(menus, areaOfRow(row)) !== null) rehover.current?.(row)
  }, [menus])

  // The rows that open a menu say so, and the open one says it is open. Written on the rows (plain
  // links the sidebar renders), again whenever its rows change.
  useEffect(() => {
    const element = nav.current
    if (element === null) return
    const mark = () => {
      for (const row of element.querySelectorAll<HTMLElement>(`${ROW}[data-area]`)) {
        const area = areaOfRow(row)
        if (!opensMenu(area)) {
          row.removeAttribute('aria-haspopup')
          row.removeAttribute('aria-expanded')
          continue
        }
        row.setAttribute('aria-haspopup', 'menu')
        row.setAttribute('aria-expanded', String(latest.current.open?.link === row))
      }
    }
    mark()
    const changed = new MutationObserver(mark)
    changed.observe(element, { childList: true, subtree: true })
    return () => {
      changed.disconnect()
      for (const row of element.querySelectorAll<HTMLElement>(ROW)) {
        row.removeAttribute('aria-haspopup')
        row.removeAttribute('aria-expanded')
      }
    }
  }, [menus, nav, open, opensMenu])

  // A row gone from the page (the area hidden, the layout changed) takes its menu with it.
  const shown = open?.link.isConnected === true ? open : null
  const menu = shown === null ? null : menuIn(menus, shown.area)

  const onClosed = useCallback((chosen: boolean) => {
    // The place chosen takes the keyboard (its screen's title); another menu open now keeps it.
    if (chosen || latest.current.open !== null) return
    const was = lastOpen.current
    lastOpen.current = null
    if (was?.by === 'keyboard') {
      if (was.link.isConnected) was.link.focus()
      return
    }
    const active = document.activeElement
    const lost =
      active === null ||
      active === document.body ||
      (active instanceof Element && active.closest('.ui-flyout') !== null)
    const back = before.current
    before.current = null
    if (lost && back?.isConnected === true) back.focus({ preventScroll: true })
  }, [])

  return (
    <>
      {awake ? <MenuReader onRead={setRead} /> : null}
      {shown === null || menu === null ? null : (
        <FlyoutMenu
          key={shown.area}
          anchor={shown.rect}
          label={menu.label}
          entries={menu.entries}
          openedBy={shown.by}
          onClose={close}
          onClosed={onClosed}
          onPointerEnter={() => {
            clear('open')
            clear('close')
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === 'mouse') closeSoon()
          }}
        />
      )}
      <RadixTooltip.Root open={tip !== null}>
        <RadixTooltip.Trigger asChild>
          <span
            className="ui-flyout-anchor"
            aria-hidden="true"
            style={
              tip === null
                ? undefined
                : {
                    top: tip.rect.top,
                    left: tip.rect.left,
                    width: tip.rect.width,
                    height: tip.rect.height,
                  }
            }
          />
        </RadixTooltip.Trigger>
        <RadixTooltip.Portal>
          <RadixTooltip.Content className="ui-tooltip" side="right" sideOffset={8}>
            {tip?.text}
          </RadixTooltip.Content>
        </RadixTooltip.Portal>
      </RadixTooltip.Root>
    </>
  )
}
