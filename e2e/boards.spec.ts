import type { Locator, Page } from '@playwright/test'
import { expect, test, vaultFiles, writeVaultFile, type AppFixture } from './app/fixtures'
import { pressShortcut } from './app/keys'

// Quadros in the built app, on real browser storage: making a board from its area and from
// "Novo", finding it in the notes tree, opening one beside a note, drawing a board another program
// wrote (Obsidian's JSON Canvas), keeping a change the page reloaded right after, and working on
// the canvas itself, with the mouse and with the keyboard alone: making sticky notes, writing in
// them, joining two with an arrow, moving one and undoing the move, with the file checked after a
// reload.

const greeting = /^Bo(m dia|a tarde|a noite)\./

/** A board as Obsidian writes it: tabs, its own key order, a group, a note, a link and an arrow. */
const OBSIDIAN = `{
\t"nodes":[
\t\t{"id":"9a1c2e3f4b5d6071","type":"group","x":-360,"y":-200,"width":780,"height":560,"label":"Grafos"},
\t\t{"id":"1f2e3d4c5b6a7980","type":"text","text":"Busca em largura\\n\\nVisita por níveis.","x":-320,"y":-140,"width":260,"height":140,"color":"4"},
\t\t{"id":"2a3b4c5d6e7f8091","type":"text","text":"Fila","x":60,"y":-120,"width":180,"height":80},
\t\t{"id":"3b4c5d6e7f809102","type":"file","file":"notes/Grafos.md","x":-320,"y":80,"width":300,"height":200},
\t\t{"id":"4c5d6e7f80910213","type":"link","url":"https://example.com/grafos","x":60,"y":80,"width":300,"height":120}
\t],
\t"edges":[
\t\t{"id":"5d6e7f8091021324","fromNode":"1f2e3d4c5b6a7980","fromSide":"right","toNode":"2a3b4c5d6e7f8091","toSide":"left","label":"usa"}
\t]
}
`

const EMPTY = '{"nodes":[],"edges":[]}\n'

/** The same board with one text object more: what the person would have put on it. */
function withObject(text: string): string {
  return `${JSON.stringify({
    nodes: [{ id: 'b0a1b2c3d4e5f607', type: 'text', text, x: 0, y: 0, width: 240, height: 100 }],
    edges: [],
  })}\n`
}

/** Fails the test on any request that leaves the app's own address. */
function noOutsideRequests(app: AppFixture): string[] {
  const outside: string[] = []
  app.context.on('request', (request) => {
    const url = request.url()
    if (url.startsWith('data:') || url.startsWith('blob:')) return
    if (new URL(url).origin !== app.server.origin) outside.push(url)
  })
  return outside
}

async function createVault(page: Page, files: Record<string, string> = {}): Promise<void> {
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
  for (const [path, text] of Object.entries(files)) await writeVaultFile(page, path, text)
  if (Object.keys(files).length > 0) {
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  }
}

async function go(page: Page, hash: string): Promise<void> {
  await page.evaluate((target) => {
    location.hash = target
  }, hash)
}

function boardHash(path: string): string {
  return `#/quadros/${path.split('/').map(encodeURIComponent).join('/')}`
}

/** A board's canvas, drawn: React Flow's viewport inside the region named after the board. */
async function canvasOf(scope: Page | Locator, name: string): Promise<Locator> {
  const canvas = scope.getByRole('region', { name: `Quadro ${name}`, exact: true })
  await expect(canvas.locator('.react-flow__viewport')).toBeAttached({ timeout: 20_000 })
  return canvas
}

/** The text of a vault file now ('' when there is none), retried while a save runs. */
async function fileText(page: Page, path: string): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      const files = Object.entries(await vaultFiles(page))
      const entry = files.find(([name]) => name.normalize('NFC') === path)?.[1]
      return entry === undefined ? '' : entry.slice(entry.indexOf(' ') + 1)
    } catch (error) {
      if (attempt >= 5 || !/NotFoundError|NotReadableError/.test(String(error))) throw error
      await page.waitForTimeout(100)
    }
  }
}

