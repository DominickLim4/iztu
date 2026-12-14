import type { ReactNode } from 'react'
import { settingsTabsOf } from '@/app/settings-tabs'
import type { VaultPath } from '@/platform/types'
import type { MenuBarContextItem, MenuBarEntry, MenuBarItem, MenuBarMenu } from '@/ui/MenuBar'
import { heading, quiet, separator } from '@/ui/menu-bar-entries'
import { shownNoteTitle } from '@/vault'
import { getModules, type ModuleMenu } from '@/kernel'
import { routeHref, routeOfPlace, type Route } from '@/app/router'
import {
  areaLabel,
  areaOf,
  areaRoute,
  countedName,
  defaultNavLayout,
  isHideable,
  shownCount,
  type AreaActions,
  type AreaId,
  type NavGroup,
  type NavLayout,
} from '@/app/shell/nav-model'
import { strings } from '@/app/strings'
import type { NavCounts } from '@/app/shell/NavList'
import { menubarStrings } from './strings'
import { MENU_CAP, type MenuData } from './data'

// The menus of the menu bar, from the data read in the background (see data.ts). Every level is a
// place: a top item goes to its area, an item with a submenu to its own page (a folder, a pack's
// category), and each item inside to what it names.

const text = menubarStrings

export interface MenuContext {
  /** The route on screen (the pane in focus). */
  route: Route
  /** Today's date, 'AAAA-MM-DD': a daily note is listed by its day in words. */
  today: string
  counts: NavCounts
  go: (route: Route) => void
  openDaily: () => void
  /** Shows a folder of "Minhas notas": the notes area, with the folder open in the sidebar. */
  revealFolder: (path: VaultPath) => void
  /** The icon of each area shown, and of Configurações. */
  icons: Readonly<Record<AreaId, ReactNode>>
  /** The areas' order, groups and hidden ones; the default when absent. */
  layout?: NavLayout
  /** What a right click on a top item offers; without it, nothing. */
  areaActions?: AreaActions
  /** The menus of the modules whose code has arrived; a module without one has one item. */
  moduleMenus?: ReadonlyMap<string, ModuleMenu<unknown, unknown>>
  /** What each module's menu read last (see module-menus.ts), by module; absent: not read yet. */
  moduleMenuData?: ReadonlyMap<string, unknown>
  /** The groups folded to one item (their ids); none when absent. */
  folded?: ReadonlySet<string>
  /** Folds or unfolds a group; without it, the bar offers neither. */
  fold?: (group: string, folded: boolean) => void
}

type Item = MenuBarItem

function placeItem(context: MenuContext, id: string, label: string, route: Route): Item {
  return {
    kind: 'item',
    id,
    label,
    current: routeHref(route) === routeHref(context.route),
    onActivate: () => {
      context.go(route)
    },
  }
}

/** `items` cut to MENU_CAP, then "Ver todos (N)…" to where they all are. */
function capped(
  context: MenuContext,
  id: string,
  items: readonly MenuBarEntry[],
  all: Route,
): MenuBarEntry[] {
  if (items.length <= MENU_CAP) return [...items]
  return [
    ...items.slice(0, MENU_CAP),
    separator(`${id}-sep-all`),
    placeItem(context, `${id}-all`, text.seeAll(items.length), all),
  ]
}

// ---- Hoje -------------------------------------------------------------------------------------

function homeEntries(context: MenuContext): MenuBarEntry[] {
  // Today's note is a note: it leaves with Notas.
  const notesShown = !(context.layout ?? defaultNavLayout()).hidden.has('notes')
  return [
    placeItem(context, 'home', text.home, { name: 'home' }),
    ...(notesShown
      ? [
          {
            kind: 'item',
            id: 'home-daily',
            label: text.daily,
            onActivate: context.openDaily,
          } as const,
        ]
      : []),
    ...outsideEntryItem(context),
  ]
}

/**
 * A module's way in outside the navigation's groups (Perfil), last in Início's menu: its own item
 * ('home-<module>'), named as the module, to the module's first place.
 */
function outsideEntryItem(context: MenuContext): Item[] {
  const entry = getModules().entry
  if (entry === null) return []
  const { module } = entry
  return [
    placeItem(
      context,
      `home-${module.id}`,
      module.label,
      routeOfPlace({ name: 'module', module: module.id }),
    ),
  ]
}

// ---- Biblioteca -------------------------------------------------------------------------------

