import { createRoot, type Root } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { TAB } from '@/ui/testing/keys'
import type { Board, BoardNode } from '@/vault/board-format'
import { ListView } from './ListView'

// A board as a list, in a real browser: what a screen reader finds there (a region, a heading per
// frame, real lists, arrows in words), a link's address only as text, and "Mostrar no quadro"
// handing the object's id back; a large board comes a page at a time.

let root: Root | undefined

afterEach(() => {
  root?.unmount()
  root = undefined
  document.body.replaceChildren()
})

function mount(board: Board, shown: string[] = []): void {
  const host = document.createElement('div')
  host.style.cssText = 'display:flex;flex-direction:column;height:600px;width:800px'
  document.body.append(host)
  root = createRoot(host)
  flushSync(() => {
    root?.render(
      <ListView
        board={board}
        name="Estudo de grafos"
        onShow={(id) => {
          shown.push(id)
        }}
      />,
    )
  })
}

const node = (fields: Record<string, unknown>) =>
  ({ width: 200, height: 100, rest: {}, ...fields }) as unknown as BoardNode

const grafos: Board = {
  nodes: [
    node({ id: 'f', type: 'group', x: -400, y: -200, width: 800, height: 500, label: 'Grafos' }),
    node({
      id: 'bfs',
      type: 'text',
      text: 'Busca em **largura**\n\nVisita por níveis.',
      x: -360,
      y: -140,
      color: '4',
      iztu: { kind: 'sticky', rest: {} },
    }),
    node({ id: 'fila', type: 'text', text: 'Fila', x: 60, y: -120 }),
    node({ id: 'nota', type: 'file', file: 'notes/Grafos.md', x: 1000, y: 0 }),
    node({ id: 'site', type: 'link', url: 'https://example.com/grafos', x: 1000, y: 300 }),
  ],
  edges: [{ id: 'e', fromNode: 'bfs', toNode: 'fila', label: 'usa', rest: {} }],
  arrows: [],
  rest: {},
}

describe('ListView', () => {
  it('reads as headings and lists: a frame, then what lies outside the frames', async () => {
    mount(grafos)
    const region = page.getByRole('region', { name: 'Objetos do quadro Estudo de grafos' })
    await expect.element(region).toBeVisible()
    await expect.element(region.getByText('4 objetos, 1 moldura e 1 seta')).toBeVisible()
    const headings = [...document.querySelectorAll('h2')].map((heading) => heading.textContent)
    expect(headings).toEqual(['Grafos', 'Fora de molduras'])

    const inFrame = region.getByRole('list', { name: 'Grafos' })
    await expect.element(inFrame.getByRole('listitem').first()).toMatchTextContent(/Post-it/)
    await expect
      .element(inFrame.getByRole('listitem').first())
      .toMatchTextContent(/Busca em largura\s+Visita por níveis\./)
    await expect.element(inFrame.getByText('Verde')).toBeVisible()
    // The arrow, as the eye reads it and in words for a screen reader.
    const arrows = page.getByRole('list', { name: 'Setas de Busca em largura' })
    await expect.element(arrows).toHaveTextContent('→aponta para Fila(usa)')
    await expect
      .element(page.getByRole('list', { name: 'Setas de Fila' }))
      .toHaveTextContent('←vem de Busca em largura(usa)')

    const outside = region.getByRole('list', { name: 'Fora de molduras' })
    await expect.element(outside.getByText('Nota')).toBeVisible()
    await expect.element(outside.getByText('Grafos', { exact: true })).toBeVisible()
    // A link's address is text, never a link out of the app.
    await expect.element(outside.getByText('https://example.com/grafos')).toBeVisible()
    expect(document.querySelectorAll('a')).toHaveLength(0)
  })

  it('hands back the object "Mostrar no quadro" was pressed for, from the keyboard too', async () => {
    const shown: string[] = []
    mount(grafos, shown)
    await userEvent.click(page.getByRole('button', { name: 'Mostrar no quadro: Fila' }))
    expect(shown).toEqual(['fila'])
    page.getByRole('button', { name: 'Mostrar no quadro: Busca em largura' }).element().focus()
    await userEvent.keyboard(TAB)
    await expect
      .element(page.getByRole('button', { name: 'Mostrar no quadro: Fila' }))
      .toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(shown).toEqual(['fila', 'fila'])
  })

  it('has no heading of its own on a board without frames, and says so when it is empty', async () => {
    mount({ ...grafos, nodes: grafos.nodes.filter((one) => one.type !== 'group') })
    await expect.element(page.getByText('4 objetos e 1 seta')).toBeVisible()
    expect(document.querySelectorAll('h2')).toHaveLength(0)
    expect(page.getByRole('listitem').elements().length).toBeGreaterThanOrEqual(4)
    root?.unmount()
    document.body.replaceChildren()
    mount({ nodes: [], edges: [], arrows: [], rest: {} })
    await expect.element(page.getByText(/^Nada neste quadro ainda\./)).toBeVisible()
    expect(page.getByRole('button').elements()).toHaveLength(0)
  })

  it('shows a large board a page at a time', async () => {
    const many: Board = {
      nodes: Array.from({ length: 450 }, (_, index) =>
        node({
          id: `n${String(index)}`,
          type: 'text',
          text: `Ideia ${String(index)}`,
          x: 0,
          y: index * 120,
        }),
      ),
      edges: [],
      arrows: [],
      rest: {},
    }
    mount(many)
    const items = () => document.querySelectorAll('.blv-item').length
    expect(items()).toBe(200)
    await expect.element(page.getByText('Mostrando 200 de 450 objetos')).toBeVisible()
    await userEvent.click(page.getByRole('button', { name: 'Mostrar mais 200' }))
    expect(items()).toBe(400)
    // The keyboard goes on from the first object the page brought.
    await expect
      .element(page.getByRole('button', { name: 'Mostrar no quadro: Ideia 200' }))
      .toHaveFocus()
    await userEvent.click(page.getByRole('button', { name: 'Mostrar mais 50' }))
    expect(items()).toBe(450)
    expect(page.getByRole('button', { name: /^Mostrar mais/ }).elements()).toHaveLength(0)
    // The button is gone; the focus is not lost with it.
    await expect
      .element(page.getByRole('button', { name: 'Mostrar no quadro: Ideia 400' }))
      .toHaveFocus()
    // In reading order: top to bottom.
    expect(document.querySelector('.blv-item:last-child .blv-text')?.textContent).toBe('Ideia 449')
  })
})
