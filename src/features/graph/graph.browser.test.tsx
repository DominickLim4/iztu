import { createRef, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import type { VaultPath } from '@/platform/types'
import { TAB } from '@/ui/testing/keys'
import type { GraphPicture } from '@/vault/contrib/graph-queries'
import { GraphCanvas, type GraphCanvasHandle } from './GraphCanvas'
import { GraphList } from './GraphList'
import { buildModel, searchMatches } from './model'

// The drawing of the graph and its list, over a small picture the test hands in: the canvas draws
// the notes where the layout put them, at the screen's pixel density; a click on a note opens it;
// the keyboard walks from note to neighbour and opens one; the list shows the same notes and links.

let root: Root | undefined

afterEach(() => {
  root?.unmount()
  root = undefined
  document.body.replaceChildren()
})

function mount(node: ReactNode): void {
  const host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  flushSync(() => {
    root?.render(node)
  })
}

// Árvore is the hub: Busca to its right, Fila to its left, Pilha below; Solta has no link.
const picture: GraphPicture = {
  paths: ['n/Arvore.md', 'n/Busca.md', 'n/Fila.md', 'n/Pilha.md', 'n/Solta.md'] as VaultPath[],
  labels: ['Árvore', 'Busca', 'Fila', 'Pilha', 'Solta'],
  kinds: new Uint8Array([0, 0, 1, 2, 0]),
  edges: new Uint32Array([0, 1, 0, 2, 0, 3]),
  center: -1,
  total: 5,
  folders: [],
  tags: [],
}
const places = new Float32Array([0, 0, 100, 0, -100, 0, 0, 100, 0, -100])
const model = buildModel(picture)

interface Calls {
  opened: [string, boolean][]
  said: string[]
}

function canvasHarness(calls: Calls) {
  const handle = createRef<GraphCanvasHandle>()
  mount(
    <div>
      <button type="button">antes</button>
      <div style={{ width: '600px', height: '400px', display: 'grid' }}>
        <p id="graph-summary">Cinco notas</p>
        <GraphCanvas
          ref={handle}
          model={model}
          matches={null}
          label="Grafo das notas"
          describedBy="graph-summary"
          open={(node, beside) => calls.opened.push([picture.paths[node] ?? '', beside])}
          drag={() => undefined}
          announce={(message) => calls.said.push(message)}
        />
      </div>
    </div>,
  )
  flushSync(() => {
    handle.current?.positions(places)
    handle.current?.fit()
  })
  return handle
}

function canvasElement(): HTMLCanvasElement {
  const found = document.querySelector('canvas')
  if (found === null) throw new Error('no canvas')
  return found
}

describe('the drawing of the graph', () => {
  it('is a named application, described by the summary, at the screen’s pixel density', async () => {
    canvasHarness({ opened: [], said: [] })
    const canvas = page.getByRole('application', { name: 'Grafo das notas' })
    await expect.element(canvas).toBeVisible()
    await expect.element(canvas).toHaveAttribute('aria-roledescription', 'grafo')
    await expect.element(canvas).toHaveAccessibleDescription('Cinco notas')
    const element = canvasElement()
    await expect
      .poll(() => element.width)
      .toBe(Math.round(element.clientWidth * window.devicePixelRatio))
  })

  it('draws each note where the layout put it', async () => {
    const handle = canvasHarness({ opened: [], said: [] })
    const view = handle.current?.view()
    if (view === null || view === undefined) throw new Error('no view')
    await expect.poll(() => view.screenOf(0)).not.toBeNull()
    view.drawNow()
    const element = canvasElement()
    const context = element.getContext('2d')
    const ratio = element.width / element.clientWidth
    for (const node of [0, 1, 2, 3, 4]) {
      const at = view.screenOf(node)
      if (at === null) throw new Error(`node ${String(node)} off screen`)
      const pixel = context?.getImageData(Math.round(at.x * ratio), Math.round(at.y * ratio), 1, 1)
      expect(pixel?.data[3], `node ${String(node)}`).toBeGreaterThan(200)
    }
    // Busca lies to the right of Árvore, Pilha below it: the camera keeps the layout's directions.
    const hub = view.screenOf(0)
    const right = view.screenOf(1)
    const below = view.screenOf(3)
    expect(right?.x).toBeGreaterThan(hub?.x ?? 0)
    expect(below?.y).toBeGreaterThan(hub?.y ?? 0)
    expect(view.lastFrameMs).toBeLessThan(50)
  })

  it('opens the note clicked, and beside with Shift', async () => {
    const calls: Calls = { opened: [], said: [] }
    const handle = canvasHarness(calls)
    const view = handle.current?.view()
    await expect.poll(() => view?.screenOf(1)).not.toBeNull()
    const at = view?.screenOf(1) ?? { x: 0, y: 0 }
    await userEvent.click(page.getByRole('application'), {
      position: { x: Math.round(at.x), y: Math.round(at.y) },
    })
    expect(calls.opened).toEqual([['n/Busca.md', false]])
    await userEvent.click(page.getByRole('application'), {
      position: { x: Math.round(at.x), y: Math.round(at.y) },
      modifiers: ['Shift'],
    })
    expect(calls.opened).toEqual([
      ['n/Busca.md', false],
      ['n/Busca.md', true],
    ])
  })

  it('is reached by Tab on the note with most links, walks to neighbours by the arrows and opens with Enter', async () => {
    const calls: Calls = { opened: [], said: [] }
    canvasHarness(calls)
    page.getByRole('button', { name: 'antes' }).element().focus()
    await userEvent.keyboard(TAB)
    await expect.element(page.getByRole('application')).toHaveFocus()
    await expect.poll(() => calls.said.at(-1)).toMatch(/^Árvore/u)
    expect(calls.said.at(-1)).toContain('Busca')

    await userEvent.keyboard('{ArrowRight}')
    await expect.poll(() => calls.said.at(-1)).toMatch(/^Busca/u)
    await userEvent.keyboard('{ArrowLeft}')
    await expect.poll(() => calls.said.at(-1)).toMatch(/^Árvore/u)
    await userEvent.keyboard('{ArrowDown}')
    await expect.poll(() => calls.said.at(-1)).toMatch(/^Pilha/u)
    // Pilha's only neighbour is above it: nothing lies below.
    const before = calls.said.length
    await userEvent.keyboard('{ArrowDown}')
    await expect.poll(() => calls.said.length).toBe(before + 1)
    expect(calls.said.at(-1)).not.toMatch(/^Pilha|^Árvore/u)

    await userEvent.keyboard('{Enter}')
    expect(calls.opened).toEqual([['n/Pilha.md', false]])
    await userEvent.keyboard('{Shift>}{Enter}{/Shift}')
    expect(calls.opened.at(-1)).toEqual(['n/Pilha.md', true])
  })

  it('zooms by the keys and fits again with 0', async () => {
    const handle = canvasHarness({ opened: [], said: [] })
    const view = handle.current?.view()
    if (view === null || view === undefined) throw new Error('no view')
    const fitted = view.zoom()
    page.getByRole('application').element().focus()
    await userEvent.keyboard('+')
    expect(view.zoom()).toBeCloseTo(fitted * 1.25)
    await userEvent.keyboard('-')
    await userEvent.keyboard('-')
    expect(view.zoom()).toBeLessThan(fitted)
    await userEvent.keyboard('0')
    expect(view.zoom()).toBeCloseTo(fitted)
  })
})

describe('the graph as a list', () => {
  function listHarness(calls: Calls, query = '') {
    mount(
      <GraphList
        model={model}
        matches={searchMatches(model, query)}
        hrefOf={(node) => `#/note/${picture.paths[node] ?? ''}`}
        open={(node, beside) => calls.opened.push([picture.paths[node] ?? '', beside])}
      />,
    )
  }

  it('names every note in order, each a link to it, with its links under it', async () => {
    const calls: Calls = { opened: [], said: [] }
    listHarness(calls)
    await expect.element(page.getByRole('region', { name: 'Notas e ligações' })).toBeVisible()
    const names = [...document.querySelectorAll('.gr-list-name')].map((name) => name.textContent)
    expect(names).toEqual(['Árvore', 'Busca', 'Fila', 'Pilha', 'Solta'])
    await expect
      .element(page.getByRole('link', { name: 'Árvore', exact: true }))
      .toHaveAttribute('href', '#/note/n/Arvore.md')
    // Árvore's three links open under it.
    await userEvent.click(page.getByText('3 ligações de Árvore'))
    const under = page.getByRole('group').getByRole('link')
    await expect.element(under.nth(0)).toHaveTextContent('Busca')
    await expect.element(under.nth(1)).toHaveTextContent('Fila')
    await expect.element(under.nth(2)).toHaveTextContent('Pilha')

    await userEvent.click(page.getByRole('link', { name: 'Solta', exact: true }))
    expect(calls.opened).toEqual([['n/Solta.md', false]])
  })

  it('shows only what the search finds', async () => {
    listHarness({ opened: [], said: [] }, 'pil')
    await expect.element(page.getByRole('link', { name: 'Pilha', exact: true })).toBeVisible()
    expect(page.getByRole('link', { name: 'Solta', exact: true }).elements()).toHaveLength(0)
  })
})
