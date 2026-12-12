// Tela enxuta as plain data. Turning it on remembers the parts of the layout it changes and what it
// set them to; turning it off puts back each part the person left as the mode set it, and keeps
// each part they changed themselves while it was on (T1).

export interface LeanLayout {
  sidebarCollapsed: boolean
  /** Null while the notes area has not loaded: its panel is left alone until it does. */
  backlinksOpen: boolean | null
  /** The maximized pane's id, or null. */
  maximized: string | null
  /** The menu bar row (only in the menu bar navigation; always true otherwise). */
  menuBarShown: boolean
  /**
   * The side lists screens show beside their content (a course's topics), by the key their module
   * gave: folded away or not; null while the device has not said, and absent when unknown (in a
   * memory written before the list existed): left alone then.
   */
  folds: Readonly<Record<string, boolean | null>>
}

export interface LeanMemory {
  /** As it was before the mode changed it. */
  before: LeanLayout
  /** As the mode set it. */
  applied: LeanLayout
}

export interface LeanContext {
  /** The focused pane's id. */
  focused: string
  /** How many panes are open; one pane is never maximized. */
  panes: number
}

/** What the mode turns the layout into. */
export function leanTarget(current: LeanLayout, context: LeanContext): LeanLayout {
  return {
    sidebarCollapsed: true,
    backlinksOpen: current.backlinksOpen === null ? null : false,
    maximized: context.panes > 1 ? context.focused : current.maximized,
    menuBarShown: false,
    folds: Object.fromEntries(
      Object.entries(current.folds).map(([key, folded]) => [key, folded === null ? null : true]),
    ),
  }
}

/** Turning the mode on: what to apply, and what to remember for turning it off. */
export function enterLean(current: LeanLayout, context: LeanContext): LeanMemory {
  return { before: current, applied: leanTarget(current, context) }
}

/**
 * A part that loaded while the mode was on (the notes area's backlinks): remembered as it was
 * and set as the mode wants it. Parts known already are left as they are.
 */
export function adoptBacklinks(memory: LeanMemory, open: boolean): LeanMemory {
  if (memory.before.backlinksOpen !== null) return memory
  return {
    before: { ...memory.before, backlinksOpen: open },
    applied: { ...memory.applied, backlinksOpen: false },
  }
}

function restored<T>(before: T, applied: T, current: T): T {
  // Still as the mode set it: the person did not change it, so it goes back.
  return Object.is(current, applied) ? before : current
}

/**
 * Turning the mode off: each part back as it was, unless the person changed that part while the
 * mode was on. A maximized pane that no longer exists, or is no longer the focused one, is not
 * brought back.
 */
export function leaveLean(
  memory: LeanMemory,
  current: LeanLayout,
  context: { focused: string; paneIds: readonly string[] },
): LeanLayout {
  const { before, applied } = memory
  let maximized = restored(before.maximized, applied.maximized, current.maximized)
  if (
    maximized !== null &&
    (!context.paneIds.includes(maximized) || maximized !== context.focused)
  ) {
    maximized = null
  }
  return {
    sidebarCollapsed: restored(
      before.sidebarCollapsed,
      applied.sidebarCollapsed,
      current.sidebarCollapsed,
    ),
    // Not loaded now, or never seen while the mode was on: left as it is.
    backlinksOpen:
      current.backlinksOpen === null || before.backlinksOpen === null
        ? current.backlinksOpen
        : restored(before.backlinksOpen, applied.backlinksOpen, current.backlinksOpen),
    maximized,
    menuBarShown: restored(before.menuBarShown, applied.menuBarShown, current.menuBarShown),
    folds: Object.fromEntries(
      Object.entries(current.folds).map(([key, now]) => {
        const was = before.folds[key]
        const set = applied.folds[key]
        // Not known now, when the mode began or as it set it: left as it is.
        if (now === null || was == null || set == null) return [key, now]
        return [key, restored(was, set, now)]
      }),
    ),
  }
}

// On the device each side list is kept as '<key>Collapsed' beside the other parts, as the course
// topics were before any module had a list ('topicsCollapsed'); the sidebar keeps its own name
// (no module's list is called 'sidebar').
const FOLD_SUFFIX = 'Collapsed'
const SIDEBAR = 'sidebarCollapsed'

type StoredLayout = Omit<LeanLayout, 'folds'> & Record<string, unknown>

function storedLayout(layout: LeanLayout): StoredLayout {
  const { folds, ...parts } = layout
  const stored: StoredLayout = { ...parts }
  for (const [key, folded] of Object.entries(folds)) stored[`${key}${FOLD_SUFFIX}`] = folded
  return stored
}

/** The memory as the device keeps it. */
export function storedLeanMemory(memory: LeanMemory): { before: object; applied: object } {
  return { before: storedLayout(memory.before), applied: storedLayout(memory.applied) }
}

function readLayout(value: unknown): LeanLayout | null {
  if (typeof value !== 'object' || value === null) return null
  const layout = value as Record<string, unknown>
  const { sidebarCollapsed, backlinksOpen, maximized, menuBarShown } = layout
  if (
    typeof sidebarCollapsed !== 'boolean' ||
    (backlinksOpen !== null && typeof backlinksOpen !== 'boolean') ||
    (maximized !== null && typeof maximized !== 'string') ||
    typeof menuBarShown !== 'boolean'
  ) {
    return null
  }
  const folds: Record<string, boolean | null> = {}
  for (const [name, folded] of Object.entries(layout)) {
    if (name === SIDEBAR || !name.endsWith(FOLD_SUFFIX) || name === FOLD_SUFFIX) continue
    if (folded !== null && typeof folded !== 'boolean') return null
    folds[name.slice(0, -FOLD_SUFFIX.length)] = folded
  }
  return { sidebarCollapsed, backlinksOpen, maximized, menuBarShown, folds }
}

/** A memory read back from the device, or null when it is not one. */
export function parseLeanMemory(value: unknown): LeanMemory | null {
  if (typeof value !== 'object' || value === null) return null
  const memory = value as Record<string, unknown>
  const before = readLayout(memory['before'])
  const applied = readLayout(memory['applied'])
  if (before === null || applied === null) return null
  return { before, applied }
}
