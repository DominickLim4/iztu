// The keys of a board's canvas, as pure data: what a key press asks of the board, or null when
// the key is not the board's (the canvas then leaves it to the app and the browser). The canvas
// asks only while the focus is on it, never while a field of text is being typed in, and only
// after the app's own shortcuts had their turn.
//
// One letter, without modifiers: V select, H hand, L arrow (tools); N sticky note, T text, S shape
// (made at once). With ⌘ on an Apple device and Ctrl elsewhere: Z undo, Shift+Z or Y redo, D
// duplicate, A select all, ] and [ to the front and to the back, Shift+L lock. Arrows move what is
// selected (8 px, 40 px with Shift), Tab walks the objects in reading order, Enter or F2 edits,
// Escape steps out, Delete and Backspace take away, Shift+1 fits the board in view.

export type Tool = 'select' | 'hand' | 'arrow'
export type MadeKind = 'sticky' | 'text' | 'shape'

export type BoardAction =
  | { kind: 'tool'; tool: Tool }
  | { kind: 'create'; object: MadeKind }
  | { kind: 'fit' }
  | { kind: 'undo' }
  | { kind: 'redo' }
  | { kind: 'duplicate' }
  | { kind: 'delete' }
  | { kind: 'front' }
  | { kind: 'back' }
  | { kind: 'lock' }
  | { kind: 'select-all' }
  | { kind: 'nudge'; dx: number; dy: number }
  | { kind: 'walk'; direction: 1 | -1 }
  | { kind: 'enter' }
  | { kind: 'escape' }

export interface KeyPress {
  key: string
  code: string
  shiftKey: boolean
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
}

/** A small move with an arrow key, and a far one with Shift. */
export const NUDGE = 8
export const NUDGE_FAR = 40

const LETTERS: Readonly<Record<string, BoardAction>> = {
  v: { kind: 'tool', tool: 'select' },
  h: { kind: 'tool', tool: 'hand' },
  l: { kind: 'tool', tool: 'arrow' },
  n: { kind: 'create', object: 'sticky' },
  t: { kind: 'create', object: 'text' },
  s: { kind: 'create', object: 'shape' },
}

const ARROWS: Readonly<Record<string, [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

/** The letter a key press is, by its physical key first (any layout), else by what it typed. */
function letterOf(event: KeyPress): string | null {
  const physical = /^Key([A-Z])$/.exec(event.code)
  if (physical !== null) return (physical[1] ?? '').toLowerCase()
  return /^[a-z]$/i.test(event.key) ? event.key.toLowerCase() : null
}

export function boardKeyAction(event: KeyPress, apple: boolean): BoardAction | null {
  const mod = apple ? event.metaKey : event.ctrlKey
  const other = apple ? event.ctrlKey : event.metaKey
  // Option+Tab is how Safari walks every control: on the board it walks the objects too.
  if (event.key === 'Tab' && !mod && !other)
    return { kind: 'walk', direction: event.shiftKey ? -1 : 1 }
  if (other || event.altKey) return null
  const letter = letterOf(event)

  if (mod) {
    if (event.code === 'BracketRight' || event.key === ']') return { kind: 'front' }
    if (event.code === 'BracketLeft' || event.key === '[') return { kind: 'back' }
    switch (letter) {
      case 'z':
        return { kind: event.shiftKey ? 'redo' : 'undo' }
      case 'y':
        return event.shiftKey ? null : { kind: 'redo' }
      case 'd':
        return event.shiftKey ? null : { kind: 'duplicate' }
      case 'a':
        return event.shiftKey ? null : { kind: 'select-all' }
      case 'l':
        return event.shiftKey ? { kind: 'lock' } : null
      default:
        return null
    }
  }

  const arrow = ARROWS[event.key]
  if (arrow !== undefined) {
    const step = event.shiftKey ? NUDGE_FAR : NUDGE
    return { kind: 'nudge', dx: arrow[0] * step, dy: arrow[1] * step }
  }
  switch (event.key) {
    case 'Tab':
      return { kind: 'walk', direction: event.shiftKey ? -1 : 1 }
    case 'Enter':
    case 'F2':
      return event.shiftKey ? null : { kind: 'enter' }
    case 'Escape':
      return { kind: 'escape' }
    case 'Delete':
    case 'Backspace':
      return { kind: 'delete' }
  }
  if (event.shiftKey) return event.code === 'Digit1' ? { kind: 'fit' } : null
  return letter === null ? null : (LETTERS[letter] ?? null)
}

/** A shortcut ('Mod+Shift+Z', 'V') as this device writes it: '⇧⌘Z' or 'Ctrl+Shift+Z'. */
export function keyLabel(shortcut: string, apple: boolean): string {
  const parts = shortcut.split('+')
  const key = parts.pop() ?? ''
  if (apple) {
    const symbols = { Alt: '⌥', Shift: '⇧', Mod: '⌘' } as const
    const order = (['Alt', 'Shift', 'Mod'] as const).filter((part) => parts.includes(part))
    return order.map((part) => symbols[part]).join('') + key
  }
  return [...parts.map((part) => (part === 'Mod' ? 'Ctrl' : part)), key].join('+')
}
