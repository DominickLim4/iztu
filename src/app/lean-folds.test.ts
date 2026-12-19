import { afterEach, describe, expect, it } from 'vitest'
import { contribute, defineModule, getModules, leanFoldSlot, type LeanFold } from '@/kernel'
import { provideTopics, topicsFold } from '@/features/courses/folds'
import { leanFoldsOf } from '@/features/attention/folds'
import { startModules } from './modules'
// The app with Cursos' area as it was (its code stays until it is removed for good).
import { APP_MODULES_WITH_COURSES as APP_MODULES } from '@/app/testing/modules-with-courses'
import { probeFold } from './testing/probe-fold'
import { createProbeModule } from './testing/probe-module'

// The side lists Tela enxuta folds: each module's under its key, in the order of the list (the
// course's topics are Cursos'); the app keeps the sidebar's name for itself.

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
    expect(folds.get('topics')).toBe(topicsFold)
    expect(folds.get('sonda')).toBe(probeFold)
  })

  it('read the course’s topics from Cursos’ provider while it feeds them, and nothing after', async () => {
    stop = startModules(APP_MODULES)
    const topics = leanFoldsOf(getModules()).get('topics')
    expect(topics?.folded()).toBeNull()
    let collapsed = false
    const end = provideTopics({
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

  it('keep the app’s key from the modules: the sidebar’s name in the memory', () => {
    expect(() => startModules([...APP_MODULES, moduleFolding('sidebar')])).toThrow(
      /is the app’s own/u,
    )
  })
})