function notesEntries(context: MenuContext, data: MenuData): MenuBarEntry[] {
  const notes = data.notes
  if (notes === null) return [quiet('notes-loading', text.loading)]
  const folder = (path: VaultPath, name: string, id: string): Item => ({
    kind: 'item',
    id,
    label: name,
    onActivate: () => {
      context.revealFolder(path)
    },
  })
  const folders: MenuBarEntry[] = notes.folders.map((top) => {
    const item = folder(top.path, top.name, `folder:${top.path}`)
    if (top.children.length === 0) return item
    return {
      ...item,
      children: () =>
        capped(
          context,
          `folder:${top.path}`,
          top.children.map((child) => folder(child.path, child.name, `folder:${child.path}`)),
          { name: 'notes', resume: false },
        ),
    }
  })
  const recent = notes.recent.map((note) =>
    placeItem(context, `note:${note.path}`, shownNoteTitle(note, context.today), {
      name: 'note',
      path: note.path,
    }),
  )
  const entries: MenuBarEntry[] = []
  if (folders.length > 0) {
    entries.push(
      heading('notes-mine', text.myNotes),
      ...capped(context, 'folders', folders, { name: 'notes', resume: false }),
    )
  }
  if (recent.length > 0) {
    if (entries.length > 0) entries.push(separator('notes-sep'))
    entries.push(heading('notes-recent', text.recent), ...recent)
    if (notes.total > recent.length) {
      entries.push(
        separator('notes-sep-all'),
        placeItem(context, 'notes-all', text.allNotes, { name: 'notes', resume: false }),
      )
    }
  }
  return entries.length === 0 ? [quiet('notes-none', text.noNotes)] : entries
}

// ---- Configurações ----------------------------------------------------------------------------

function settingsEntries(context: MenuContext): MenuBarEntry[] {
  return settingsTabsOf().map((tab) =>
    placeItem(context, `settings-${tab.id}`, tab.label, { name: 'settings', section: tab.id }),
  )
}

/** The menu of each area of the app; a module's comes from the module (moduleEntries). */
const ENTRIES: Readonly<Record<AreaId, (context: MenuContext, data: MenuData) => MenuBarEntry[]>> =
  {
    home: homeEntries,
    notes: notesEntries,
    settings: settingsEntries,
  }

/**
 * A module's menu: what it declares, made with its location on screen and items that go to its
 * places. Until its code arrives, or when it cannot, one item to the area (its name).
 */
function moduleEntries(context: MenuContext, name: AreaId, label: string): MenuBarEntry[] {
  const own = context.moduleMenus?.get(name)
  const location = getModules().byId(name)?.route?.location
  if (own === undefined || location === undefined) {
    return [placeItem(context, name, label, areaRoute(name))]
  }
  const route = context.route
  const here =
    route.name === 'module' && route.module === name
      ? location.parse(route.path, route.query)
      : null
  const routeOf = (place: unknown): Route => {
    const { path, query } = location.format(place)
    return routeOfPlace({ name: 'module', module: name, path, query })
  }
  return [
    ...own.entries(
      {
        here,
        item: (id, itemLabel, place) => placeItem(context, id, itemLabel, routeOf(place)),
        capped: (id, items, all) => capped(context, id, items, routeOf(all)),
        count: context.counts[name] ?? null,
      },
      context.moduleMenuData?.get(name) ?? null,
    ),
  ]
}

/**
 * A right click on a top item: hide its area (not Início or Configurações), fold its group into
 * one item, organize them all.
 */
function contextItems(
  context: MenuContext,
  name: AreaId,
  group?: NavGroup,
): MenuBarContextItem[] | undefined {
  const actions = context.areaActions
  const fold = context.fold
  const items: MenuBarContextItem[] = []
  if (actions !== undefined && name !== 'settings' && isHideable(name)) {
    items.push({
      id: 'hide',
      label: strings.nav.hide(areaLabel(name)),
      onSelect: () => {
        actions.hide(name)
      },
    })
  }
  if (fold !== undefined && group !== undefined) {
    items.push({
      id: 'fold',
      label: text.foldGroup(group.label),
      onSelect: () => {
        fold(group.id, true)
      },
    })
  }
  if (actions !== undefined) {
    items.push({ id: 'organize', label: strings.nav.organize, onSelect: actions.organize })
  }
  return items.length === 0 ? undefined : items
}

