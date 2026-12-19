import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FlaskConical } from 'lucide-react'
import { defineModule } from '@/kernel'
import { STUDY_FIELDS } from '@/vault'
import { APP_MODULES, startModules } from '@/app/modules'
import { navGroups } from '@/app/shell/nav-model'
import { presetHidden } from './presets'

let stop: () => void = () => undefined
beforeEach(() => {
  stop = startModules()
})
afterEach(() => {
  stop()
})

/** The areas of the app as it starts (read after the modules are installed). */
const all = () => navGroups().flatMap((group) => group.items)

describe('the areas each answer leaves on', () => {
  it('follows the table the owner approved', () => {
    const shown = (field: (typeof STUDY_FIELDS)[number]) => {
      const hidden = presetHidden(field, all())
      return all().filter((area) => !hidden.has(area))
    }
    const everywhere = ['review', 'tasks', 'references', 'decks', 'questions', 'readings', 'tracks']
    for (const field of STUDY_FIELDS) {
      for (const area of [...everywhere, 'home', 'notes']) expect(shown(field)).toContain(area)
    }
    expect([...presetHidden('general', all())].sort()).toEqual([
      'blog',
      'graph',
      'interview',
      'problems',
    ])
    expect([...presetHidden('software', all())]).toEqual([])
    expect([...presetHidden('medicine', all())].sort()).toEqual(['blog', 'interview', 'problems'])
  })

  it('leaves on an area it does not know (a module that came later), and never hides Início or Notas', () => {
    for (const field of STUDY_FIELDS) {
      expect(presetHidden(field, ['home', 'notes', 'a-new-module']).size).toBe(0)
    }
  })

  it('answers only for the areas it is given', () => {
    expect([...presetHidden('general', ['blog', 'tasks'])]).toEqual(['blog'])
  })

  it('follows what a module declares, for a module the app did not ship with', () => {
    stop()
    const lab = defineModule({
      id: 'lab',
      label: 'Laboratório',
      nav: { group: 'practice', order: 90, icon: FlaskConical, setup: { offFor: ['software'] } },
    })
    stop = startModules([...APP_MODULES, lab])
    expect(presetHidden('software', all()).has('lab')).toBe(true)
    expect(presetHidden('medicine', all()).has('lab')).toBe(false)
  })
})
