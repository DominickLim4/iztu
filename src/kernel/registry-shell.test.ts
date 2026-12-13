import type { ComponentType } from 'react'
import { describe, expect, it } from 'vitest'
import { defineModule, type AnyModule, type SettingsRowSpec } from './module'
import { createModuleRegistry } from './registry'
import {
  contribute,
  SHELL_PLACES,
  shellSlot,
  type ShellPiece,
  type SlotContribution,
} from './slots'

// What modules draw in the shell outside their screens (the top bar, the strip over the panes, the
// dock, an overlay), and the sections they add to Configurações, as the registry checks them.

const NONE = { slugs: [], areas: [] }
const Piece: ComponentType<{ className?: string }> = () => null

function piece(place: ShellPiece['place'], order: number): ShellPiece {
  return { place, order, Piece }
}

function drawing(id: string, slots: readonly SlotContribution[]): AnyModule {
  return defineModule({ id, label: id, slots })
}

describe('pieces of the shell in the registry', () => {
  it('names the places of the shell, in the order of the window', () => {
    expect(SHELL_PLACES).toEqual(['topbar', 'strip', 'dock', 'overlay'])
  })

  it('has no pieces in a place nobody draws in', () => {
    const registry = createModuleRegistry([drawing('music', [])], NONE)
    for (const place of SHELL_PLACES) expect(registry.shell(place)).toEqual([])
  })

  it('gives each place its pieces by order, each with its module and key, whatever the list order', () => {
    const music = drawing('music', [
      contribute(shellSlot, 'music', piece('topbar', 30)),
      contribute(shellSlot, 'music-dock', piece('dock', 10)),
    ])
    const focus = drawing('focus', [contribute(shellSlot, 'focus', piece('topbar', 10))])
    const attention = drawing('attention', [
      contribute(shellSlot, 'attention', piece('topbar', 20)),
      contribute(shellSlot, 'attention-strip', piece('strip', 10)),
    ])
    const close = drawing('close', [contribute(shellSlot, 'close', piece('overlay', 10))])

    const registry = createModuleRegistry([music, close, focus, attention], NONE)

    const keys = (place: ShellPiece['place']) =>
      registry.shell(place).map(({ module, key, piece: { order } }) => [module.id, key, order])
    expect(keys('topbar')).toEqual([
      ['focus', 'focus', 10],
      ['attention', 'attention', 20],
      ['music', 'music', 30],
    ])
    expect(keys('strip')).toEqual([['attention', 'attention-strip', 10]])
    expect(keys('dock')).toEqual([['music', 'music-dock', 10]])
    expect(keys('overlay')).toEqual([['close', 'close', 10]])
    // The same list each time it is asked, so the shell's tree stays as it is.
    expect(registry.shell('topbar')).toBe(registry.shell('topbar'))
  })

  it('refuses a place the shell does not have', () => {
    const odd = { place: 'footer', order: 10, Piece } as unknown as ShellPiece
    expect(() =>
      createModuleRegistry([drawing('music', [contribute(shellSlot, 'music', odd)])], NONE),
    ).toThrow(
      'module "music": the piece "music" of the shell is in "footer", which is not a place of the shell',
    )
  })

  it('refuses a key that is not the module’s own', () => {
    for (const key of ['dock', 'musica', 'music-', 'focus-music']) {
      expect(() =>
        createModuleRegistry(
          [drawing('music', [contribute(shellSlot, key, piece('dock', 10))])],
          NONE,
        ),
      ).toThrow(`module "music": the piece "${key}" of the shell must be "music" or "music-<name>"`)
    }
  })

  it('refuses the same key twice', () => {
    expect(() =>
      createModuleRegistry(
        [
          drawing('music', [
            contribute(shellSlot, 'music', piece('topbar', 10)),
            contribute(shellSlot, 'music', piece('dock', 10)),
          ]),
        ],
        NONE,
      ),
    ).toThrow('module "music": the key "music" of the slot "shell" is declared twice')
  })

  it('refuses an order without a number, and one another piece of the place has', () => {
    for (const order of [Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() =>
        createModuleRegistry(
          [drawing('music', [contribute(shellSlot, 'music', piece('topbar', order))])],
          NONE,
        ),
      ).toThrow('module "music": the piece "music" of the shell needs a finite order')
    }
    expect(() =>
      createModuleRegistry(
        [
          drawing('focus', [contribute(shellSlot, 'focus', piece('topbar', 10))]),
          drawing('music', [
            contribute(shellSlot, 'music-dock', piece('dock', 10)),
            contribute(shellSlot, 'music', piece('topbar', 10)),
          ]),
        ],
        NONE,
      ),
    ).toThrow('module "music": the order 10 of the shell’s "topbar" is taken by "focus"')
  })
})

