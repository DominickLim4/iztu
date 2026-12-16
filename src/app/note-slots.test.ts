import type { ComponentType } from 'react'
import { describe, expect, it } from 'vitest'
import {
  contribute,
  createModuleRegistry,
  defineModule,
  fencedBlockSlot,
  noteAccessorySlot,
  noteToolSlot,
  paneTabsSlot,
  typedNotesSlot,
  type FencedBlockProps,
  type NoteAccessoryProps,
  type NoteToolProps,
  type PaneTabs,
  type TypedNote,
  type TypedNotes,
} from '@/kernel'
import type { VaultPath } from '@/platform/types'
import { APP_SLOT_KEYS, moduleNoteSlots, withModuleTabs, withModuleTypedNotes } from './note-slots'

// The slots of the notes are the modules' alone; the app keeps only the side lists of Tela enxuta
// and the panes' strip of open notes, which no module may take.

describe('the keys the app keeps itself', () => {
  it('fills no slot of the notes itself (a problem’s bar is Problemas’, the activities Cursos’)', () => {
    expect(APP_SLOT_KEYS).toEqual({
      // The sidebar, whose name Tela enxuta's memory already uses (the course's topics are Cursos').
      'lean-fold': ['sidebar'],
      // The open notes are the panes' tabs the app keeps itself.
      'pane-tabs': ['notes'],
    })
  })
})

/** A source of tabs with none. */
function noTabs(): PaneTabs {
  return {
    tabs: () => [],
    subscribe: () => () => undefined,
    close: () => Promise.resolve([]),
    discard: () => Promise.resolve(),
  }
}

describe('the sources of the panes’ tabs', () => {
  it('lists the app’s sources first, then the modules’ in the order of the list', () => {
    const notes = noTabs()
    const first = noTabs()
    const second = noTabs()
    const registry = createModuleRegistry(
      [
        defineModule({ id: 'um', label: 'Um', slots: [contribute(paneTabsSlot, 'um', first)] }),
        defineModule({
          id: 'dois',
          label: 'Dois',
          slots: [contribute(paneTabsSlot, 'dois', second)],
        }),
      ],
      { slugs: [], areas: [], slotKeys: APP_SLOT_KEYS },
    )

    expect(withModuleTabs({ notes }, registry)).toEqual([
      { key: 'notes', source: notes },
      { key: 'um', source: first },
      { key: 'dois', source: second },
    ])
  })

  it('refuses, at install, a module that takes the open notes’ key', () => {
    expect(() =>
      createModuleRegistry(
        [
          defineModule({
            id: 'sonda',
            label: 'Sonda',
            slots: [contribute(paneTabsSlot, 'notes', noTabs())],
          }),
        ],
        { slugs: [], areas: [], slotKeys: APP_SLOT_KEYS },
      ),
    ).toThrow('module "sonda": the key "notes" of the slot "pane-tabs" is the app’s own')
  })
})

describe('the modules’ pieces in the notes’ slots', () => {
  it('gives what the modules put in each slot, by key', () => {
    const ProbeAccessory: ComponentType<NoteAccessoryProps> = () => null
    const ProbeBlock: ComponentType<FencedBlockProps> = () => null
    const registry = createModuleRegistry(
      [
        defineModule({
          id: 'sonda',
          label: 'Sonda',
          slots: [
            contribute(noteAccessorySlot, 'sonda', ProbeAccessory),
            contribute(noteAccessorySlot, 'problem', ProbeAccessory),
            contribute(fencedBlockSlot, 'sonda', ProbeBlock),
          ],
        }),
      ],
      { slugs: [], areas: [], slotKeys: APP_SLOT_KEYS },
    )

    const maps = moduleNoteSlots(registry)

    expect(maps.accessories).toEqual({ sonda: ProbeAccessory, problem: ProbeAccessory })
    expect(maps.blocks).toEqual({ sonda: ProbeBlock })
  })

  it('puts the modules’ tools in a note’s header in the order of the list, each under its key', () => {
    const First: ComponentType<NoteToolProps> = () => null
    const Second: ComponentType<NoteToolProps> = () => null
    const registry = createModuleRegistry(
      [
        defineModule({ id: 'um', label: 'Um', slots: [contribute(noteToolSlot, 'um', First)] }),
        defineModule({
          id: 'dois',
          label: 'Dois',
          slots: [contribute(noteToolSlot, 'dois', Second)],
        }),
      ],
      { slugs: [], areas: [], slotKeys: APP_SLOT_KEYS },
    )

    expect(moduleNoteSlots(registry).tools).toEqual([
      { key: 'um', Tool: First },
      { key: 'dois', Tool: Second },
    ])
    expect(
      moduleNoteSlots(createModuleRegistry([], { slugs: [], areas: [] })).tools,
    ).toBeUndefined()
  })

  it('gives empty maps when no module fills a slot', () => {
    const maps = moduleNoteSlots(createModuleRegistry([], { slugs: [], areas: [] }))

    expect(maps).toEqual({ accessories: {}, blocks: {} })
  })
})

