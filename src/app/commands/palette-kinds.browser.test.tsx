import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import type { CatalogEntry } from '@/vault'
import { startModules } from '@/app/modules'
// The app with Cursos' area as it was (its code stays until it is removed for good).
import { APP_MODULES_WITH_COURSES as APP_MODULES } from '@/app/testing/modules-with-courses'
import { CommandPalette, type PaletteVault } from './CommandPalette'
import { recentKeyOf, type Findable } from './findables'

// Each kind of thing the palette finds, as it shows it: its icon, its name, where it is and what
// it is, in the recent ones (nothing typed) and among the names found (something typed), in order.

let root: Root | undefined
let stop: () => void = () => undefined

beforeEach(() => {
  stop = startModules(APP_MODULES)
})

afterEach(() => {
  root?.unmount()
  root = undefined
  stop()
  document.body.replaceChildren()
})

const CATALOG: CatalogEntry[] = [
  { kind: 'course', path: 'courses/grafos/course.md', dir: 'courses/grafos', title: 'Grafos' },
  {
    kind: 'lesson',
    path: 'courses/grafos/01-intro.md',
    dir: 'courses/grafos',
    target: '01-intro',
    title: 'Grafos: introdução',
    context: 'Grafos › Base',
  },
  {
    kind: 'deck',
    path: 'flashcards/Grafos/deck.md',
    dir: 'flashcards/Grafos',
    title: 'Grafos em cartões',
    context: 'Programação',
  },
  {
    kind: 'problem',
    path: 'problems/ilhas/problem.md',
    dir: 'problems/ilhas',
    title: 'Grafos de ilhas',
  },
  { kind: 'reading', path: 'reading/grafos.md', title: 'Grafos, um artigo' },
  { kind: 'roadmap', path: 'tracks/grafos.md', title: 'Grafos do zero', context: 'Base' },
]
const NOTE: Findable = {
  kind: 'note',
  path: 'notes/estudo/Grafos densos.md',
  title: 'Grafos densos',
}

function mount(recent: readonly string[]) {
  const vault: PaletteVault = {
    list: () => Promise.resolve([{ path: NOTE.path, title: NOTE.title }]),
    catalog: () => Promise.resolve(CATALOG),
    search: () => Promise.resolve([]),
    recent,
    forgetRecent: () => undefined,
    open: () => undefined,
    openFound: () => undefined,
    create: () => undefined,
  }
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  root.render(<CommandPalette open onOpenChange={() => undefined} apple={false} vault={vault} />)
  return page.getByRole('dialog', { name: 'Paleta de comandos' })
}

/** Each row of a list of the palette: what a screen reader says, and the icon's class. */
function rows(heading: string) {
  const section = [...document.querySelectorAll('[cmdk-group]')].find(
    (element) => element.querySelector('[cmdk-group-heading]')?.textContent === heading,
  )
  if (section === undefined) throw new Error(`no section "${heading}"`)
  return [...section.querySelectorAll('[cmdk-item]')].map((item) => [
    item.getAttribute('aria-label') ?? item.textContent,
    [...(item.querySelector('svg')?.classList ?? [])].find(
      (name) => name.startsWith('lucide-') && name !== 'lucide-icon',
    ),
  ])
}

const SHOWN = [
  ['Grafos, Curso', 'lucide-graduation-cap'],
  ['Grafos: introdução, Aula, Grafos › Base', 'lucide-book-open-text'],
  ['Grafos em cartões, Flashcards, Programação', 'lucide-gallery-vertical-end'],
  ['Grafos de ilhas, Problema', 'lucide-braces'],
  ['Grafos, um artigo, Leitura', 'lucide-book-bookmark'],
  ['Grafos do zero, Roadmap, Base', 'lucide-route'],
  ['Grafos densos, Nota, notes/estudo', 'lucide-file-text'],
]

describe('the kinds of thing found', () => {
  it('show their icon and their kind among the recent ones, in the order opened', async () => {
    const recent = [...CATALOG, NOTE].map((item) => recentKeyOf(item))
    const palette = mount(recent)
    await expect.element(palette.getByRole('option', { name: /^Grafos densos/ })).toBeVisible()
    expect(rows('Abertos por último')).toEqual(SHOWN)
  })

  it('show their icon and their kind among the names found, best first', async () => {
    const palette = mount([])
    await userEvent.keyboard('grafos')
    await expect.element(palette.getByRole('option', { name: /^Grafos densos/ })).toBeVisible()
    expect(rows('Pelo nome')).toEqual([
      ['Grafos, Curso', 'lucide-graduation-cap'],
      ['Grafos densos, Nota, notes/estudo', 'lucide-file-text'],
      ['Grafos do zero, Roadmap, Base', 'lucide-route'],
      ['Grafos de ilhas, Problema', 'lucide-braces'],
      ['Grafos em cartões, Flashcards, Programação', 'lucide-gallery-vertical-end'],
      ['Grafos, um artigo, Leitura', 'lucide-book-bookmark'],
      ['Grafos: introdução, Aula, Grafos › Base', 'lucide-book-open-text'],
    ])
  })
})