describe('sections of Configurações a module adds', () => {
  const section = { id: 'musica', label: 'Música', lead: 'Um player.', order: 35 }
  const row = (overrides: Partial<SettingsRowSpec> = {}): SettingsRowSpec => ({
    id: 'player',
    section: 'musica',
    order: 10,
    title: 'Player',
    text: 'Ligado ou não.',
    load: () => Promise.resolve({ Row: () => null }),
    ...overrides,
  })

  it('lists them in list order, each with its module, and takes rows in them', () => {
    const music = defineModule({
      id: 'music',
      label: 'Música',
      settingsSections: [section],
      settings: [row()],
    })
    const other = defineModule({
      id: 'other',
      label: 'Outro',
      // A row may go in a section of a module that comes later in the list.
      settings: [row({ id: 'later', section: 'depois' })],
    })
    const later = defineModule({
      id: 'later',
      label: 'Depois',
      settingsSections: [{ id: 'depois', label: 'Depois', lead: 'Mais.', order: 60 }],
    })
    const registry = createModuleRegistry([music, other, later], NONE)
    expect(registry.settingsSections.map((entry) => [entry.module.id, entry.section.id])).toEqual([
      ['music', 'musica'],
      ['later', 'depois'],
    ])
    expect(registry.settings.map((entry) => entry.row.section)).toEqual(['musica', 'depois'])
  })

  it('refuses an id outside the rule, one of the app’s sections, or one taken', () => {
    const with_ = (id: string, sections = [{ ...section }]) =>
      defineModule({ id, label: id, settingsSections: sections })
    expect(() =>
      createModuleRegistry([with_('music', [{ ...section, id: 'Música' }])], NONE),
    ).toThrow(
      'module "music": the section "Música" of the settings must match ^[a-z][a-z0-9-]{0,39}$',
    )
    expect(() =>
      createModuleRegistry([with_('music', [{ ...section, id: 'dados' }])], NONE),
    ).toThrow('module "music": the section "dados" of the settings is one of the app’s')
    expect(() => createModuleRegistry([with_('music'), with_('other')], NONE)).toThrow(
      'module "other": the section "musica" of the settings is taken by "music"',
    )
    expect(() =>
      createModuleRegistry([with_('music', [{ ...section }, { ...section }])], NONE),
    ).toThrow('module "music": the section "musica" of the settings is declared twice')
  })

  it('refuses a section without a label, a lead or a finite order', () => {
    const refused = (overrides: object, rule: string) => {
      expect(() =>
        createModuleRegistry(
          [
            defineModule({
              id: 'music',
              label: 'Música',
              settingsSections: [{ ...section, ...overrides }],
            }),
          ],
          NONE,
        ),
      ).toThrow(`module "music": the section "musica" of the settings ${rule}`)
    }
    refused({ label: ' ' }, 'needs a label and a lead')
    refused({ lead: '' }, 'needs a label and a lead')
    refused({ order: Number.NaN }, 'needs a finite order')
    refused({ tour: { title: 'Música', text: ' ' } }, 'needs a title and a text in its guide step')
  })

  it('refuses a row in a section nobody declares, and one only somewhere unknown', () => {
    expect(() =>
      createModuleRegistry(
        [defineModule({ id: 'music', label: 'Música', settings: [row()] })],
        NONE,
      ),
    ).toThrow(
      'module "music": the settings row "player" is in "musica", which is not a section of the settings',
    )
    const odd = { ...row(), only: 'desktop' } as unknown as SettingsRowSpec
    expect(() =>
      createModuleRegistry(
        [
          defineModule({
            id: 'music',
            label: 'Música',
            settingsSections: [section],
            settings: [odd],
          }),
        ],
        NONE,
      ),
    ).toThrow('module "music": the settings row "player" may only be "browser"-only')
  })
})
