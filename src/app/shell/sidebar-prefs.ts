import type { LocalStore } from '@/platform/types'

// What the sidebar keeps on this device, read before the first render and saved before it is
// shown (what the screen shows is what a reload brings back): its width, chosen by dragging its
// edge in the sidebar mode, and the groups of the navigation folded to their titles (Hoje,
// Biblioteca…, and "Minhas notas" as 'files'), in both modes. Also Enxuto, the navigation by its
// icons alone (in both modes), which shows at once and then saves.

// ---- width -------------------------------------------------------------------------------------

/** The width chosen, in CSS pixels; absent: the app's default (224px, wider with larger text). */
export const SIDEBAR_WIDTH_KEY = 'sidebar-width'
/** Narrower, "Configurações" and a count no longer fit beside their icons. */
export const SIDEBAR_WIDTH_MIN = 180
export const SIDEBAR_WIDTH_MAX = 400
/** The sheet keeps at least this much of the window: the sidebar never squeezes the work. */
export const SHEET_MIN_WIDTH = 560
/** Arrow keys on the edge move it this much; with Shift, SIDEBAR_WIDTH_STEP_LARGE. */
export const SIDEBAR_WIDTH_STEP = 8
export const SIDEBAR_WIDTH_STEP_LARGE = 32

function clamp(width: number, max = SIDEBAR_WIDTH_MAX): number {
  return Math.min(Math.max(Math.round(width), SIDEBAR_WIDTH_MIN), max)
}

/** A stored width, kept within the limits; anything that is not a finite number is the default. */
export function sidebarWidthOf(stored: unknown): number | null {
  return typeof stored === 'number' && Number.isFinite(stored) ? clamp(stored) : null
}

/** The widest the sidebar may be in a window this wide (the same rule as in shell.css). */
export function sidebarWidthMax(windowWidth: number): number {
  return Math.max(SIDEBAR_WIDTH_MIN, Math.min(SIDEBAR_WIDTH_MAX, windowWidth - SHEET_MIN_WIDTH))
}

/** `width` within the limits, in a window this wide. */
export function clampSidebarWidth(width: number, windowWidth: number): number {
  return clamp(width, sidebarWidthMax(windowWidth))
}

/**
 * The limits the sidebar's edge works with, handed to it by the shell: the edge loads apart from
 * the first screen, and importing them itself would split this file out of the first load.
 */
export const SIDEBAR_WIDTH_LIMITS = {
  min: SIDEBAR_WIDTH_MIN,
  step: SIDEBAR_WIDTH_STEP,
  stepLarge: SIDEBAR_WIDTH_STEP_LARGE,
  max: sidebarWidthMax,
  clamp: clampSidebarWidth,
} as const

export type SidebarWidthLimits = typeof SIDEBAR_WIDTH_LIMITS

export async function loadSidebarWidth(local: LocalStore): Promise<number | null> {
  try {
    return sidebarWidthOf(await local.get<unknown>(SIDEBAR_WIDTH_KEY))
  } catch {
    return null
  }
}

export interface SidebarWidthState {
  /** The width shown; null: the default. */
  getSnapshot: () => number | null
  /** The width asked for last: the one shown, or the one whose save is in flight. */
  wanted: () => number | null
  subscribe: (listener: () => void) => () => void
  /**
   * Saves on the device (null deletes it: the default), then shows. A failed save still shows, for
   * this session. Overlapping calls end at the last one. Never rejects.
   */
  setWidth: (width: number | null) => Promise<void>
}

export function createSidebarWidthState(
  local: LocalStore,
  initial: number | null,
): SidebarWidthState {
  let width = initial
  let wanted = initial
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => width,
    wanted: () => wanted,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    async setWidth(asked) {
      const next = asked === null ? null : clamp(asked)
      wanted = next
      await (
        next === null ? local.delete(SIDEBAR_WIDTH_KEY) : local.set(SIDEBAR_WIDTH_KEY, next)
      ).catch(() => undefined)
      if (wanted !== next || width === next) return
      width = next
      for (const listener of [...listeners]) listener()
    },
  }
}

// ---- folded groups -----------------------------------------------------------------------------

