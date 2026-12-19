import type { Locator, Page } from '@playwright/test'
import { expect, test, writeVaultFile, type AppFixture } from './app/fixtures'

// The menu bar, a choice in Aparência: the areas across the top, each a place and a menu of what
// it holds (Notas → a folder → a folder inside it, every level a page), reached by mouse and by
// keyboard alone; the sidebar shown only in Notas; switching keeps panes and tabs. (Its deepest
// menu was Cursos' until Fontes took that place: Cursos' own menu stays in its code, not in the app.)

const greeting = /^Bo(m dia|a tarde|a noite)\./

const files: Record<string, string> = {
  'notes/Grafos.md': 'Vértices e arestas.\n',
  'notes/Heaps.md': 'Um heap binário.\n',
  'notes/estruturas/Pilhas.md': 'Último a entrar.\n',
  'notes/estruturas/arvores/AVL.md': 'Balanceada.\n',
  'notes/estruturas/filas/Deque.md': 'Duas pontas.\n',
  'notes/estruturas/hash/Tabela.md': 'Chaves e baldes.\n',
  'notes/linguagens/Python.md': 'Indentação.\n',
  'notes/redes/TCP.md': 'Três vias.\n',
}

async function vaultWithNotes(app: AppFixture): Promise<Page> {
  const { page } = app
  await app.open()
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
  for (const [path, text] of Object.entries(files)) await writeVaultFile(page, path, text)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  return page
}

async function go(page: Page, hash: string): Promise<void> {
  await page.evaluate((target) => {
    location.hash = target
  }, hash)
}

/** Runs a palette command by its title, with the modifier the app announces. */
async function command(page: Page, title: string): Promise<void> {
  const announced = await page.locator('.app-search').getAttribute('aria-keyshortcuts')
  await page.keyboard.press(`${announced?.startsWith('Meta') === true ? 'Meta' : 'Control'}+k`)
  const palette = page.getByRole('dialog', { name: 'Paleta de comandos' })
  await expect(palette).toBeVisible()
  await page.keyboard.type(`>${title}`)
  await expect(palette.getByRole('option', { name: title, exact: true })).toBeVisible()
  await palette.getByRole('option', { name: title, exact: true }).click()
  await expect(palette).toBeHidden()
}

async function chooseMenuBar(page: Page): Promise<Locator> {
  await go(page, '#/configuracoes/aparencia')
  await page
    .getByRole('radiogroup', { name: 'Navegação' })
    .getByRole('radio', { name: /^Barra de menus/ })
    .click()
  const bar = page.getByRole('menubar', { name: 'Áreas' })
  await expect(bar).toBeVisible()
  return bar
}

function top(page: Page, name: string | RegExp): Locator {
  return page.getByRole('menubar', { name: 'Áreas' }).getByRole('menuitem', { name })
}

/** A menu item by the start of its name ("Backend, 4" is "Backend"). */
function entry(page: Page, start: string): Locator {
  return page
    .getByRole('menu')
    .getByRole('menuitem', { name: new RegExp(`^${start}(,|$)`) })
    .first()
}

/** Opens Notas → estruturas by hovering, as a person with a mouse would. */
async function hoverToStructures(page: Page): Promise<void> {
  await top(page, 'Notas').hover()
  await expect(entry(page, 'estruturas')).toBeVisible()
  await entry(page, 'estruturas').hover()
  await expect(entry(page, 'arvores')).toBeVisible()
}

