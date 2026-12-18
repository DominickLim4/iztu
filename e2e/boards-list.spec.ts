import type { Page } from '@playwright/test'
import { expect, test, vaultFiles, writeVaultFile } from './app/fixtures'

// A board as a list, in the built app: the board's other view, for a screen reader and the
// keyboard. Its frames are headings over real lists, an object says what it is and where its
// arrows go, a link is text (nothing to follow), the choice stays on the device across a reload,
// and "Mostrar no quadro" goes back to the canvas with the object in focus. Nothing is written.

const greeting = /^Bo(m dia|a tarde|a noite)\./

/** A frame with two sticky notes joined by an arrow, and a note and a link outside it. */
const BOARD = `${JSON.stringify(
  {
    nodes: [
      { id: 'frame', type: 'group', x: -40, y: -60, width: 640, height: 280, label: 'Grafos' },
      {
        id: 'bfs',
        type: 'text',
        text: '## Busca em largura\n\nVisita por **níveis**.',
        x: 0,
        y: 0,
        width: 240,
        height: 140,
        color: '4',
        iztu: { kind: 'sticky' },
      },
      { id: 'queue', type: 'text', text: 'Fila', x: 320, y: 20, width: 180, height: 80 },
      { id: 'note', type: 'file', file: 'notes/Grafos.md', x: 0, y: 300, width: 260, height: 100 },
      {
        id: 'site',
        type: 'link',
        url: 'https://example.com/grafos',
        x: 320,
        y: 300,
        width: 260,
        height: 100,
      },
    ],
    edges: [{ id: 'uses', fromNode: 'bfs', toNode: 'queue', label: 'usa' }],
  },
  null,
  '\t',
)}\n`

async function go(page: Page, hash: string): Promise<void> {
  await page.evaluate((target) => {
    location.hash = target
  }, hash)
}

test('a board as a list: frames, objects and arrows in order, kept, and shown on the canvas', async ({
  app,
}) => {
  const { page } = app
  await app.open()
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
  await writeVaultFile(page, 'notes/Grafos.md', 'Vértices e arestas.\n')
  await writeVaultFile(page, 'boards/Mapa.canvas', BOARD)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const before = await vaultFiles(page)

  await go(page, '#/quadros/boards/Mapa.canvas')
  await expect(page.getByRole('heading', { level: 1, name: 'Mapa' })).toBeVisible()
  const views = page.getByRole('radiogroup', { name: 'Mostrar como' })
  await expect(views.getByRole('radio', { name: 'Quadro' })).toBeChecked()
  await expect(
    page.getByRole('region', { name: 'Quadro Mapa', exact: true }).locator('.react-flow__viewport'),
  ).toBeAttached({ timeout: 20_000 })

  await views.getByRole('radio', { name: 'Lista' }).click()
  const list = page.getByRole('region', { name: 'Objetos do quadro Mapa' })
  await expect(list.getByText('4 objetos, 1 moldura e 1 seta')).toBeVisible()
  // The frame first, then what is outside any frame, each a heading over its own list.
  await expect(list.getByRole('heading', { level: 2 })).toHaveText(['Grafos', 'Fora de molduras'])
  const frame = list.getByRole('list', { name: 'Grafos', exact: true })
  /** An object's row: the one with its own "Mostrar no quadro". */
  const row = (name: string) =>
    list.getByRole('listitem').filter({
      has: page.getByRole('button', { name: `Mostrar no quadro: ${name}`, exact: true }),
    })
  await expect(frame.getByRole('listitem').filter({ has: page.getByRole('button') })).toHaveCount(2)
  const bfs = frame.getByRole('listitem').and(row('Busca em largura'))
  await expect(bfs).toContainText('Post-it')
  await expect(bfs).toContainText('Verde')
  await expect(bfs).toContainText('Visita por níveis.')
  await expect(bfs.getByRole('list', { name: 'Setas de Busca em largura' })).toHaveText(
    /aponta para\s*Fila\s*\(usa\)/u,
  )
  const queue = row('Fila')
  await expect(queue).toContainText('Texto')
  await expect(queue.getByRole('list', { name: 'Setas de Fila' })).toHaveText(
    /vem de\s*Busca em largura\s*\(usa\)/u,
  )
  const outside = list.getByRole('list', { name: 'Fora de molduras', exact: true })
  await expect(outside.getByRole('listitem').and(row('Grafos'))).toContainText('Nota')
  await expect(outside.getByRole('listitem').and(row('https://example.com/grafos'))).toContainText(
    'Link',
  )
  // A link is text here: nothing on the list leaves the app.
  await expect(list.getByRole('link')).toHaveCount(0)

  // The choice is this device's: a reload keeps the list.
  await page.reload()
  await expect(page.getByRole('region', { name: 'Objetos do quadro Mapa' })).toBeVisible()
  await expect(views.getByRole('radio', { name: 'Lista' })).toBeChecked()

  // "Mostrar no quadro" goes back to the canvas with the object in focus.
  await page.getByRole('button', { name: 'Mostrar no quadro: Fila' }).click()
  await expect(views.getByRole('radio', { name: 'Quadro' })).toBeChecked()
  const canvas = page.getByRole('region', { name: 'Quadro Mapa', exact: true })
  await expect(canvas.locator('.react-flow__node[data-id="queue"]')).toBeFocused({
    timeout: 20_000,
  })
  await expect(canvas.locator('.react-flow__node[data-id="queue"]')).toBeInViewport()

  // Looking wrote nothing.
  await page.waitForTimeout(1500)
  expect(await vaultFiles(page)).toEqual(before)
})