/** `{ v: 1, collapsed: [group ids] }`: the groups shown by their title alone. */
export const NAV_GROUPS_KEY = 'nav-groups'
/** The id of "Minhas notas" (the notes' tree) among the groups. */
export const FILES_GROUP = 'files'

const NONE: ReadonlySet<string> = new Set()

/** The folded groups stored; anything but the shape above (another version, damage): none. */
export function collapsedGroupsOf(stored: unknown): ReadonlySet<string> {
  if (typeof stored !== 'object' || stored === null) return NONE
  const record = stored as { v?: unknown; collapsed?: unknown }
  if (record.v !== 1 || !Array.isArray(record.collapsed)) return NONE
  const ids = (record.collapsed as unknown[]).filter(
    (id): id is string => typeof id === 'string' && id !== '',
  )
  return ids.length === 0 ? NONE : new Set(ids)
}

export async function loadCollapsedGroups(local: LocalStore): Promise<ReadonlySet<string>> {
  try {
    return collapsedGroupsOf(await local.get<unknown>(NAV_GROUPS_KEY))
  } catch {
    return NONE
  }
}

export interface NavGroupsState {
  /** The ids of the folded groups; a new set after every change. */
  getSnapshot: () => ReadonlySet<string>
  subscribe: (listener: () => void) => () => void
  /**
   * Folds or unfolds one group: saves on the device, then shows. Changes asked for while a save
   * is in flight add up (the last save holds them all). A failed save still shows, for this
   * session. Never rejects.
   */
  setCollapsed: (id: string, collapsed: boolean) => Promise<void>
}

export function createNavGroupsState(
  local: LocalStore,
  initial: ReadonlySet<string>,
): NavGroupsState {
  let shown = initial
  let wanted = initial
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => shown,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    async setCollapsed(id, collapsed) {
      if (wanted.has(id) === collapsed) return
      const next = new Set(wanted)
      if (collapsed) next.add(id)
      else next.delete(id)
      wanted = next
      await local.set(NAV_GROUPS_KEY, { v: 1, collapsed: [...next] }).catch(() => undefined)
      if (wanted !== next) return
      shown = next
      for (const listener of [...listeners]) listener()
    },
  }
}

// ---- Enxuto ------------------------------------------------------------------------------------

/** `true`: the navigation shows each area by its icon alone, without names, titles or rules. */
export const NAV_SLIM_KEY = 'nav-slim'

export async function loadNavSlim(local: LocalStore): Promise<boolean> {
  try {
    return (await local.get<unknown>(NAV_SLIM_KEY)) === true
  } catch {
    return false
  }
}

export interface NavSlimState {
  getSnapshot: () => boolean
  subscribe: (listener: () => void) => () => void
  /**
   * Shows at once, then saves: the device notes the change ahead (src/platform/opfs/write-ahead.ts),
   * so a reload right after still brings it back. A failed save still shows, for this session.
   * Never rejects.
   */
  setSlim: (slim: boolean) => Promise<void>
}

export function createNavSlimState(local: LocalStore, initial: boolean): NavSlimState {
  let slim = initial
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => slim,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    async setSlim(next) {
      if (next === slim) return
      slim = next
      for (const listener of [...listeners]) listener()
      await local.set(NAV_SLIM_KEY, next).catch(() => undefined)
    },
  }
}

// ---- all of it, for the shell ------------------------------------------------------------------

export interface SidebarPrefs {
  width: SidebarWidthState
  groups: NavGroupsState
  slim: NavSlimState
}

export interface SidebarPrefsValues {
  width: number | null
  collapsedGroups: ReadonlySet<string>
  slim?: boolean
}

export const DEFAULT_SIDEBAR_PREFS: SidebarPrefsValues = {
  width: null,
  collapsedGroups: NONE,
}

export function createSidebarPrefs(
  local: LocalStore,
  initial: SidebarPrefsValues = DEFAULT_SIDEBAR_PREFS,
): SidebarPrefs {
  return {
    width: createSidebarWidthState(local, initial.width),
    groups: createNavGroupsState(local, initial.collapsedGroups),
    slim: createNavSlimState(local, initial.slim === true),
  }
}
