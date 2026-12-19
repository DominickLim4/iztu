import { afterEach, describe, expect, it } from 'vitest'
import { contribute, defineModule, getModules, leanFoldSlot, type LeanFold } from '@/kernel'
import { leanFoldsOf } from '@/features/attention/folds'
import { APP_MODULES, startModules } from './modules'
import { probeFold } from './testing/probe-fold'
import { createProbeModule } from './testing/probe-module'

// The side lists Tela enxuta folds: each module's under its key, in the order of the list; the app
// keeps the sidebar's name for itself.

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
  it('are each module’s by its key', () => {
    stop = startModules([...APP_MODULES, createProbeModule({ fold: true })])
    const folds = leanFoldsOf(getModules())
    expect([...folds.keys()]).toEqual(['sonda'])
    expect(folds.get('sonda')).toBe(probeFold)
  })

  it('keep the app’s key from the modules: the sidebar’s name in the memory', () => {
    expect(() => startModules([...APP_MODULES, moduleFolding('sidebar')])).toThrow(
      /is the app’s own/u,
    )
  })
})
