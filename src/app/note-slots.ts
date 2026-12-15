import type { ComponentType } from 'react'
import {
  fencedBlockSlot,
  leanFoldSlot,
  noteAccessorySlot,
  noteToolSlot,
  paneTabsSlot,
  typedNotesSlot,
  type ModuleRegistry,
  type NoteAccessoryProps,
  type PaneTabs,
  type Slot,
  type TypedNotes,
} from '@/kernel'
import type { FencedBlockRenderers, NoteAccessories, NoteTools } from '@/features/notes'
import { APP_LEAN_FOLD_KEYS } from './lean-folds'
import { combineTypedNotes } from './typed-notes'

// The slots of the notes as the app fills them: what is known of typed notes, a component shown
// with notes of a type, and a component that draws a fenced block. The app's own pieces come from
// its hosts; the keys they take are kept from the modules (see ./modules), which add theirs through
// the registry. The fenced blocks are all the modules' (Cursos' activities among them).

/** The note types whose bar the app shows itself. */
const APP_NOTE_BARS = ['problem'] as const

/**
 * The note types the app's catalog types (see ./typed-notes): those the modules give the kinds they
 * list in the catalog (ModuleDefinition.catalog's `note`; module-catalog.test.ts holds the two
 * equal). The app's catalog answers for them, before any module's typed notes, so no module speaks
 * for them through the slot.
 */
const APP_NOTE_TYPES = ['lesson', 'track', 'course', 'problem'] as const

/** The tabs the app keeps itself in the panes' strips: the open notes. */
const APP_TAB_SOURCES = ['notes'] as const

/**
 * The keys the app keeps itself in each slot of the notes, and in the side lists of Tela enxuta;
 * no module may take them.
 */
export const APP_SLOT_KEYS: Readonly<Record<string, readonly string[]>> = {
  [noteAccessorySlot.id]: APP_NOTE_BARS,
  [noteToolSlot.id]: [],
  [fencedBlockSlot.id]: [],
  [typedNotesSlot.id]: APP_NOTE_TYPES,
  [leanFoldSlot.id]: APP_LEAN_FOLD_KEYS,
  [paneTabsSlot.id]: APP_TAB_SOURCES,
}

export interface NoteSlotMaps {
  accessories: NoteAccessories
  blocks: FencedBlockRenderers
  /** The modules' controls in the header of every note, in the order of the list. */
  tools?: NoteTools
}

/** The app's own pieces: the bar of a problem's statement; no fenced block. */
export function appNoteSlots(parts: { problem: ComponentType<NoteAccessoryProps> }): NoteSlotMaps {
  return { blocks: {}, accessories: { problem: parts.problem } }
}

/** A slot's map: the app's pieces, then what the modules put in it (the registry keeps them apart). */
function filled<T>(app: Readonly<Record<string, T>>, registry: ModuleRegistry, slot: Slot<T>) {
  const entries = registry.slot(slot)
  if (entries.size === 0) return app
  const map: Record<string, T> = { ...app }
  for (const [key, { value }] of entries) map[key] = value
  return map
}

/** The app's maps with the modules' pieces added, as the notes are given them. */
export function withModuleSlots(app: NoteSlotMaps, registry: ModuleRegistry): NoteSlotMaps {
  const tools = [...registry.slot(noteToolSlot)].map(([key, { value }]) => ({ key, Tool: value }))
  return {
    accessories: filled(app.accessories, registry, noteAccessorySlot),
    blocks: filled(app.blocks, registry, fencedBlockSlot),
    ...(tools.length === 0 ? {} : { tools }),
  }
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
