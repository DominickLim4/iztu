import { describe, expect, it } from 'vitest'
import { shownAfter, tabsToClose } from './tab-close'

// Which tabs each way of closing takes, and which tab a pane shows afterwards: the strip's menu,
// its keys and the palette's commands all close through these two.

const strip = ['a', 'b', 'c', 'd']

describe('the tabs a way of closing takes', () => {
  it('"Fechar" takes the tab it is asked on', () => {
    expect(tabsToClose(strip, 'one', 'b')).toEqual(['b'])
  })

  it('"Fechar as outras" takes every tab but that one, in order', () => {
    expect(tabsToClose(strip, 'others', 'b')).toEqual(['a', 'c', 'd'])
  })

  it('"Fechar as da direita" takes the tabs after it, and none after the last', () => {
    expect(tabsToClose(strip, 'right', 'b')).toEqual(['c', 'd'])
    expect(tabsToClose(strip, 'right', 'd')).toEqual([])
  })

  it('"Fechar todas" takes every tab, whatever it is asked on', () => {
    expect(tabsToClose(strip, 'all', 'c')).toEqual(strip)
    expect(tabsToClose(strip, 'all', null)).toEqual(strip)
  })

  it('takes nothing when asked on a tab that is not in the strip (it closed meanwhile)', () => {
    expect(tabsToClose(strip, 'one', 'x')).toEqual([])
    expect(tabsToClose(strip, 'others', 'x')).toEqual([])
    expect(tabsToClose(strip, 'right', null)).toEqual([])
  })
})

describe('the tab a pane shows after some closed', () => {
  it('stays where it is when the tab it shows did not close', () => {
    expect(shownAfter(strip, ['a', 'c'], 'b')).toBeUndefined()
  })

  it('stays where it is when it shows no tab (another area)', () => {
    expect(shownAfter(strip, ['a', 'b'], null)).toBeUndefined()
  })

  it('goes to the nearest tab left open on the right of the one it showed', () => {
    expect(shownAfter(strip, ['b', 'c'], 'b')).toBe('d')
  })

  it('goes to the nearest one on the left when none is left on the right', () => {
    expect(shownAfter(strip, ['c', 'd'], 'd')).toBe('b')
    expect(shownAfter(strip, ['b', 'c', 'd'], 'c')).toBe('a')
  })

  it('has no tab to show when every tab closed', () => {
    expect(shownAfter(strip, strip, 'a')).toBeNull()
  })
})
