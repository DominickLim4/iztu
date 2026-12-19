import { describe, expect, it } from 'vitest'
import { boardKeyAction, keyLabel, type KeyPress } from './keys'

// The board's keys: one letter picks a tool or makes an object, the usual chords undo, copy and
// arrange, arrows move what is selected. With the other system's modifier, or Alt, a key is not
// the board's: it may be the app's or the browser's.

function press(key: string, extra: Partial<KeyPress> = {}): KeyPress {
  const code = /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key
  return { key, code, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...extra }
}

describe('the keys of a board', () => {
  it('picks tools and makes objects with one letter', () => {
    expect(boardKeyAction(press('v'), false)).toEqual({ kind: 'tool', tool: 'select' })
    expect(boardKeyAction(press('h'), false)).toEqual({ kind: 'tool', tool: 'hand' })
    expect(boardKeyAction(press('l'), false)).toEqual({ kind: 'tool', tool: 'arrow' })
    expect(boardKeyAction(press('n'), false)).toEqual({ kind: 'create', object: 'sticky' })
    expect(boardKeyAction(press('t'), false)).toEqual({ kind: 'create', object: 'text' })
    expect(boardKeyAction(press('s'), false)).toEqual({ kind: 'create', object: 'shape' })
    // Caps Lock, or another layout, still names the key.
    expect(boardKeyAction(press('N'), false)).toEqual({ kind: 'create', object: 'sticky' })
    expect(boardKeyAction({ ...press('ñ'), code: 'KeyN' }, false)).toEqual({
      kind: 'create',
      object: 'sticky',
    })
  })

  it('leaves letters with a modifier to the app and the browser', () => {
    expect(boardKeyAction(press('n', { ctrlKey: true }), false)).toBeNull()
    expect(boardKeyAction(press('s', { metaKey: true }), true)).toBeNull()
    expect(boardKeyAction(press('v', { altKey: true }), false)).toBeNull()
    expect(boardKeyAction(press('k', { metaKey: true }), true)).toBeNull()
    expect(boardKeyAction(press('x'), false)).toBeNull()
  })

  it('uses ⌘ on an Apple device and Ctrl elsewhere', () => {
    expect(boardKeyAction(press('z', { metaKey: true }), true)).toEqual({ kind: 'undo' })
    expect(boardKeyAction(press('z', { ctrlKey: true }), false)).toEqual({ kind: 'undo' })
    // The other system's modifier is not the board's.
    expect(boardKeyAction(press('z', { ctrlKey: true }), true)).toBeNull()
    expect(boardKeyAction(press('z', { metaKey: true }), false)).toBeNull()
    expect(boardKeyAction(press('z', { ctrlKey: true, shiftKey: true }), false)).toEqual({
      kind: 'redo',
    })
    expect(boardKeyAction(press('y', { ctrlKey: true }), false)).toEqual({ kind: 'redo' })
    expect(boardKeyAction(press('d', { metaKey: true }), true)).toEqual({ kind: 'duplicate' })
    expect(boardKeyAction(press('a', { ctrlKey: true }), false)).toEqual({ kind: 'select-all' })
    expect(boardKeyAction(press('l', { ctrlKey: true, shiftKey: true }), false)).toEqual({
      kind: 'lock',
    })
  })

  it('arranges with the brackets, whatever the layout writes for them', () => {
    expect(boardKeyAction(press(']', { metaKey: true, code: 'BracketRight' }), true)).toEqual({
      kind: 'front',
    })
    expect(boardKeyAction(press('[', { ctrlKey: true, code: 'BracketLeft' }), false)).toEqual({
      kind: 'back',
    })
    // On a layout where the bracket is typed with another key, the physical key still counts.
    expect(boardKeyAction(press('+', { ctrlKey: true, code: 'BracketRight' }), false)).toEqual({
      kind: 'front',
    })
  })

  it('takes away with Delete and Backspace, fits with Shift+1', () => {
    expect(boardKeyAction(press('Delete'), false)).toEqual({ kind: 'delete' })
    expect(boardKeyAction(press('Backspace'), true)).toEqual({ kind: 'delete' })
    expect(boardKeyAction(press('!', { shiftKey: true, code: 'Digit1' }), false)).toEqual({
      kind: 'fit',
    })
    expect(boardKeyAction(press('1', { code: 'Digit1' }), false)).toBeNull()
  })

  it('moves by 8 px with the arrows and 40 px with Shift', () => {
    expect(boardKeyAction(press('ArrowLeft'), false)).toEqual({ kind: 'nudge', dx: -8, dy: 0 })
    expect(boardKeyAction(press('ArrowDown', { shiftKey: true }), false)).toEqual({
      kind: 'nudge',
      dx: 0,
      dy: 40,
    })
    expect(boardKeyAction(press('ArrowUp', { ctrlKey: true }), false)).toBeNull()
  })

  it('walks objects with Tab, edits with Enter or F2 and steps out with Escape', () => {
    expect(boardKeyAction(press('Tab'), false)).toEqual({ kind: 'walk', direction: 1 })
    expect(boardKeyAction(press('Tab', { shiftKey: true }), false)).toEqual({
      kind: 'walk',
      direction: -1,
    })
    expect(boardKeyAction(press('Enter'), false)).toEqual({ kind: 'enter' })
    expect(boardKeyAction(press('F2'), false)).toEqual({ kind: 'enter' })
    expect(boardKeyAction(press('Escape'), false)).toEqual({ kind: 'escape' })
    expect(boardKeyAction(press('Tab', { ctrlKey: true }), false)).toBeNull()
    // Option+Tab, Safari's key for every control, walks the objects too.
    expect(boardKeyAction(press('Tab', { altKey: true }), true)).toEqual({
      kind: 'walk',
      direction: 1,
    })
  })

  it('names a shortcut for the toolbar as the device writes it', () => {
    expect(keyLabel('Mod+Z', true)).toBe('⌘Z')
    expect(keyLabel('Mod+Shift+Z', false)).toBe('Ctrl+Shift+Z')
    expect(keyLabel('V', false)).toBe('V')
  })
})