/** An area's top item: a place, and a menu of what it holds. */
function areaMenu(
  context: MenuContext,
  data: MenuData,
  name: AreaId,
  area: AreaId,
): Omit<MenuBarMenu, 'groupStart'> {
  const label = areaLabel(name)
  const count = shownCount(context.counts[name])
  const spokenName = count === null ? null : countedName(name, count)
  return {
    id: name,
    label,
    icon: context.icons[name],
    current: area === name,
    onActivate: () => {
      context.go(areaRoute(name))
    },
    entries: () =>
      // Own entries only: a module's id may be the name of an object's property ('constructor').
      (Object.hasOwn(ENTRIES, name) ? ENTRIES[name] : undefined)?.(context, data) ??
      moduleEntries(context, name, label),
    ...(count !== null && spokenName !== null
      ? { meta: count.toLocaleString('pt-BR'), name: spokenName }
      : {}),
  }
}

/**
 * A folded group's top item: a menu and no place, named as the group, whose menu lists its areas,
 * each a place with its own menu as a submenu (as "Mais" does), and ends with the way to show them
 * in the bar again. It carries the sum of its areas' counts (said area by area) and is lit, without
 * opening, when the area on screen is among them.
 */
function groupMenu(
  context: MenuContext,
  data: MenuData,
  group: NavGroup,
  area: AreaId,
): Omit<MenuBarMenu, 'groupStart'> {
  const areas = group.items.map((name) => areaMenu(context, data, name, area))
  let sum = 0
  const counted: string[] = []
  for (const name of group.items) {
    const count = shownCount(context.counts[name])
    const spoken = count === null ? null : countedName(name, count)
    if (count === null || spoken === null) continue
    sum += count
    counted.push(spoken)
  }
  const here = areas.find((menu) => menu.current === true)
  const note = strings.nav.folded(counted, here === undefined ? null : here.label)
  const fold = context.fold
  const menu: Omit<MenuBarMenu, 'groupStart'> = {
    id: `group:${group.id}`,
    label: group.label,
    holdsCurrent: here !== undefined,
    entries: () => [
      ...areas.map((item): MenuBarItem => ({
        kind: 'item',
        id: item.id,
        label: item.label,
        icon: item.icon,
        ...(item.meta === undefined ? {} : { meta: item.meta }),
        ...(item.name === undefined ? {} : { name: item.name }),
        ...(item.current === undefined ? {} : { current: item.current }),
        ...(item.onActivate === undefined ? {} : { onActivate: item.onActivate }),
        children: item.entries,
      })),
      ...(fold === undefined
        ? []
        : [
            separator(`group:${group.id}-sep`),
            {
              kind: 'item',
              id: `group:${group.id}-unfold`,
              label: text.unfoldGroup(group.label),
              onActivate: () => {
                fold(group.id, false)
              },
            } as const,
          ]),
    ],
  }
  if (sum > 0) menu.meta = sum.toLocaleString('pt-BR')
  if (note !== '') menu.name = `${group.label}, ${note}`
  const actions = context.areaActions
  const items: MenuBarContextItem[] = []
  if (fold !== undefined) {
    items.push({
      id: 'unfold',
      label: text.unfoldGroup(group.label),
      onSelect: () => {
        fold(group.id, false)
      },
    })
  }
  if (actions !== undefined) {
    items.push({ id: 'organize', label: strings.nav.organize, onSelect: actions.organize })
  }
  if (items.length > 0) menu.context = items
  return menu
}

/** The bar's top items, in the layout's order of groups, Configurações at the end. */
export function buildMenus(data: MenuData, context: MenuContext): MenuBarMenu[] {
  const area = areaOf(context.route)
  const menus: MenuBarMenu[] = []
  for (const group of (context.layout ?? defaultNavLayout()).groups) {
    if (context.folded?.has(group.id) === true) {
      menus.push({ ...groupMenu(context, data, group, area), groupStart: menus.length > 0 })
      continue
    }
    group.items.forEach((name, index) => {
      const menu: MenuBarMenu = {
        ...areaMenu(context, data, name, area),
        groupStart: index === 0 && menus.length > 0,
      }
      const items = contextItems(context, name, group)
      if (items !== undefined) menu.context = items
      menus.push(menu)
    })
  }
  const settings: MenuBarMenu = {
    id: 'settings',
    label: areaLabel('settings'),
    icon: context.icons['settings'],
    current: area === 'settings',
    end: true,
    onActivate: () => {
      context.go(areaRoute('settings'))
    },
    entries: () => settingsEntries(context),
  }
  const items = contextItems(context, 'settings')
  if (items !== undefined) settings.context = items
  menus.push(settings)
  return menus
}