/** A source of typed notes a test changes by hand; `start` is the version it begins at. */
function source(entries: Readonly<Record<VaultPath, TypedNote>> = {}, start = 0) {
  let notes = entries
  let version = start
  const listeners = new Set<() => void>()
  const typed: TypedNotes & { set(next: Readonly<Record<VaultPath, TypedNote>>): void } = {
    get: (path) => notes[path] ?? null,
    version: () => version,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    set(next) {
      notes = next
      version++
      for (const listener of [...listeners]) listener()
    },
  }
  return Object.assign(typed, { listeners })
}

/** A registry of modules, each filling the typed-notes slot under its own id. */
function registryOf(sources: Readonly<Record<string, TypedNotes>>) {
  return createModuleRegistry(
    Object.entries(sources).map(([id, typed]) =>
      defineModule({ id, label: id, slots: [contribute(typedNotesSlot, id, typed)] }),
    ),
    { slugs: [], areas: [], slotKeys: APP_SLOT_KEYS },
  )
}

const NOTE: VaultPath = 'notas/Sonda.md'

describe('the typed notes the modules know', () => {
  it('drops what a module says of a note in a type other than its own', () => {
    const typed = withModuleTypedNotes(
      [source()],
      registryOf({
        sonda: source({
          [NOTE]: { type: 'lesson', title: 'Uma aula' },
          'notas/Outra.md': { type: 'pinho', title: 'Do pinho' },
          'notas/Minha.md': { type: 'sonda', title: 'Da sonda' },
        }),
        pinho: source(),
      }),
    )

    expect(typed.get(NOTE)).toBeNull()
    expect(typed.get('notas/Outra.md')).toBeNull()
    expect(typed.get('notas/Minha.md')).toEqual({ type: 'sonda', title: 'Da sonda' })
  })

  it('asks the app’s catalogs first, in their order, then the modules in the order of the list', () => {
    const lesson = { type: 'lesson', title: 'Aula' }
    const post = { type: 'post', title: 'Post' }
    const typed = withModuleTypedNotes(
      [source({ [NOTE]: lesson }), source({ [NOTE]: post, 'b.md': post })],
      registryOf({
        sonda: source({
          [NOTE]: { type: 'sonda', title: 'Sonda' },
          'c.md': { type: 'sonda', title: 'C' },
        }),
        pinho: source({
          'b.md': { type: 'pinho', title: 'B' },
          'c.md': { type: 'pinho', title: 'C' },
        }),
      }),
    )

    expect(typed.get(NOTE)).toBe(lesson)
    expect(typed.get('b.md')).toBe(post)
    expect(typed.get('c.md')).toEqual({ type: 'sonda', title: 'C' })
  })

  it('gives a new version whenever any one source changes, and the same one in between', () => {
    // Sources far along: a version folded from all of theirs would run out of digits.
    const app = [source({}, 7_000_000), source({}, 7_000_000)]
    const modules = {
      sonda: source({}, 7_000_000),
      pinho: source({}, 7_000_000),
      cedro: source({}, 7_000_000),
    }
    const typed = withModuleTypedNotes(app, registryOf(modules))
    const all = [...app, ...Object.values(modules)]

    let last = typed.version()
    expect(typed.version()).toBe(last)
    for (const changed of all) {
      changed.set({})
      const now = typed.version()
      expect(now).not.toBe(last)
      expect(typed.version()).toBe(now)
      last = now
    }
  })

  it('reaches every source when subscribed, and lets go of all of them when unsubscribed', () => {
    const app = [source(), source()]
    const modules = { sonda: source(), pinho: source() }
    const all = [...app, ...Object.values(modules)]
    const typed = withModuleTypedNotes(app, registryOf(modules))
    let heard = 0

    const stop = typed.subscribe(() => {
      heard++
    })
    for (const changed of all) changed.set({})

    expect(heard).toBe(all.length)
    stop()
    expect(all.map((each) => each.listeners.size)).toEqual([0, 0, 0, 0])
  })

  it('refuses, at install, a module that speaks for a note type the catalog gives', () => {
    const catalog = (id: string, note: string) =>
      defineModule({
        id,
        label: id,
        catalog: { [id]: { label: id, icon: () => null, note, place: () => ({ name: 'home' }) } },
      })
    const typed = (id: string, key: string) =>
      defineModule({ id, label: id, slots: [contribute(typedNotesSlot, key, source())] })
    const reserved = { slugs: [], areas: [], slotKeys: APP_SLOT_KEYS }

    expect(() =>
      createModuleRegistry([catalog('lista', 'problem'), typed('sonda', 'problem')], reserved),
    ).toThrow('module "sonda": typed notes "problem" are of "lista"')
    // Whatever the order of the list, and the module's own catalog too.
    expect(() =>
      createModuleRegistry([typed('sonda', 'track'), catalog('lista', 'track')], reserved),
    ).toThrow('module "sonda": typed notes "track"')
    // A type no catalog gives is the module's to speak for.
    expect(() =>
      createModuleRegistry([catalog('lista', 'problem'), typed('sonda', 'sonda')], reserved),
    ).not.toThrow()
  })
})
