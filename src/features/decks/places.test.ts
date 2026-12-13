import { describe, expect, it } from 'vitest'
import {
  categoryOf,
  decksOfPath,
  decksRecentKey,
  decksStartsTour,
  formatDecks,
  parseDecks,
} from './places'

// Flashcards' places as the module reads and writes them; the addresses themselves, as the app
// shows them, are in src/app/decks-shell.test.ts.

describe('the places of Flashcards', () => {
  it('read a category and a pack below flashcards/, and write them back', () => {
    for (const path of [[], ['c', 'Idiomas'], ['c', 'Idiomas', 'Inglês'], ['p', 'Solto']]) {
      expect(formatDecks(parseDecks(path)).path).toEqual(path)
    }
    expect(parseDecks(['p', 'Idiomas', 'Verbos'])).toEqual({
      screen: 'pack',
      dir: 'flashcards/Idiomas/Verbos',
    })
  })

  it('give the top of the library for anything that is not one', () => {
    for (const path of [['x'], ['c'], ['p'], ['p', '..'], ['p', '..', 'notes'], ['c', '']]) {
      expect(parseDecks(path), path.join('/')).toEqual({
        screen: 'library',
        category: 'flashcards',
      })
    }
  })

  it('show a pack’s deck.md as its page, and nothing else of flashcards/', () => {
    expect(decksOfPath('flashcards/Idiomas/Verbos/deck.md')).toEqual({
      screen: 'pack',
      dir: 'flashcards/Idiomas/Verbos',
    })
    expect(decksOfPath('flashcards/Idiomas/Verbos/DECK.md')).toEqual({
      screen: 'pack',
      dir: 'flashcards/Idiomas/Verbos',
    })
    expect(decksOfPath('flashcards/Idiomas/Verbos/media/a.png')).toBeNull()
    expect(decksOfPath('flashcards/deck.md')).toBeNull()
    expect(decksOfPath('notes/deck.md')).toBeNull()
  })

  it('say the category to make a pack in: the library’s, the pack’s, or the top', () => {
    expect(categoryOf({ screen: 'library', category: 'flashcards/Idiomas' })).toBe(
      'flashcards/Idiomas',
    )
    expect(categoryOf({ screen: 'pack', dir: 'flashcards/Idiomas/Verbos' })).toBe(
      'flashcards/Idiomas',
    )
    expect(categoryOf(null)).toBe('flashcards')
  })

  it('remember a pack among the recent ones, and start the guide on the library only', () => {
    expect(decksRecentKey({ screen: 'pack', dir: 'flashcards/Á/B' })).toBe('deck:flashcards/á/b')
    expect(decksRecentKey({ screen: 'library', category: 'flashcards' })).toBeNull()
    expect(decksStartsTour({ screen: 'library', category: 'flashcards/Idiomas' })).toBe(true)
    expect(decksStartsTour({ screen: 'pack', dir: 'flashcards/x' })).toBe(false)
  })
})
