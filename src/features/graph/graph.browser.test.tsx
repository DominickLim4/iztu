import { createRef, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import type { VaultPath } from '@/platform/types'
import { TooltipProvider } from '@/ui'
import { TAB } from '@/ui/testing/keys'
import type { GraphPicture } from '@/vault/contrib/graph-queries'
import { GraphCanvas, type GraphCanvasHandle, type NodeDetails } from './GraphCanvas'
import { GraphList } from './GraphList'
import type { GraphView } from './view'
import { buildModel, searchMatches } from './model'
import './graph.css'

// The drawing of the graph and its list, over a small picture the test hands in: the canvas draws
// the notes as glowing points on the sphere, at the screen's pixel density; a click chooses a note
// and shows its card, and opens it from there; the keyboard walks from note to neighbour, goes on
// to the card and opens one; the sphere turns under a drag and by itself, never under reduced
// motion; the list shows the same notes and links.

let root: Root | undefined

beforeEach(async () => {
  await page.viewport(1100, 700)
})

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
    root?.render(<TooltipProvider>{node}</TooltipProvider>)
  })
}

// Árvore is the hub, at the front: Busca to its right, Fila to its left, Pilha below; Solta, on
// the far side above, has no link.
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
const places = new Float32Array([0, 0, -60, 100, 0, -20, -100, 0, -20, 0, 100, -20, 0, -100, 40])
const model = buildModel(picture)

interface Calls {
  opened: [string, boolean][]
  said: string[]
}

const DETAILS: NodeDetails = {
  tags: ['estruturas'],
  updated: Date.UTC(2026, 11, 18, 15, 30),
  excerpt: 'Uma árvore liga as buscas.',
}

