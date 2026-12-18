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
import type { GraphView } from './view'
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

describe('the drawing in motion', () => {
  afterEach(() => {
    delete document.documentElement.dataset['motion']
  })

  async function still(view: GraphView) {
    await expect.poll(() => view.moving(), { timeout: 5000 }).toBe(false)
  }

  function viewOf(handle: ReturnType<typeof canvasHarness>): GraphView {
    const view = handle.current?.view()
    if (view === null || view === undefined) throw new Error('no view')
    return view
  }

  function at(view: GraphView, node: number, where: 'screen' | 'place' = 'screen') {
    const point = where === 'screen' ? view.screenOf(node) : view.placeOf(node)
    if (point === null) throw new Error(`no node ${String(node)}`)
    return point
  }

  /** The canvas's alpha at a point (CSS px): 0 where nothing is drawn. */
  function alphaAt(x: number, y: number): number {
    const element = canvasElement()
    const ratio = element.width / element.clientWidth
    const pixel = element
      .getContext('2d')
      ?.getImageData(Math.round(x * ratio), Math.round(y * ratio), 1, 1)
    return pixel?.data[3] ?? 0
  }

  /** How many frames the page asks for in `ms`. */
  async function framesAskedIn(ms: number): Promise<number> {
    const native = window.requestAnimationFrame.bind(window)
    const own = Object.getOwnPropertyDescriptor(window, 'requestAnimationFrame')
    let asked = 0
    window.requestAnimationFrame = (callback) => {
      asked++
      return native(callback)
    }
    await new Promise((done) => setTimeout(done, ms))
    if (own === undefined) Reflect.deleteProperty(window, 'requestAnimationFrame')
    else Object.defineProperty(window, 'requestAnimationFrame', own)
    return asked
  }

  /** Drags the background from its top left corner by (dx, dy). */
  async function dragBackground(dx: number, dy: number) {
    const canvas = page.getByRole('application')
    await userEvent.dragAndDrop(canvas, canvas, {
      sourcePosition: { x: 24, y: 24 },
      targetPosition: { x: 24 + dx, y: 24 + dy },
    })
  }

  it('sways the notes behind a drag of the background, brings each back to its place and stops drawing', async () => {
    const view = viewOf(canvasHarness({ opened: [], said: [] }))
    await still(view)
    const rest = { x: at(view, 1).x - at(view, 0).x, y: at(view, 1).y - at(view, 0).y }
    await dragBackground(140, 70)
    // The leaf (Busca, one link) is drawn away from its place, while the drawing moves on.
    await expect
      .poll(() =>
        Math.hypot(at(view, 1).x - at(view, 1, 'place').x, at(view, 1).y - at(view, 1, 'place').y),
      )
      .toBeGreaterThan(4)
    await expect.element(page.getByRole('application')).toHaveAttribute('data-moving')
    await still(view)
    // At rest every note is at its place again, and nothing asks for a frame.
    expect(at(view, 1)).toEqual(at(view, 1, 'place'))
    expect(at(view, 1).x - at(view, 0).x).toBeCloseTo(rest.x, 3)
    expect(at(view, 1).y - at(view, 0).y).toBeCloseTo(rest.y, 3)
    await expect.element(page.getByRole('application')).not.toHaveAttribute('data-moving')
    expect(await framesAskedIn(300)).toBe(0)
  })

  it('finds the note where it is drawn while it sways, not where its place is', async () => {
    const view = viewOf(canvasHarness({ opened: [], said: [] }))
    await still(view)
    await dragBackground(160, 80)
    await expect
      .poll(() =>
        Math.hypot(at(view, 1).x - at(view, 1, 'place').x, at(view, 1).y - at(view, 1, 'place').y),
      )
      .toBeGreaterThan(14)
    const drawn = at(view, 1)
    const place = at(view, 1, 'place')
    expect(view.nodeAt(drawn.x, drawn.y)).toBe(1)
    expect(view.nodeAt(place.x, place.y)).not.toBe(1)
  })

  it('eases a zoom to where the keys send it', async () => {
    const view = viewOf(canvasHarness({ opened: [], said: [] }))
    await still(view)
    const span = () => at(view, 1).x - at(view, 2).x
    const before = span()
    page.getByRole('application').element().focus()
    await userEvent.keyboard('+')
    expect(view.zoom()).toBeGreaterThan(0)
    await still(view)
    expect(span()).toBeCloseTo(before * 1.25, 3)
  })

  it('grows the note under the pointer with a halo of the accent, and lets it go', async () => {
    const view = viewOf(canvasHarness({ opened: [], said: [] }))
    await still(view)
    const hub = at(view, 0)
    // Up and to the right of Árvore, just past its edge: no link goes that way.
    const radius = (model.radius[0] ?? 0) * view.zoom()
    const beside = {
      x: hub.x + (radius + 4) * Math.SQRT1_2,
      y: hub.y - (radius + 4) * Math.SQRT1_2,
    }
    expect(alphaAt(beside.x, beside.y)).toBe(0)
    await userEvent.hover(page.getByRole('application'), {
      position: { x: Math.round(hub.x), y: Math.round(hub.y) },
    })
    await expect.poll(() => alphaAt(beside.x, beside.y)).toBeGreaterThan(0)
    await still(view)
    expect(alphaAt(beside.x, beside.y)).toBeGreaterThan(0)
    await userEvent.hover(page.getByRole('application'), { position: { x: 24, y: 24 } })
    await still(view)
    expect(alphaAt(beside.x, beside.y)).toBe(0)
  })

  it('changes at once under reduced motion: no sway, no glide, no easing', async () => {
    document.documentElement.dataset['motion'] = 'reduce'
    const view = viewOf(canvasHarness({ opened: [], said: [] }))
    await still(view)
    // The light: there at the next frame, without growing past the note or easing.
    const hub = at(view, 0)
    await userEvent.hover(page.getByRole('application'), {
      position: { x: Math.round(hub.x), y: Math.round(hub.y) },
    })
    await expect.poll(() => view.moving()).toBe(false)
    expect(await framesAskedIn(200)).toBe(0)
    await userEvent.hover(page.getByRole('application'), { position: { x: 24, y: 24 } })
    // A drag of the background moves the drawing, and nothing trails or glides on.
    await dragBackground(60, 30)
    expect(view.moving()).toBe(false)
    expect(at(view, 1)).toEqual(at(view, 1, 'place'))
    // The keys zoom at once.
    const span = () => at(view, 1).x - at(view, 2).x
    const before = span()
    page.getByRole('application').element().focus()
    await userEvent.keyboard('+')
    expect(span()).toBeCloseTo(before * 1.25, 3)
    expect(view.moving()).toBe(false)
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