/** The texts of a board file's objects ([] while it is missing or not a board). */
async function objectTexts(page: Page, path: string): Promise<string[]> {
  try {
    const board = JSON.parse(await fileText(page, path)) as { nodes: { text?: string }[] }
    return board.nodes.flatMap((node) => (node.text === undefined ? [] : [node.text]))
  } catch {
    return []
  }
}

/** Changes the open board as the canvas will (see TEST_CHANGE_EVENT in BoardScreen). */
async function changeBoard(scope: Page | Locator, text: string): Promise<void> {
  await scope.locator('.board').evaluate((element, detail) => {
    element.dispatchEvent(new CustomEvent('board-test-change', { detail }))
  }, text)
}

interface SavedNode {
  id: string
  type: string
  text?: string
  x: number
  y: number
  width: number
  height: number
  color?: string
  iztu?: { kind?: string; size?: string }
}

interface SavedBoard {
  nodes: SavedNode[]
  edges: { fromNode: string; toNode: string }[]
}

/** A board file as saved now (null while it is missing or not a board). */
async function savedBoard(page: Page, path: string): Promise<SavedBoard | null> {
  try {
    return JSON.parse(await fileText(page, path)) as SavedBoard
  } catch {
    return null
  }
}

/** Where a saved object is, by its text ('' when there is no such object). */
async function placeOf(page: Page, path: string, text: string): Promise<string> {
  const found = (await savedBoard(page, path))?.nodes.find((node) => node.text === text)
  return found === undefined ? '' : `${String(found.x)},${String(found.y)}`
}

/** The canvas the keyboard works on, inside the board's region. */
function surfaceOf(canvas: Locator, name: string): Locator {
  return canvas.getByRole('application', { name: `Quadro ${name}`, exact: true })
}

/** What the canvas said last to a screen reader. */
function said(canvas: Locator): Locator {
  return canvas.locator('[aria-live="polite"]')
}

/** The two sticky notes the canvas tests make, joined by one arrow, all in whole numbers. */
function expectTwoJoined(saved: SavedBoard | null, from: string, to: string): void {
  expect(saved?.nodes).toHaveLength(2)
  for (const node of saved?.nodes ?? []) {
    expect(node).toMatchObject({ type: 'text', color: '3', iztu: { kind: 'sticky', size: 'm' } })
    for (const value of [node.x, node.y, node.width, node.height]) {
      expect(Number.isInteger(value)).toBe(true)
    }
  }
  const id = (text: string) => saved?.nodes.find((node) => node.text === text)?.id
  expect(saved?.edges).toEqual([expect.objectContaining({ fromNode: id(from), toNode: id(to) })])
}

/** The sidebar's tree in its default view: the person's own notes. */
function tree(page: Page): Locator {
  return page.getByRole('tree', { name: 'Minhas notas' })
}

