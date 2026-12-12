import { describe, expect, it } from 'vitest'
import {
  adoptBacklinks,
  enterLean,
  leaveLean,
  parseLeanMemory,
  storedLeanMemory,
  type LeanLayout,
} from './lean'

const open: LeanLayout = {
  sidebarCollapsed: false,
  backlinksOpen: true,
  maximized: null,
  menuBarShown: true,
  folds: { topics: false },
}
const twoPanes = { focused: 'p2', panes: 2 }
const after = { focused: 'p2', paneIds: ['p1', 'p2'] }

describe('Tela enxuta', () => {
  it('collapses the sidebar, closes the backlinks, maximizes the focused pane, hides the menu bar', () => {
    const memory = enterLean(open, twoPanes)
    expect(memory.before).toEqual(open)
    expect(memory.applied).toEqual({
      sidebarCollapsed: true,
      backlinksOpen: false,
      maximized: 'p2',
      menuBarShown: false,
      folds: { topics: true },
    })
    // One pane is never maximized: left as it was.
    expect(enterLean(open, { focused: 'p1', panes: 1 }).applied.maximized).toBeNull()
  })

  it('puts back exactly what it changed when turned off (T1)', () => {
    const memory = enterLean(open, twoPanes)
    expect(leaveLean(memory, memory.applied, after)).toEqual(open)
  })

  it('keeps a change the person made while it was on', () => {
    const memory = enterLean(open, twoPanes)
    // The sidebar shown again and the maximized pane restored by hand, during the mode.
    const changed = { ...memory.applied, sidebarCollapsed: false, maximized: null }
    expect(leaveLean(memory, changed, after)).toEqual({ ...open, sidebarCollapsed: false })
    // Before the mode the sidebar was collapsed; the person showed it: it stays shown.
    const collapsedBefore = enterLean({ ...open, sidebarCollapsed: true }, twoPanes)
    expect(
      leaveLean(collapsedBefore, { ...collapsedBefore.applied, sidebarCollapsed: false }, after)
        .sidebarCollapsed,
    ).toBe(false)
  })

  it('does not bring back a maximized pane that is gone or no longer focused', () => {
    const memory = enterLean({ ...open, maximized: 'p1' }, { focused: 'p1', panes: 2 })
    expect(memory.applied.maximized).toBe('p1')
    expect(leaveLean(memory, memory.applied, { focused: 'p1', paneIds: ['p1'] }).maximized).toBe(
      'p1',
    )
    expect(leaveLean(memory, memory.applied, { focused: 'p2', paneIds: ['p2'] }).maximized).toBe(
      null,
    )
  })

  it('takes in the backlinks panel when the notes area loads during the mode', () => {
    let memory = enterLean({ ...open, backlinksOpen: null }, twoPanes)
    expect(memory.applied.backlinksOpen).toBeNull()
    memory = adoptBacklinks(memory, true)
    expect(memory.before.backlinksOpen).toBe(true)
    expect(memory.applied.backlinksOpen).toBe(false)
    expect(adoptBacklinks(memory, false)).toBe(memory)
    expect(leaveLean(memory, memory.applied, after).backlinksOpen).toBe(true)
    // Not loaded at the end: nothing to put back there.
    expect(leaveLean(memory, { ...memory.applied, backlinksOpen: null }, after).backlinksOpen).toBe(
      null,
    )
    // Never seen during the mode: left as it is.
    const unseen = enterLean({ ...open, backlinksOpen: null }, twoPanes)
    expect(
      leaveLean(unseen, { ...unseen.applied, backlinksOpen: false }, after).backlinksOpen,
    ).toBe(false)
  })

  it('folds each side list and puts it back, unless the person unfolded it meanwhile', () => {
    const lists: LeanLayout = { ...open, folds: { topics: false, sonda: true, outra: null } }
    const memory = enterLean(lists, twoPanes)
    expect(memory.applied.folds).toEqual({ topics: true, sonda: true, outra: null })
    expect(leaveLean(memory, memory.applied, after).folds).toEqual(lists.folds)
    // Unfolded by hand during the mode: stays unfolded; the others go back.
    expect(
      leaveLean(
        memory,
        { ...memory.applied, folds: { ...memory.applied.folds, topics: false } },
        after,
      ).folds,
    ).toEqual({ topics: false, sonda: true, outra: null })
    expect(
      leaveLean(
        memory,
        { ...memory.applied, folds: { ...memory.applied.folds, sonda: false } },
        after,
      ).folds,
    ).toEqual({ topics: false, sonda: false, outra: null })
    // Not known when the mode began, or come during it: left alone, on and off.
    expect(
      leaveLean(
        memory,
        { ...memory.applied, folds: { ...memory.applied.folds, outra: true, nova: true } },
        after,
      ).folds,
    ).toEqual({ topics: false, sonda: true, outra: true, nova: true })
  })

  it('reads a memory written before the course topics, leaving them alone', () => {
    const older: Record<string, unknown> = { ...open }
    delete older['folds']
    const memory = parseLeanMemory({ before: older, applied: { ...older, sidebarCollapsed: true } })
    expect(memory?.before.folds).toEqual({})
    expect(memory?.applied.folds).toEqual({})
  })

  it('keeps each side list on the device as "<key>Collapsed", as the course topics always were', () => {
    const memory = enterLean({ ...open, folds: { topics: false, sonda: null } }, twoPanes)
    expect(storedLeanMemory(memory)).toEqual({
      before: {
        sidebarCollapsed: false,
        backlinksOpen: true,
        maximized: null,
        menuBarShown: true,
        topicsCollapsed: false,
        sondaCollapsed: null,
      },
      applied: {
        sidebarCollapsed: true,
        backlinksOpen: false,
        maximized: 'p2',
        menuBarShown: false,
        topicsCollapsed: true,
        sondaCollapsed: null,
      },
    })
  })

  it('reads back only a memory it wrote', () => {
    const memory = enterLean({ ...open, folds: { topics: false, sonda: true } }, twoPanes)
    const stored = JSON.parse(JSON.stringify(storedLeanMemory(memory))) as unknown
    expect(parseLeanMemory(stored)).toEqual(memory)
    const flat = storedLeanMemory(enterLean(open, twoPanes)).before
    expect(parseLeanMemory(null)).toBeNull()
    expect(parseLeanMemory({ before: flat })).toBeNull()
    expect(parseLeanMemory({ before: { ...flat, maximized: 3 }, applied: flat })).toBeNull()
    expect(
      parseLeanMemory({ before: { ...flat, topicsCollapsed: 'sim' }, applied: flat }),
    ).toBeNull()
  })
})
