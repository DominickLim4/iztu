import {
  fencedBlockSlot,
  leanFoldSlot,
  liveFencedBlockSlot,
  noteAccessorySlot,
  noteToolSlot,
  paneTabsSlot,
  typedNotesSlot,
  type LiveFencedBlocks,
  type ModuleRegistry,
  type PaneTabs,
  type Slot,
  type TypedNotes,
} from '@/kernel'
import type { FencedBlockRenderers, NoteAccessories, NoteTools } from '@/features/notes'
import { APP_LEAN_FOLD_KEYS } from './lean-folds'
import { combineTypedNotes } from './typed-notes'

// The slots of the notes as the app fills them: what is known of typed notes, a component shown
// with notes of a type, and a component that draws a fenced block. All of them are the modules'
// (a problem's statement bar, Cursos' activities…), added through the registry; the app's catalog
// types the notes the modules list in it (./typed-notes).

/** The tabs the app keeps itself in the panes' strips: the open notes. */
const APP_TAB_SOURCES = ['notes'] as const

/**
 * The keys the app keeps itself in the side lists of Tela enxuta and in the panes' strips; no
 * module may take them. The slots of the notes are the modules' alone (the note types the catalog
 * gives are the catalog's to answer for: the registry keeps them out of the typed notes' slot).
 */
export const APP_SLOT_KEYS: Readonly<Record<string, readonly string[]>> = {
  [leanFoldSlot.id]: APP_LEAN_FOLD_KEYS,
  [paneTabsSlot.id]: APP_TAB_SOURCES,
}

export interface NoteSlotMaps {
  accessories: NoteAccessories
  blocks: FencedBlockRenderers
  /** The modules' controls in the header of every note, in the order of the list. */
  tools?: NoteTools
  /** Blocks drawn by what runs (plugins), the modules' together. */
  liveBlocks?: LiveFencedBlocks
}

/** A slot's map: what the modules put in it, by key. */
function filled<T>(registry: ModuleRegistry, slot: Slot<T>): Record<string, T> {
  const map: Record<string, T> = {}
  for (const [key, { value }] of registry.slot(slot)) map[key] = value
  return map
}

/** The modules' pieces, as the notes are given them. */
export function moduleNoteSlots(registry: ModuleRegistry): NoteSlotMaps {
  const tools = [...registry.slot(noteToolSlot)].map(([key, { value }]) => ({ key, Tool: value }))
  return {
    accessories: filled(registry, noteAccessorySlot),
    blocks: filled(registry, fencedBlockSlot),
    ...(tools.length === 0 ? {} : { tools }),
    ...liveBlocksOf(registry),
  }
}

/**
 * The live blocks a module gives (plugins, the only one today): the first in the order of the list.
 * Built once, with the registry.
 */
function liveBlocksOf(registry: ModuleRegistry): { liveBlocks?: LiveFencedBlocks } {
  const [first] = registry.slot(liveFencedBlockSlot).values()
  return first === undefined ? {} : { liveBlocks: first.value }
}

/** A module's typed notes, answering only for its own type (the slot's key). */
function ownType(type: string, source: TypedNotes): TypedNotes {
  return {
    get(path) {
      const note = source.get(path)
      return note?.type === type ? note : null
    },
    version: () => source.version(),
    subscribe: (listener) => source.subscribe(listener),
  }
}

/** The app's catalogs, in their order, then what each module knows, in the order of the list. */
export function withModuleTypedNotes(
  app: readonly TypedNotes[],
  registry: ModuleRegistry,
): TypedNotes {
  const modules = [...registry.slot(typedNotesSlot)].map(([type, { value }]) =>
    ownType(type, value),
  )
  return combineTypedNotes([...app, ...modules])
}

/** A source of the panes' tabs, by its key in the slot. */
export interface TabSource {
  key: string
  source: PaneTabs
}

/** The app's sources of tabs, in their order, then the modules', in the order of the list. */
export function withModuleTabs(
  app: Readonly<Record<string, PaneTabs>>,
  registry: ModuleRegistry,
): TabSource[] {
  const modules = [...registry.slot(paneTabsSlot)].map(([key, { value }]) => ({
    key,
    source: value,
  }))
  return [...Object.entries(app).map(([key, source]) => ({ key, source })), ...modules]
}