test.describe('boards', () => {
  test('makes a board from its area and from "Novo", lists it and asks nothing outside', async ({
    app,
  }) => {
    const outside = noOutsideRequests(app)
    const { page } = app
    await app.open()
    await createVault(page)

    await page.getByRole('link', { name: 'Quadros', exact: true }).click()
    await expect(page).toHaveURL(/#\/quadros$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Quadros' })).toBeVisible()
    await expect(page.getByText(/^Nenhum quadro ainda\./)).toBeVisible()

    await page.locator('.bl-head').getByRole('button', { name: 'Novo quadro' }).click()
    await expect(page).toHaveURL(/#\/quadros\/boards\/Quadro\.canvas$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Quadro' })).toBeVisible()
    const canvas = await canvasOf(page, 'Quadro')
    await expect(canvas.getByRole('status')).toHaveText('Quadro vazio')
    await expect.poll(() => fileText(page, 'boards/Quadro.canvas')).toMatch(/"nodes"/)
    expect(JSON.parse(await fileText(page, 'boards/Quadro.canvas'))).toMatchObject({
      nodes: [],
      edges: [],
    })

    // "Novo" makes one too, where the area keeps them.
    await page.getByRole('button', { name: 'Novo', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Quadro', exact: true }).click()
    await expect(page).toHaveURL(/#\/quadros\/boards\/Quadro%202\.canvas$/)
    await canvasOf(page, 'Quadro 2')

    // The list has both, with where they are. Not their order: the latest goes first, but WebKit
    // keeps a file's time in whole seconds, so two boards made within one second tie and are
    // ordered by name (board-list.ts).
    await go(page, '#/quadros')
    await expect(page.getByText('2 quadros', { exact: true })).toBeVisible()
    const rows = page.locator('.bl-row')
    await expect(rows).toHaveCount(2)
    const second = rows.filter({ has: page.getByRole('link', { name: 'Quadro 2', exact: true }) })
    await expect(second).toContainText('Quadros')
    await rows.getByRole('link', { name: 'Quadro', exact: true }).click()
    await expect(page).toHaveURL(/#\/quadros\/boards\/Quadro\.canvas$/)
    await canvasOf(page, 'Quadro')
    expect(outside).toEqual([])
  })

  test('the notes tree makes a board in a folder, shows it and opens it', async ({ app }) => {
    const { page } = app
    await app.open()
    await createVault(page, { 'notes/temas/Filas.md': 'FIFO.\n' })

    await tree(page).getByRole('treeitem', { name: 'temas', exact: true }).click({
      button: 'right',
    })
    await page.getByRole('menuitem', { name: 'Novo quadro aqui' }).click()
    await expect(page).toHaveURL(/#\/quadros\/notes\/temas\/Quadro\.canvas$/)
    await canvasOf(page, 'Quadro')
    await expect.poll(() => fileText(page, 'notes/temas/Quadro.canvas')).toMatch(/"nodes"/)

    const row = tree(page).getByRole('treeitem', { name: 'Quadro', exact: true })
    await expect(row).toBeVisible()
    await go(page, '#/')
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await row.click()
    await expect(page).toHaveURL(/#\/quadros\/notes\/temas\/Quadro\.canvas$/)
    await canvasOf(page, 'Quadro')
  })

  test('a board Obsidian wrote opens beside a note, drawn, and nothing is written', async ({
    app,
  }) => {
    const outside = noOutsideRequests(app)
    const { page } = app
    await app.open()
    await createVault(page, {
      'notes/Grafos.md': 'Vértices e arestas.\n',
      'notes/Mapa.canvas': OBSIDIAN,
    })
    const before = await vaultFiles(page)
    await go(page, '#/notes/notes/Grafos.md')
    await expect(page.getByRole('heading', { level: 1, name: 'Grafos' })).toBeVisible()

    await tree(page).getByRole('treeitem', { name: 'Mapa', exact: true }).click({
      button: 'right',
    })
    await page.getByRole('menuitem', { name: /^Abrir ao lado/ }).click()
    const right = page.getByRole('region', { name: /^Painel 2 de 2: Mapa$/ })
    const canvas = await canvasOf(right, 'Mapa')
    await expect(page.getByRole('region', { name: /^Painel 1 de 2: Grafos$/ })).toBeVisible()

    // Every object is drawn, named by what it holds; the arrow joins its two objects.
    for (const name of [
      /^Moldura Grafos$/,
      /^Busca em largura\s+Visita por níveis\.$/,
      /^Fila$/,
      /^Arquivo Grafos\.md$/,
      /^Link https:\/\/example\.com\/grafos$/,
    ]) {
      await expect(canvas.getByRole('group', { name })).toBeVisible()
    }
    await expect(canvas.locator('.react-flow__edge')).toHaveCount(1)
    await expect(canvas.locator('.react-flow__edge')).toContainText('usa')
    await expect(right.locator('.board-status')).toHaveText(/^Salvo/)

    // Escape on the canvas gives the keyboard back to the pane, at the board's title.
    await canvas.getByRole('group', { name: /^Fila$/ }).focus()
    await page.keyboard.press('Escape')
    await expect(right.getByRole('heading', { level: 1, name: 'Mapa' })).toBeFocused()

    // Opening and drawing it wrote nothing: the file is as Obsidian left it.
    await page.waitForTimeout(1500)
    expect(await vaultFiles(page)).toEqual(before)
    expect(outside).toEqual([])
  })

  test('a change is saved, and one made right before a reload is not lost', async ({ app }) => {
    const { page } = app
    await app.open()
    await createVault(page, { 'boards/Ideias.canvas': EMPTY })

    await go(page, boardHash('boards/Ideias.canvas'))
    await canvasOf(page, 'Ideias')
    await changeBoard(page, withObject('Primeira ideia'))
    await expect.poll(() => objectTexts(page, 'boards/Ideias.canvas')).toEqual(['Primeira ideia'])
    await expect(page.locator('.board-status')).toHaveText(/^Salvo/)

    // Changed and reloaded at once, before the save: the device's copy brings the change back.
    await changeBoard(page, withObject('Ideia de antes de recarregar'))
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Ideias' })).toBeVisible()
    const canvas = await canvasOf(page, 'Ideias')
    await expect(
      canvas.getByRole('group', { name: 'Ideia de antes de recarregar', exact: true }),
    ).toBeVisible()
    await expect
      .poll(() => objectTexts(page, 'boards/Ideias.canvas'), { timeout: 15_000 })
      .toEqual(['Ideia de antes de recarregar'])
  })

  test('with the mouse: makes two sticky notes, joins them, moves one and undoes it', async ({
    app,
  }) => {
    const { page } = app
    const path = 'boards/Ideias.canvas'
    await app.open()
    await createVault(page, { [path]: EMPTY })
    await go(page, boardHash(path))
    const canvas = await canvasOf(page, 'Ideias')
    const pane = canvas.locator('.react-flow__pane')
    const field = canvas.locator('textarea.bc-editor')

    // A double-click on the empty board makes a sticky note, ready to write in.
    await pane.dblclick({ position: { x: 220, y: 220 } })
    await expect(field).toBeFocused()
    await page.keyboard.type('Pilha')
    await page.keyboard.press('Escape')
    await expect(field).toHaveCount(0)
    await pane.dblclick({ position: { x: 620, y: 220 } })
    await expect(field).toBeFocused()
    await page.keyboard.type('Fila')
    await pane.click({ position: { x: 420, y: 460 } })
    await expect(field).toHaveCount(0)
    const pilha = canvas.getByRole('group', { name: 'Pilha', exact: true })
    const fila = canvas.getByRole('group', { name: 'Fila', exact: true })
    await expect(pilha).toBeVisible()
    await expect(fila).toBeVisible()

    // An arrow is drawn from a point on the side of one to the other.
    await pilha.hover()
    const point = await pilha.locator('.react-flow__handle-right').boundingBox()
    const target = await fila.boundingBox()
    if (point === null || target === null) throw new Error('not drawn')
    await page.mouse.move(point.x + point.width / 2, point.y + point.height / 2)
    await page.mouse.down()
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 12 })
    await page.mouse.up()
    await expect(canvas.locator('.react-flow__edge')).toHaveCount(1)
    await expect.poll(async () => (await savedBoard(page, path))?.edges.length).toBe(1)

    // Moved by dragging, then the move is undone.
    const before = await placeOf(page, path, 'Fila')
    expect(before).not.toBe('')
    await fila.hover()
    await page.mouse.down()
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2 + 160, {
      steps: 12,
    })
    await page.mouse.up()
    await expect.poll(() => placeOf(page, path, 'Fila')).not.toBe(before)
    await pressShortcut(page, 'Mod+Z')
    await expect(said(canvas)).toHaveText('Desfeito.')
    await expect.poll(() => placeOf(page, path, 'Fila')).toBe(before)

    await page.reload()
    const again = await canvasOf(page, 'Ideias')
    await expect(again.getByRole('group', { name: 'Pilha', exact: true })).toBeVisible()
    await expect(again.getByRole('group', { name: 'Fila', exact: true })).toBeVisible()
    await expect(again.locator('.react-flow__edge')).toHaveCount(1)
    const saved = await savedBoard(page, path)
    expectTwoJoined(saved, 'Pilha', 'Fila')
    expect(await placeOf(page, path, 'Fila')).toBe(before)
  })

  test('with the keyboard alone: the same, from Tab to the file', async ({ app, browserName }) => {
    const { page } = app
    const path = 'boards/Ideias.canvas'
    await app.open()
    await createVault(page, { [path]: EMPTY })
    await go(page, boardHash(path))
    const canvas = await canvasOf(page, 'Ideias')
    const surface = surfaceOf(canvas, 'Ideias')
    const field = canvas.locator('textarea.bc-editor')

    // Tab reaches the canvas (Safari moves to buttons only with Option+Tab).
    const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
    for (let press = 0; press < 30; press++) {
      if (await surface.evaluate((element) => element === document.activeElement)) break
      await page.keyboard.press(tab)
    }
    await expect(surface).toBeFocused()

    // N makes a sticky note in the middle of the view; Escape ends the writing and keeps it chosen.
    await page.keyboard.press('n')
    await expect(field).toBeFocused()
    await page.keyboard.type('Pilha')
    await page.keyboard.press('Escape')
    await expect(field).toHaveCount(0)
    const pilha = canvas.getByRole('group', { name: 'Pilha', exact: true })
    await expect(pilha).toBeFocused()
    await page.keyboard.press('n')
    await expect(field).toBeFocused()
    await page.keyboard.type('Fila')
    await page.keyboard.press('Escape')
    const fila = canvas.getByRole('group', { name: 'Fila', exact: true })
    await expect(fila).toBeFocused()

    // L starts an arrow from the chosen one, Shift+Tab goes to the other and Enter joins them.
    await page.keyboard.press('l')
    await expect(said(canvas)).toHaveText(/^Ligar “Fila”/)
    await page.keyboard.press('Shift+Tab')
    await expect(pilha).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(said(canvas)).toHaveText('Seta criada de “Fila” para “Pilha”.')
    await expect(canvas.locator('.react-flow__edge')).toHaveCount(1)
    await expect.poll(async () => (await savedBoard(page, path))?.edges.length).toBe(1)

    // From the arrow back to Fila; Shift and the arrow keys move it 40 at a time; undo puts it back.
    await page.keyboard.press('Shift+Tab')
    await expect(fila).toBeFocused()
    await expect.poll(() => placeOf(page, path, 'Fila')).not.toBe('')
    const before = await placeOf(page, path, 'Fila')
    const [x, y] = before.split(',').map(Number)
    for (let press = 0; press < 4; press++) await page.keyboard.press('Shift+ArrowRight')
    await page.keyboard.press('ArrowDown')
    await expect
      .poll(() => placeOf(page, path, 'Fila'))
      .toBe(`${String((x ?? 0) + 160)},${String((y ?? 0) + 8)}`)
    await pressShortcut(page, 'Mod+Z')
    await expect(said(canvas)).toHaveText('Desfeito.')
    await expect.poll(() => placeOf(page, path, 'Fila')).toBe(before)
    await expect(fila).toBeFocused()

    await page.reload()
    const again = await canvasOf(page, 'Ideias')
    await expect(again.getByRole('group', { name: 'Fila', exact: true })).toBeVisible()
    await expect(again.locator('.react-flow__edge')).toHaveCount(1)
    expectTwoJoined(await savedBoard(page, path), 'Fila', 'Pilha')
    expect(await placeOf(page, path, 'Fila')).toBe(before)
  })
})
