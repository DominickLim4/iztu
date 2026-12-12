import { afterEach, describe, expect, it } from 'vitest'
import { contribute, defineModule, getModules, leanFoldSlot, type LeanFold } from '@/kernel'
import { leanFoldsOf, provideCourseTopics } from './lean-folds'
import { APP_MODULES, startModules } from './modules'
import { probeFold } from './testing/probe-fold'
import { createProbeModule } from './testing/probe-module'

// The side lists Tela enxuta folds: the app's own (the course's topics, until Cursos is a module),
// then each module's under its key; the app's keys are no module's.

let stop: (() => void) | undefined

afterEach(() => {
  stop?.()
  stop = undefined
})

const someFold: LeanFold = { folded: () => null, fold: () => undefined }

function moduleFolding(key: string) {
  return defineModule({
    id: 'dobra',
    label: 'Dobra',
    slots: [contribute(leanFoldSlot, key, someFold)],
  })
}

describe('the side lists Tela enxuta folds', () => {
  it('are the course’s topics, then each module’s by its key', () => {
    stop = startModules([...APP_MODULES, createProbeModule({ fold: true })])
    const folds = leanFoldsOf(getModules())
    expect([...folds.keys()]).toEqual(['topics', 'sonda'])
    expect(folds.get('sonda')).toBe(probeFold)
  })

  it('read the course’s topics from the courses host while it feeds them, and nothing after', async () => {
    stop = startModules(APP_MODULES)
    const topics = leanFoldsOf(getModules()).get('topics')
    expect(topics?.folded()).toBeNull()
    let collapsed = false
    const end = provideCourseTopics({
      getSnapshot: () => ({ collapsed }),
      setCollapsed: (next) => {
        collapsed = next
        return Promise.resolve()
      },
    })
    expect(topics?.folded()).toBe(false)
    topics?.fold(true)
    await Promise.resolve()
    expect(collapsed).toBe(true)
    end()
    expect(topics?.folded()).toBeNull()
  })

  it('keep the app’s keys from the modules: its topics, and the sidebar’s name in the memory', () => {
    for (const key of ['topics', 'sidebar']) {
      expect(() => startModules([...APP_MODULES, moduleFolding(key)]), key).toThrow(
        /is the app’s own/u,
      )
    }
  })
})
