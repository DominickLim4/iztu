import { describe, expect, it } from 'vitest'
import { defineModule } from './module'
import { createModuleRegistry } from './registry'

// The `ext` events a module writes (B2, written since the training for interviews): each module
// declares the names of its own kinds, and the registry gives the log the only kinds it may write,
// '<module>.<name>'. A name out of the rule, or declared twice, is refused when the set installs.

const RESERVED = { slugs: [], areas: [] }

describe('the ext kinds of the modules', () => {
  it('are every module’s own names after its id; none when no module declares any', () => {
    const registry = createModuleRegistry(
      [
        defineModule({ id: 'interview', label: 'Treino', ext: ['session', 'note-2'] }),
        defineModule({ id: 'quiet', label: 'Quieto' }),
        defineModule({ id: 'other', label: 'Outro', ext: ['session'] }),
      ],
      RESERVED,
    )

    expect([...registry.extKinds]).toEqual([
      'interview.session',
      'interview.note-2',
      'other.session',
    ])
    expect(createModuleRegistry([], RESERVED).extKinds.size).toBe(0)
  })

  it('refuses a name out of the rule and a name declared twice', () => {
    for (const name of ['Session', '1x', '', 'a.b', 'x'.repeat(41)]) {
      expect(() =>
        createModuleRegistry([defineModule({ id: 'm', label: 'm', ext: [name] })], RESERVED),
      ).toThrow(`module "m": the ext kind "${name}" must match`)
    }
    expect(() =>
      createModuleRegistry(
        [defineModule({ id: 'm', label: 'm', ext: ['session', 'session'] })],
        RESERVED,
      ),
    ).toThrow('module "m": the ext kind "session" is declared twice')
  })
})