test.describe('the menu bar', () => {
  test('is chosen in Aparência, kept on reload, and the sidebar is only in Notas', async ({
    app,
  }) => {
    const page = await vaultWithNotes(app)
    await expect(page.getByRole('menubar')).toHaveCount(0)
    await chooseMenuBar(page)
    await expect(
      page
        .getByRole('radiogroup', { name: 'Navegação' })
        .getByRole('radio', { name: /^Barra de menus/ }),
    ).toBeChecked()

    await page.reload()
    await expect(page.getByRole('menubar', { name: 'Áreas' })).toBeVisible()
    // Elsewhere the sheet has the whole width: no destinations at the side, no tree.
    await go(page, '#/')
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Principal' })).toBeHidden()
    await expect(page.getByRole('tree', { name: 'Minhas notas' })).toBeHidden()
    await expect(page.getByRole('button', { name: 'Recolher barra lateral' })).toBeHidden()

    // In Notas the sidebar is back, holding only "Minhas notas"; its toggle works there.
    await top(page, 'Notas').click()
    const tree = page.getByRole('tree', { name: 'Minhas notas' })
    await expect(tree).toBeVisible()
    await expect(page.getByRole('link', { name: 'Início' })).toBeHidden()
    await page.getByRole('button', { name: 'Recolher barra lateral' }).click()
    await expect(tree).toBeHidden()
    await page.getByRole('button', { name: 'Mostrar barra lateral' }).click()
    await expect(tree).toBeVisible()
  })

  test('every level of Notas → a folder → a folder inside it is a page', async ({ app }) => {
    const page = await vaultWithNotes(app)
    await chooseMenuBar(page)
    const tree = page.getByRole('tree', { name: 'Minhas notas' })

    await hoverToStructures(page)
    await entry(page, 'arvores').click()
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect(tree.getByRole('treeitem', { name: /^AVL/ })).toBeVisible()

    await hoverToStructures(page)
    await entry(page, 'estruturas').click()
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect(tree.getByRole('treeitem', { name: /^Pilhas/ })).toBeVisible()

    await top(page, 'Notas').click()
    await expect(tree).toBeVisible()
    await expect(top(page, 'Notas')).toHaveAttribute('aria-current', 'page')
  })

  test('a diagonal move toward a submenu keeps it open', async ({ app }) => {
    const page = await vaultWithNotes(app)
    await chooseMenuBar(page)
    await hoverToStructures(page)
    const structures = entry(page, 'estruturas')
    const hash = entry(page, 'hash')
    await expect(hash).toBeVisible()

    // From estruturas down-right to the submenu's last item, across linguagens and redes.
    const from = await structures.boundingBox()
    const to = await hash.boundingBox()
    if (from === null || to === null) throw new Error('no boxes')
    await page.mouse.move(from.x + from.width - 12, from.y + from.height / 2)
    await page.mouse.move(to.x + 16, to.y + to.height / 2, { steps: 8 })
    await expect(hash).toBeVisible()
    await expect(hash).toBeFocused()
    await hash.click()
    await expect(
      page.getByRole('tree', { name: 'Minhas notas' }).getByRole('treeitem', { name: /^Tabela/ }),
    ).toBeVisible()
  })

  test('works from the keyboard alone', async ({ app }) => {
    const page = await vaultWithNotes(app)
    await chooseMenuBar(page)
    await go(page, '#/')
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeFocused()

    // Tab reaches the bar; arrows move between the areas, Home and End go to the ends.
    await top(page, 'Início').focus()
    await page.keyboard.press('End')
    await expect(
      page.getByRole('menubar', { name: 'Áreas' }).getByRole('menuitem').last(),
    ).toBeFocused()
    await page.keyboard.press('Home')
    await expect(top(page, 'Início')).toBeFocused()
    for (const name of ['Tarefas', 'Revisão', 'Notas']) {
      await page.keyboard.press('ArrowRight')
      await expect(top(page, new RegExp(`^${name}`))).toBeFocused()
    }

    // Down opens the menu on its first item; Right opens a submenu; Esc closes one level.
    await page.keyboard.press('ArrowDown')
    await expect(entry(page, 'estruturas')).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(entry(page, 'arvores')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(entry(page, 'estruturas')).toBeFocused()
    await expect(entry(page, 'arvores')).toBeHidden()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect(top(page, 'Notas')).toBeFocused()

    // Enter on an item of a submenu goes to its page; on a top item, to its area.
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowDown')
    await expect(entry(page, 'filas')).toBeFocused()
    await page.keyboard.press('Enter')
    const tree = page.getByRole('tree', { name: 'Minhas notas' })
    await expect(tree.getByRole('treeitem', { name: /^Deque/ })).toBeVisible()
    await expect(page.getByRole('menu')).toHaveCount(0)

    await go(page, '#/')
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await top(page, 'Revisão').focus()
    await page.keyboard.press('ArrowRight')
    await expect(top(page, 'Notas')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(tree).toBeVisible()
    await expect(top(page, 'Notas')).toHaveAttribute('aria-current', 'page')
  })

  test('a folder of Notas opens in the tree, and switching back keeps panes and tabs', async ({
    app,
  }) => {
    const page = await vaultWithNotes(app)
    await go(page, '#/notes/notes/Grafos.md')
    await expect(page.getByRole('tab', { name: /^Grafos/ })).toBeVisible()
    await go(page, '#/notes/notes/Heaps.md')
    await expect(page.getByRole('tab', { name: /^Heaps/ })).toBeVisible()
    await command(page, 'Novo painel')
    await expect(page.getByRole('region', { name: /^Painel \d de 2:/ })).toHaveCount(2)

    await command(page, 'Usar barra de menus')
    await expect(page.getByRole('menubar', { name: 'Áreas' })).toBeVisible()
    await expect(page.getByRole('region', { name: /^Painel \d de 2:/ })).toHaveCount(2)
    await expect(page.getByRole('tab', { name: /^Grafos/ })).toBeVisible()
    await expect(page.getByRole('tab', { name: /^Heaps/ })).toBeVisible()

    // Notas → estruturas → arvores: the notes area, the folder open in the tree.
    await top(page, 'Notas').hover()
    await entry(page, 'estruturas').hover()
    await entry(page, 'arvores').click()
    const tree = page.getByRole('tree', { name: 'Minhas notas' })
    await expect(tree.getByRole('treeitem', { name: /^AVL/ })).toBeVisible()

    await command(page, 'Usar barra lateral')
    await expect(page.getByRole('menubar')).toHaveCount(0)
    await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
    await expect(page.getByRole('region', { name: /^Painel \d de 2:/ })).toHaveCount(2)
    await expect(page.getByRole('tab', { name: /^Grafos/ })).toBeVisible()
    await expect(page.getByRole('tab', { name: /^Heaps/ })).toBeVisible()
    await expect(tree.getByRole('treeitem', { name: /^AVL/ })).toBeVisible()
  })
})

test.describe('a device that never chose', () => {
  test.use({ device: { guides: 'off' } })

  test('opens with the menu bar and follows the system with Dobra', async ({ app }) => {
    const { page } = app
    await page.emulateMedia({ colorScheme: 'dark' })
    await app.open()
    const root = page.locator('html')
    await expect(root).toHaveAttribute('data-theme', 'dobra-noturna')
    await page.emulateMedia({ colorScheme: 'light' })
    await expect(root).toHaveAttribute('data-theme', 'dobra')
    await page.reload()
    await expect(root).toHaveAttribute('data-theme', 'dobra')
    await page.getByRole('button', { name: 'Começar' }).click()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await expect(page.getByRole('menubar', { name: 'Áreas' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Principal' })).toBeHidden()

    await go(page, '#/configuracoes/aparencia')
    const sidebar = page
      .getByRole('radiogroup', { name: 'Navegação' })
      .getByRole('radio', { name: /^Barra lateral/ })
    await sidebar.click()
    await expect(page.getByRole('menubar')).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
  })
})
