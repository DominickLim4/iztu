import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { historyPlace } from '@/features/profile/history-place'
import { placeHref } from '@/kernel'
import { startModules } from './modules'

// Where an item of Perfil's history opens, by its address.

let stop: () => void = () => undefined
beforeEach(() => {
  stop = startModules()
})
afterEach(() => {
  stop()
})

const href = (item: Parameters<typeof historyPlace>[0]) => {
  const place = historyPlace(item)
  return place === null ? null : placeHref(place)
}

describe('the history of Perfil', () => {
  it('opens a problem’s workspace from its statement', () => {
    expect(
      href({ kind: 'problem', path: 'problems/Two Sum/problem.md', title: 'Soma de dois' }),
    ).toBe('#/problems/Two%20Sum')
  })

  it('opens a post on the blog, and a note as a note', () => {
    expect(href({ kind: 'post', path: 'blog/Rebase sem medo.md', title: 'Rebase sem medo' })).toBe(
      '#/blog/post/Rebase%20sem%20medo.md',
    )
    expect(href({ kind: 'post', path: 'blog/Antigos/2025-01-01.md', title: 'Antigo' })).toBe(
      '#/blog/post/Antigos/2025-01-01.md',
    )
    expect(href({ kind: 'note', path: 'notes/Árvore.md', title: 'Árvore' })).toBe(
      '#/notes/notes/%C3%81rvore.md',
    )
  })

  it('opens nothing for an item without a path', () => {
    expect(historyPlace({ kind: 'note', title: 'Sem caminho' })).toBeNull()
  })
})