function canvasHarness(calls: Calls, spin = false) {
  const handle = createRef<GraphCanvasHandle>()
  mount(
    <div>
      <button type="button">antes</button>
      <p id="graph-summary">Cinco notas</p>
      <div className="gr-stage" style={{ width: '800px', height: '500px' }}>
        <GraphCanvas
          ref={handle}
          model={model}
          matches={null}
          label="Grafo das notas"
          describedBy="graph-summary"
          open={(node, beside) => calls.opened.push([picture.paths[node] ?? '', beside])}
          announce={(message) => calls.said.push(message)}
          describe={() => Promise.resolve(DETAILS)}
          spin={spin}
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

function viewOf(handle: ReturnType<typeof canvasHarness>): GraphView {
  const view = handle.current?.view()
  if (view === null || view === undefined) throw new Error('no view')
  return view
}

function at(view: GraphView, node: number) {
  const point = view.screenOf(node)
  if (point === null) throw new Error(`no node ${String(node)}`)
  return point
}

async function still(view: GraphView) {
  await expect.poll(() => view.moving(), { timeout: 5000 }).toBe(false)
}

/** Waits until no note moves on the screen (a lit note's lights may still run). */
async function steady(view: GraphView) {
  await expect
    .poll(
      async () => {
        const before = view.screenPositions()
        await new Promise((done) => setTimeout(done, 120))
        const after = view.screenPositions()
        let most = 0
        for (let i = 0; i < before.length; i++) {
          most = Math.max(most, Math.abs((after[i] ?? 0) - (before[i] ?? 0)))
        }
        return most
      },
      { timeout: 5000 },
    )
    .toBeLessThan(0.05)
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

  it('draws each note as a glowing point where the sphere puts it, the near side larger', async () => {
    const view = viewOf(canvasHarness({ opened: [], said: [] }))
    await expect.poll(() => view.screenOf(0)).not.toBeNull()
    view.drawNow()
    for (const node of [0, 1, 2, 3, 4]) {
      const point = at(view, node)
      expect(alphaAt(point.x, point.y), `node ${String(node)}`).toBeGreaterThan(40)
    }
    // Busca lies to the right of Árvore, Pilha below it: the camera keeps the layout's directions.
    expect(at(view, 1).x).toBeGreaterThan(at(view, 0).x)
    expect(at(view, 3).y).toBeGreaterThan(at(view, 0).y)
    // Nothing shows between Árvore and Pilha at rest: no link is drawn until a note is lit.
    const middle = {
      x: (at(view, 0).x + at(view, 3).x) / 2,
      y: (at(view, 0).y + at(view, 3).y) / 2,
    }
    expect(alphaAt(middle.x, middle.y)).toBe(0)
    expect(view.lastFrameMs).toBeLessThan(50)
  })

  it('chooses the note clicked and shows its card; a double click, Shift or the card’s button opens it', async () => {
    const calls: Calls = { opened: [], said: [] }
    const view = viewOf(canvasHarness(calls))
    await still(view)
    const busca = at(view, 1)
    await userEvent.click(page.getByRole('application'), {
      position: { x: Math.round(busca.x), y: Math.round(busca.y) },
    })
    expect(calls.opened).toEqual([])
    const card = page.getByRole('region', { name: 'Busca' })
    await expect.element(card).toBeVisible()
    await expect.element(card).toMatchTextContent('1 ligação')
    await expect.element(card).toMatchTextContent('Uma árvore liga as buscas.')
    await expect.element(card).toMatchTextContent('#estruturas')
    await expect.element(card).toMatchTextContent('n/Busca.md')
    await expect.element(card.getByRole('button', { name: 'Árvore' })).toBeVisible()
    await expect.poll(() => calls.said.at(-1)).toMatch(/^Busca/u)
    // The card's neighbour chooses it.
    await userEvent.click(card.getByRole('button', { name: 'Árvore' }))
    await expect.element(page.getByRole('region', { name: 'Árvore' })).toBeVisible()
    await expect
      .element(page.getByRole('region', { name: 'Árvore' }))
      .toMatchTextContent('3 ligações')
    await userEvent.click(page.getByRole('button', { name: 'Abrir nota' }))
    expect(calls.opened).toEqual([['n/Arvore.md', false]])
    await steady(view)
    const fila = at(view, 2)
    await userEvent.click(page.getByRole('application'), {
      position: { x: Math.round(fila.x), y: Math.round(fila.y) },
      modifiers: ['Shift'],
    })
    expect(calls.opened.at(-1)).toEqual(['n/Fila.md', true])
  })

  it('opens the note with a double click at a person’s pace, though the first click sends it off', async () => {
    const calls: Calls = { opened: [], said: [] }
    const view = viewOf(canvasHarness(calls))
    const canvas = page.getByRole('application')
    // Fila: the trip takes it away, and the background is left under the pointer. Busca: the card
    // comes up where it was, under the pointer.
    for (const [node, name, covered] of [
      [2, 'Fila', false],
      [1, 'Busca', true],
    ] as const) {
      await still(view)
      const start = at(view, node)
      const position = { x: Math.round(start.x), y: Math.round(start.y) }
      await userEvent.click(canvas, { position })
      const card = page.getByRole('region', { name })
      await expect.element(card).toBeVisible()
      await new Promise((done) => setTimeout(done, 150))
      expect(Math.hypot(at(view, node).x - start.x, at(view, node).y - start.y)).toBeGreaterThan(10)
      const box = card.element().getBoundingClientRect()
      const page0 = canvasElement().getBoundingClientRect()
      const under =
        page0.left + position.x >= box.left &&
        page0.left + position.x <= box.right &&
        page0.top + position.y >= box.top &&
        page0.top + position.y <= box.bottom
      expect(under, name).toBe(covered)
      // The second click, where the first was: the double click opens the note, and lets nothing go.
      await userEvent.click(canvas, { position, clickCount: 2 })
      await expect.poll(() => calls.opened.at(-1)).toEqual([picture.paths[node], false])
      expect(calls.opened).toHaveLength(node === 2 ? 1 : 2)
      await expect.element(card).toBeVisible()
      // Later, a click on the background is a click again: it lets the note go.
      await new Promise((done) => setTimeout(done, 700))
      await userEvent.click(canvas, { position: { x: 12, y: 12 } })
      await expect.element(card).not.toBeInTheDocument()
    }
  })

  it('closes the card when the graph changes, and never shows what was read of another note', async () => {
    const handle = createRef<GraphCanvasHandle>()
    const asked: string[] = []
    const other = buildModel({
      ...picture,
      paths: ['m/Alfa.md', 'm/Beta.md', 'm/Gama.md', 'm/Delta.md', 'm/Eta.md'] as VaultPath[],
      labels: ['Alfa', 'Beta', 'Gama', 'Delta', 'Eta'],
    })
    const draw = (shown: typeof model, details: NodeDetails) => (
      <div className="gr-stage" style={{ width: '800px', height: '500px' }}>
        <GraphCanvas
          ref={handle}
          model={shown}
          matches={null}
          label="Grafo das notas"
          describedBy=""
          open={() => undefined}
          announce={() => undefined}
          describe={(node) => {
            asked.push(shown.paths[node] ?? '')
            return Promise.resolve(details)
          }}
          spin={false}
        />
      </div>
    )
    mount(draw(model, DETAILS))
    flushSync(() => {
      handle.current?.positions(places)
      handle.current?.fit()
    })
    const view = viewOf(handle)
    await still(view)
    const hub = at(view, 0)
    await userEvent.click(page.getByRole('application'), {
      position: { x: Math.round(hub.x), y: Math.round(hub.y) },
    })
    await expect
      .element(page.getByRole('region', { name: 'Árvore' }))
      .toMatchTextContent('#estruturas')
    flushSync(() => {
      root?.render(
        <TooltipProvider>
          {draw(other, { tags: ['outra'], updated: null, excerpt: 'Beta.' })}
        </TooltipProvider>,
      )
    })
    // From the new graph's first paint, no card: none of its notes was chosen.
    expect(document.querySelector('.gr-card')).toBeNull()
    expect(asked).toEqual(['n/Arvore.md'])
  })

  it('lets the note go with Esc, the card’s close button or a click on the background', async () => {
    const view = viewOf(canvasHarness({ opened: [], said: [] }))
    await still(view)
    const hub = at(view, 0)
    const canvas = page.getByRole('application')
    await userEvent.click(canvas, { position: { x: Math.round(hub.x), y: Math.round(hub.y) } })
    await expect.element(page.getByRole('region', { name: 'Árvore' })).toBeVisible()
    await userEvent.click(page.getByRole('button', { name: 'Fechar' }))
    await expect.element(page.getByRole('region', { name: 'Árvore' })).not.toBeInTheDocument()
    await still(view)
    const again = at(view, 0)
    await userEvent.click(canvas, { position: { x: Math.round(again.x), y: Math.round(again.y) } })
    await expect.element(page.getByRole('region', { name: 'Árvore' })).toBeVisible()
    await userEvent.click(canvas, { position: { x: 12, y: 12 } })
    await expect.element(page.getByRole('region', { name: 'Árvore' })).not.toBeInTheDocument()
  })

  it('is reached by Tab on the note with most links, walks to neighbours by the arrows, goes on to the card and opens with Enter', async () => {
    const calls: Calls = { opened: [], said: [] }
    const view = viewOf(canvasHarness(calls))
    page.getByRole('button', { name: 'antes' }).element().focus()
    await userEvent.keyboard(TAB)
    await expect.element(page.getByRole('application')).toHaveFocus()
    await expect.poll(() => calls.said.at(-1)).toMatch(/^Árvore/u)
    expect(calls.said.at(-1)).toContain('Busca')
    await expect.element(page.getByRole('region', { name: 'Árvore' })).toBeVisible()
    await steady(view)

    await userEvent.keyboard('{ArrowRight}')
    await expect.poll(() => calls.said.at(-1)).toMatch(/^Busca/u)
    await steady(view)
    await userEvent.keyboard('{ArrowLeft}')
    await expect.poll(() => calls.said.at(-1)).toMatch(/^Árvore/u)
    await steady(view)
    await userEvent.keyboard('{ArrowDown}')
    await expect.poll(() => calls.said.at(-1)).toMatch(/^Pilha/u)
    await steady(view)
    // Pilha's only neighbour is above it: nothing lies below.
    const before = calls.said.length
    await userEvent.keyboard('{ArrowDown}')
    await expect.poll(() => calls.said.length).toBe(before + 1)
    expect(calls.said.at(-1)).not.toMatch(/^Pilha|^Árvore/u)

    await userEvent.keyboard('{Enter}')
    expect(calls.opened).toEqual([['n/Pilha.md', false]])
    await userEvent.keyboard('{Shift>}{Enter}{/Shift}')
    expect(calls.opened.at(-1)).toEqual(['n/Pilha.md', true])

    // Tab goes on into the card; Esc there lets the note go and comes back to the drawing.
    await userEvent.keyboard(TAB)
    await expect.element(page.getByRole('button', { name: 'Fechar' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    await expect.element(page.getByRole('region', { name: 'Pilha' })).not.toBeInTheDocument()
    await expect.element(page.getByRole('application')).toHaveFocus()
  })

  it('zooms by the keys and fits again with 0', async () => {
    const view = viewOf(canvasHarness({ opened: [], said: [] }))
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

  /** Drags the drawing from near its top left corner by (dx, dy). */
  async function drag(dx: number, dy: number) {
    const canvas = page.getByRole('application')
    await userEvent.dragAndDrop(canvas, canvas, {
      sourcePosition: { x: 24, y: 24 },
      targetPosition: { x: 24 + dx, y: 24 + dy },
    })
  }

  it('turns the sphere under a drag, and it comes to rest and stops drawing', async () => {
    const view = viewOf(canvasHarness({ opened: [], said: [] }))
    await still(view)
    const start = view.turn()
    const busca = at(view, 1).x
    await drag(160, 0)
    // A drag to the right carries the front to the right: Busca, on the right, goes behind.
    await expect.poll(() => view.turn().yaw).toBeLessThan(start.yaw - 0.1)
    await still(view)
    expect(at(view, 1).x).not.toBeCloseTo(busca, 0)
    await expect.element(page.getByRole('application')).not.toHaveAttribute('data-moving')
    expect(await framesAskedIn(300)).toBe(0)
  })

  it('brings the note chosen to the front, where its card has room, and the label and card follow it', async () => {
    const view = viewOf(canvasHarness({ opened: [], said: [] }))
    await still(view)
    const pilha = at(view, 3)
    await userEvent.click(page.getByRole('application'), {
      position: { x: Math.round(pilha.x), y: Math.round(pilha.y) },
    })
    await expect.element(page.getByRole('region', { name: 'Pilha' })).toBeVisible()
    await expect.poll(() => view.moving()).toBe(true)
    // The trip ends; the lights along the links keep the frames running while the note is lit.
    await expect
      .poll(() => Math.hypot(at(view, 3).x - view.anchor().x, at(view, 3).y - view.anchor().y), {
        timeout: 5000,
      })
      .toBeLessThan(1)
    const card = document.querySelector<HTMLElement>('.gr-card')
    const tag = document.querySelector<HTMLElement>('.gr-tag')
    const canvasBox = canvasElement().getBoundingClientRect()
    const tagBox = tag?.getBoundingClientRect()
    expect((tagBox?.left ?? 0) - canvasBox.left).toBeCloseTo(view.anchor().x - 14, 0)
    expect(card?.getBoundingClientRect().left).toBeGreaterThan(tagBox?.left ?? 0)
  })

  it('lights the note under the pointer and its links, and lets them go', async () => {
    const view = viewOf(canvasHarness({ opened: [], said: [] }))
    await still(view)
    const hub = at(view, 0)
    const pilha = at(view, 3)
    // Across the link to Pilha, halfway down: the curve bends a little either way.
    const along = (t: number, bend: number) => ({
      x: hub.x + (pilha.x - hub.x) * t + bend,
      y: hub.y + (pilha.y - hub.y) * t,
    })
    const litAround = () => {
      let most = 0
      for (let bend = -24; bend <= 24; bend++) {
        const point = along(0.5, bend)
        most = Math.max(most, alphaAt(point.x, point.y))
      }
      return most
    }
    expect(litAround()).toBe(0)
    await userEvent.hover(page.getByRole('application'), {
      position: { x: Math.round(hub.x), y: Math.round(hub.y) },
    })
    await expect.poll(litAround).toBeGreaterThan(0)
    await userEvent.hover(page.getByRole('application'), { position: { x: 12, y: 12 } })
    await still(view)
    expect(litAround()).toBe(0)
  })

  it('waits to turn while the pointer rests on the drawing, and turns once it leaves', async () => {
    const view = viewOf(canvasHarness({ opened: [], said: [] }, true))
    await userEvent.hover(page.getByRole('application'), { position: { x: 12, y: 12 } })
    const first = view.turn().yaw
    await new Promise((done) => setTimeout(done, 4200))
    expect(view.turn().yaw).toBe(first)
    await userEvent.hover(page.getByRole('button', { name: 'antes' }))
    await expect.poll(() => view.turn().yaw, { timeout: 6000 }).toBeLessThan(first - 0.01)
  })

  it('turns slowly by itself when left alone, and stops under the pointer on a note', async () => {
    const view = viewOf(canvasHarness({ opened: [], said: [] }, true))
    const first = view.turn().yaw
    // It holds still for the wait after it opens, then starts to turn.
    await new Promise((done) => setTimeout(done, 1500))
    expect(view.turn().yaw).toBe(first)
    await expect.poll(() => view.turn().yaw, { timeout: 6000 }).toBeLessThan(first - 0.01)
    const hub = at(view, 0)
    await userEvent.hover(page.getByRole('application'), {
      position: { x: Math.round(hub.x), y: Math.round(hub.y) },
    })
    // It slows to a stop (the lights on the links keep drawing, the sphere no longer turns).
    await expect
      .poll(
        async () => {
          const before = view.turn().yaw
          await new Promise((done) => setTimeout(done, 200))
          return Math.abs(view.turn().yaw - before)
        },
        { timeout: 6000 },
      )
      .toBeLessThan(1e-6)
  })

  it('under reduced motion: no slow turn, no trip, no lights running, and a drag still turns it', async () => {
    document.documentElement.dataset['motion'] = 'reduce'
    const view = viewOf(canvasHarness({ opened: [], said: [] }, true))
    await still(view)
    expect(await framesAskedIn(300)).toBe(0)
    const start = view.turn()
    // Choosing a note on the screen does not turn the sphere, and nothing keeps drawing.
    const busca = at(view, 1)
    await userEvent.click(page.getByRole('application'), {
      position: { x: Math.round(busca.x), y: Math.round(busca.y) },
    })
    await expect.element(page.getByRole('region', { name: 'Busca' })).toBeVisible()
    expect(view.turn()).toEqual(start)
    expect(view.moving()).toBe(false)
    expect(await framesAskedIn(300)).toBe(0)
    await userEvent.click(page.getByRole('application'), { position: { x: 12, y: 12 } })
    // A drag turns it, and it stops with the hand.
    await drag(120, 0)
    expect(view.turn().yaw).toBeLessThan(start.yaw - 0.05)
    expect(view.moving()).toBe(false)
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
