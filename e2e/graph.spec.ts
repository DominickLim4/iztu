import type { Locator, Page } from '@playwright/test'
import {
  expect,
  openVaultId,
  readDeviceValue,
  test,
  writeVaultFile,
  type AppFixture,
} from './app/fixtures'

// Grafo in the built app: the whole graph from the sidebar, its filters (folder, tag, how far
// around, loose notes), the list beside the drawing, a click on a note that chooses it and its card
// that opens it, a double click that opens it, the keyboard on the drawing, a note's own graph
// from the button in its header, and the places kept on the device so that opening the graph again
// draws it where it was, without laying it out again.

const greeting = /^Bo(m dia|a tarde|a noite)\./

// Árvore links to Busca and Fila, Pilha links to Árvore, Fila to Fundo (two links from Árvore);
// Solta has no link. Isolada is the only note with #sozinha.
const FILES: Record<string, string> = {
  'notes/Arvore.md': '---\ntags: [estruturas]\n---\nLiga [[Busca]] e [[Fila]].\n',
  'notes/Busca.md': 'Busca em largura.\n',
  'notes/Fila.md': 'Fila leva ao [[Fundo]].\n',
  'notes/Pilha.md': 'Pilha volta para [[Arvore]].\n',
  'notes/Fundo.md': 'O fundo.\n',
  'outros/Solta.md': 'Sem ligações.\n',
  'outros/Isolada.md': '---\ntags: [sozinha]\n---\nSó ela.\n',
}

async function createVault(app: AppFixture): Promise<void> {
  const { page } = app
  await app.open()
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
  for (const [path, text] of Object.entries(FILES)) await writeVaultFile(page, path, text)
  await app.open()
}

function stage(page: Page): Locator {
  return page.locator('.gr-stage')
}

async function settled(page: Page): Promise<void> {
  await expect(stage(page)).toHaveAttribute('data-phase', 'settled', { timeout: 20_000 })
}

async function openFilters(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: /^Filtros/u }).click()
  const filters = page.getByRole('dialog', { name: 'Filtros do grafo' })
  await expect(filters).toBeVisible()
  return filters
}

