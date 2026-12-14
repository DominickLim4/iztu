import { describe, expect, it } from 'vitest'
import type { ShellMenuCommand } from '@/platform/types'
import { quitAnswer, runMenuCommand } from './menu'

function bridge(
  keyboard: { id: string; msAgo: number } | null = null,
  available: (id: string) => boolean = () => true,
) {
  const ran: string[] = []
  let checked = 0
  let windowClosed = 0
  const deps = {
    run: (id: string) => {
      if (!available(id)) return false
      ran.push(id)
      return true
    },
    available,
    ranFromKeyboardWithin: (id: string, ms: number) =>
      keyboard !== null && keyboard.id === id && keyboard.msAgo <= ms,
    checkForUpdate: () => {
      checked++
    },
    closeWindow: () => {
      windowClosed++
    },
  }
  return { deps, ran, checked: () => checked, windowClosed: () => windowClosed }
}

describe('the menu bar of the system', () => {
  it.each([
    ['settings', 'nav.settings'],
    ['new-note', 'notes.new'],
    ['palette', 'palette.toggle'],
    ['shortcuts', 'help.shortcuts'],
  ] as [ShellMenuCommand, string][])('runs %s as the command %s', (command, id) => {
    const { deps, ran } = bridge()
    runMenuCommand(command, deps)
    expect(ran).toEqual([id])
  })

  it('looks for an update', () => {
    const { deps, ran, checked } = bridge()
    runMenuCommand('check-update', deps)
    expect(ran).toEqual([])
    expect(checked()).toBe(1)
  })

  it('never runs a command twice for one key press the page already took', () => {
    // ⌘K reached the page's own shortcut and, in the same press, the menu item with ⌘K.
    const same = bridge({ id: 'palette.toggle', msAgo: 40 })
    runMenuCommand('palette', same.deps)
    expect(same.ran).toEqual([])

    // A click on the menu item a while after using the shortcut runs it.
    const later = bridge({ id: 'palette.toggle', msAgo: 2_000 })
    runMenuCommand('palette', later.deps)
    expect(later.ran).toEqual(['palette.toggle'])

    const other = bridge({ id: 'nav.settings', msAgo: 10 })
    runMenuCommand('palette', other.deps)
    expect(other.ran).toEqual(['palette.toggle'])
  })
})

describe('closing a tab from the system (⌘W in the menu bar of a Mac, Ctrl+W on Windows)', () => {
  it('closes the active tab of the focused pane', () => {
    const { deps, ran, windowClosed } = bridge()
    runMenuCommand('close-tab', deps)
    expect(ran).toEqual(['tabs.close'])
    expect(windowClosed()).toBe(0)
  })

  it('closes the window, by the way that saves first, when the focused pane has no tab', () => {
    const { deps, ran, windowClosed } = bridge(null, () => false)
    runMenuCommand('close-tab', deps)
    expect(ran).toEqual([])
    expect(windowClosed()).toBe(1)
  })

  it('does nothing while the focused pane has tabs but shows none of them (another area)', () => {
    const { deps, ran, windowClosed } = bridge(null, (id) => id === 'tabs.close-all')
    runMenuCommand('close-tab', deps)
    expect(ran).toEqual([])
    expect(windowClosed()).toBe(0)
  })

  it('neither closes a second tab nor the window for a press the page already took', () => {
    // The page's own shortcut closed the last tab; the same press then reaches the menu item.
    const same = bridge({ id: 'tabs.close', msAgo: 30 }, () => false)
    runMenuCommand('close-tab', same.deps)
    expect(same.ran).toEqual([])
    expect(same.windowClosed()).toBe(0)
  })
})

describe('answering a request to quit', () => {
  it('quits once everything is saved', async () => {
    const blocked: unknown[] = []
    const answer = quitAnswer({
      flush: () => Promise.resolve(true),
      onBlocked: () => blocked.push(1),
    })
    expect(await answer()).toBe(true)
    expect(blocked).toEqual([])
  })

  it('stays open and says so when something could not be saved', async () => {
    const blocked: unknown[] = []
    const answer = quitAnswer({
      flush: () => Promise.resolve(false),
      onBlocked: () => blocked.push(1),
    })
    expect(await answer()).toBe(false)
    expect(blocked).toHaveLength(1)
  })

  it('stays open when saving fails outright', async () => {
    const blocked: unknown[] = []
    const answer = quitAnswer({
      flush: () => Promise.reject(new Error('disk')),
      onBlocked: () => blocked.push(1),
    })
    expect(await answer()).toBe(false)
    expect(blocked).toHaveLength(1)
  })
})
