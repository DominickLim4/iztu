import { describe, expect, it } from 'vitest'
import type { NavigationEntry } from '@/vault'
import { moveArea, placeOf, slotOf } from './nav-drag-model'
import type { NavLayout } from './nav-model'

const ENTRIES: NavigationEntry[] = [
  { group: 'today' },
  { area: 'home' },
  { area: 'tasks' },
  { area: 'review' },
  { group: 'library' },
  { area: 'notes' },
  { area: 'courses' },
  { area: 'decks', hidden: true },
  { area: 'tracks' },
  { group: 'practice' },
  { area: 'problems' },
  { area: 'questions', hidden: true },
]

const ids = (entries: readonly NavigationEntry[] | null) =>
  entries?.map((entry) => ('group' in entry ? `#${entry.group}` : entry.area))

describe('moving an area by dragging it', () => {
  it('puts it before another area of its group', () => {
    expect(ids(moveArea(ENTRIES, 'tracks', { group: 'library', before: 'courses' }))).toEqual([
      '#today',
      'home',
      'tasks',
      'review',
      '#library',
      'notes',
      'tracks',
      'courses',
      'decks',
      '#practice',
      'problems',
      'questions',
    ])
  })

  it('takes it into another group, before an area or at the end, after the hidden ones', () => {
    expect(ids(moveArea(ENTRIES, 'problems', { group: 'library', before: 'notes' }))).toEqual([
      '#today',
      'home',
      'tasks',
      'review',
      '#library',
      'problems',
      'notes',
      'courses',
      'decks',
      'tracks',
      '#practice',
      'questions',
    ])
    expect(ids(moveArea(ENTRIES, 'tasks', { group: 'practice', before: null }))).toEqual([
      '#today',
      'home',
      'review',
      '#library',
      'notes',
      'courses',
      'decks',
      'tracks',
      '#practice',
      'problems',
      'questions',
      'tasks',
    ])
  })

  it('keeps what the area and the others hold', () => {
    const moved = moveArea(ENTRIES, 'courses', { group: 'practice', before: 'problems' })
    expect(moved).toContainEqual({ area: 'decks', hidden: true })
    expect(moved?.[9]).toBe(ENTRIES[6])
  })

  it('never moves Início nor puts anything before it', () => {
    expect(moveArea(ENTRIES, 'home', { group: 'library', before: null })).toBeNull()
    expect(moveArea(ENTRIES, 'tasks', { group: 'today', before: 'home' })).toBeNull()
  })

  it('changes nothing when the area is dropped where it is, or on a place that is not', () => {
    expect(moveArea(ENTRIES, 'review', { group: 'today', before: null })).toBeNull()
    expect(moveArea(ENTRIES, 'courses', { group: 'library', before: 'courses' })).toBeNull()
    expect(moveArea(ENTRIES, 'courses', { group: 'library', before: 'decks' })).toBeNull()
    expect(moveArea(ENTRIES, 'courses', { group: 'writing', before: null })).toBeNull()
    expect(moveArea(ENTRIES, 'courses', { group: 'library', before: 'blog' })).toBeNull()
    expect(moveArea(ENTRIES, 'blog', { group: 'library', before: null })).toBeNull()
  })
})

describe('where an area is shown', () => {
  const layout: NavLayout = {
    entries: ENTRIES,
    groups: [
      { id: 'today', label: 'Hoje', items: ['home', 'tasks', 'review'] },
      { id: 'library', label: 'Biblioteca', items: ['notes', 'courses', 'tracks'] },
    ],
    hidden: new Set(['decks']),
  }

  it('says its group and its place among the shown areas', () => {
    expect(placeOf(layout, 'tracks')).toEqual({ group: 'library', position: 3, total: 3 })
    expect(placeOf(layout, 'decks')).toBeNull()
  })

  it('gives the slot it is in, to put it back', () => {
    expect(slotOf(layout, 'courses')).toEqual({ group: 'library', before: 'tracks' })
    expect(slotOf(layout, 'review')).toEqual({ group: 'today', before: null })
  })
})