test.describe('grafo', () => {
  test('the whole graph: filters, the list, the card of a note clicked and the keyboard open a note', async ({
    app,
    browserName,
  }) => {
    test.setTimeout(90_000)
    const { page } = app
    await createVault(app)

    await page.getByRole('link', { name: 'Grafo', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Grafo' })).toBeVisible()
    await expect(page.getByText('7 notas e 4 ligações, 2 soltas')).toBeVisible()
    await settled(page)
    const canvas = page.getByRole('application', { name: 'Grafo das notas' })
    await expect(canvas).toBeVisible()

    // ---- filters --------------------------------------------------------------------------------
    let filters = await openFilters(page)
    await filters.getByRole('combobox', { name: 'Pasta' }).selectOption('notes')
    await expect(page.getByText('5 notas e 4 ligações')).toBeVisible()
    await filters.getByRole('combobox', { name: 'Pasta' }).selectOption('')
    await filters.getByRole('switch', { name: 'Notas soltas' }).click()
    await expect(page.getByText('5 notas e 4 ligações')).toBeVisible()
    await filters.getByRole('switch', { name: 'Notas soltas' }).click()
    await filters.getByRole('combobox', { name: 'Etiqueta' }).selectOption('estruturas')
    // Árvore and what is one link from it: Busca, Fila and Pilha.
    await expect(page.getByText('4 notas e 3 ligações')).toBeVisible()
    await filters.getByRole('combobox', { name: 'Vizinhas até' }).selectOption('2')
    await expect(page.getByText('5 notas e 4 ligações')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(filters).toBeHidden()

    // ---- the search highlights; the list shows what it finds ------------------------------------
    await page.getByRole('searchbox', { name: 'Destacar notas' }).fill('fila')
    await expect(page.getByText('1 nota destacada')).toBeVisible()
    await page.getByRole('radio', { name: 'Lista' }).click()
    const list = page.getByRole('region', { name: 'Notas e ligações' })
    await expect(list.getByRole('link', { name: 'Fila', exact: true })).toBeVisible()
    await expect(list.getByRole('link', { name: 'Busca', exact: true })).toHaveCount(0)
    await page.getByRole('searchbox', { name: 'Destacar notas' }).fill('')
    await list.getByText('3 ligações de Arvore').click()
    await expect(list.getByRole('link', { name: 'Pilha', exact: true })).toHaveCount(2)
    await page.getByRole('radio', { name: 'Grafo' }).click()
    await settled(page)

    // ---- the keyboard: Tab reaches the drawing on the note with most links, Enter opens it ------
    await page.getByRole('radio', { name: 'Grafo' }).focus()
    // WebKit on macOS, as Safari, moves Tab between text fields only; Option+Tab goes everywhere.
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
    await expect(canvas).toBeFocused()
    await expect(page.getByText(/^Arvore, 3 ligações: /u)).toBeAttached()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { level: 1, name: 'Arvore' })).toBeVisible()

    // ---- a click on a note chooses it, and its card opens it: one note alone is in the middle -----
    await page.getByRole('link', { name: 'Grafo', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Grafo' })).toBeVisible()
    filters = await openFilters(page)
    await filters.getByRole('combobox', { name: 'Etiqueta' }).selectOption('sozinha')
    await filters.getByRole('combobox', { name: 'Vizinhas até' }).selectOption('0')
    await page.keyboard.press('Escape')
    await expect(page.getByText(/^1 nota e 0 ligações/u)).toBeVisible()
    await settled(page)
    const box = await canvas.boundingBox()
    if (box === null) throw new Error('no canvas')
    await canvas.click({ position: { x: box.width / 2, y: box.height / 2 } })
    const card = page.getByRole('region', { name: 'Isolada' })
    await expect(card).toBeVisible()
    await expect(card).toContainText('#sozinha')
    await expect(card).toContainText('Só ela.')
    await card.getByRole('button', { name: 'Abrir nota' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Isolada' })).toBeVisible()

    // ---- a double click at a person's pace opens the note, though the first click moved it ------
    await page.getByRole('link', { name: 'Grafo', exact: true }).click()
    filters = await openFilters(page)
    await filters.getByRole('combobox', { name: 'Etiqueta' }).selectOption('sozinha')
    await filters.getByRole('combobox', { name: 'Vizinhas até' }).selectOption('0')
    await page.keyboard.press('Escape')
    await expect(page.getByText(/^1 nota e 0 ligações/u)).toBeVisible()
    await settled(page)
    const again = await canvas.boundingBox()
    if (again === null) throw new Error('no canvas')
    const middle = { x: again.x + again.width / 2, y: again.y + again.height / 2 }
    await page.mouse.click(middle.x, middle.y)
    await expect(page.getByRole('region', { name: 'Isolada' })).toBeVisible()
    await page.waitForTimeout(150)
    await page.mouse.down({ clickCount: 2 })
    await page.mouse.up({ clickCount: 2 })
    await expect(page.getByRole('heading', { level: 1, name: 'Isolada' })).toBeVisible()
  })

  test('a note’s own graph from its header, two links away, and the places kept on reload', async ({
    app,
  }) => {
    test.setTimeout(90_000)
    const { page } = app
    await createVault(app)

    await page.goto(`${app.server.url}#/notes/notes/Arvore.md`)
    await expect(page.getByRole('heading', { level: 1, name: 'Arvore' })).toBeVisible()
    await page.getByRole('link', { name: 'Ver o grafo desta nota' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Grafo de Arvore' })).toBeVisible()
    await expect(page.getByText('4 notas e 3 ligações')).toBeVisible()
    await settled(page)
    await expect(page.getByRole('application', { name: 'Grafo de Arvore' })).toBeVisible()
    const filters = await openFilters(page)
    await filters.getByRole('radio', { name: 'Vizinhas das vizinhas' }).click()
    await expect(page.getByText('5 notas e 4 ligações')).toBeVisible()
    await expect(page).toHaveURL(/#\/grafo\/nota\/notes\/Arvore\.md\?profundidade=2$/u)
    await page.keyboard.press('Escape')

    // ---- the whole graph's places stay on the device, and come back as they were ---------------
    await page.goto(`${app.server.url}#/grafo`)
    await expect(page.getByRole('heading', { level: 1, name: 'Grafo' })).toBeVisible()
    await settled(page)
    const key = `graph-layout:${await openVaultId(page)}`
    await expect.poll(() => readDeviceValue(page, key), { timeout: 10_000 }).toBeTruthy()
    const kept = await readDeviceValue(page, key)
    // The places are kept on the sphere: x, y and z of each note.
    expect(Object.keys(kept as object).sort()).toEqual(['paths', 'xyz'])

    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Grafo' })).toBeVisible()
    await settled(page)
    await expect(stage(page)).toHaveAttribute('data-kept', '')
    // Nothing was laid out again: what is kept after the reload is what was kept before it.
    await page.waitForTimeout(600)
    expect(await readDeviceValue(page, key)).toEqual(kept)
  })
})
