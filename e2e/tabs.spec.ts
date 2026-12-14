import type { Locator, Page } from '@playwright/test'
import { expect, openVaultId, readDeviceValue, test, writeVaultFile } from './app/fixtures'

// The panes' tabs as a browser's (M2), in the built app on real browser storage: a note's tab stays
// above another area until it is closed by hand and leads back to the note; tabs close by their ×,
// their menu's four ways, the middle button and the palette, in the pane clicked last; and they
// come back after a reload, with the area each pane showed.

const greeting = /^Bo(m dia|a tarde|a noite)\./

async function press(page: Page, shortcut: string): Promise<void> {
  const announced = await page.locator('.app-search').getAttribute('aria-keyshortcuts')
  const mod = announced?.startsWith('Meta') === true ? 'Meta' : 'Control'
  await page.keyboard.press(shortcut.replace('Mod', mod))
}

/** Creates a vault with these notes (written behind the app's back) and reloads. */
async function vaultWith(page: Page, names: readonly string[]): Promise<void> {
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
  for (const name of names) await writeVaultFile(page, `notes/${name}.md`, `${name}.\n`)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

async function go(page: Page, hash: string): Promise<void> {
  await page.evaluate((target) => {
    location.hash = target
  }, hash)
}

async function openNote(page: Page, name: string): Promise<void> {
  await go(page, `#/notes/notes/${encodeURIComponent(name)}.md`)
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true')
}

function tab(scope: Page | Locator, name: string): Locator {
  return scope.getByRole('tab', { name, exact: true })
}

function tabs(scope: Page | Locator): Locator {
  return scope.getByRole('tab')
}

function pane(page: Page, index: number, count: number): Locator {
  return page.getByRole('region', {
    name: new RegExp(`^Painel ${String(index)} de ${String(count)}:`),
  })
}

/** Runs a palette command by its title. */
async function command(page: Page, title: string): Promise<void> {
  await press(page, 'Mod+k')
  const palette = page.getByRole('dialog', { name: 'Paleta de comandos' })
  await expect(palette).toBeVisible()
  await page.keyboard.type(`>${title}`)
  await palette.getByRole('option', { name: title, exact: true }).click()
  await expect(palette).toBeHidden()
}

async function roadmaps(page: Page): Promise<void> {
  await page.getByRole('navigation').getByRole('link', { name: 'Roadmaps' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Roadmaps' })).toBeVisible()
}

test.describe('tabs as a browser’s (M2)', () => {
  test('a note’s tab stays over another area and leads back to the note', async ({ app }) => {
    const { page } = app
    await app.open()
    await vaultWith(page, ['Grafos'])
    await openNote(page, 'Grafos')

    await roadmaps(page)
    await expect(tab(page, 'Grafos')).toBeVisible()
    await expect(tab(page, 'Grafos')).toHaveAttribute('aria-selected', 'false')

    await tab(page, 'Grafos').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Grafos' })).toBeVisible()
    await expect(tab(page, 'Grafos')).toHaveAttribute('aria-selected', 'true')
    await expect(page).toHaveURL(/#\/notes\/notes\/Grafos\.md$/)
  })

  test('close by the ×, by the menu’s four ways and by the keyboard', async ({ app }) => {
    const { page } = app
    await app.open()
    const names = ['A', 'B', 'C', 'D', 'E', 'F']
    await vaultWith(page, names)
    for (const name of names) await openNote(page, name)

    await page.getByTitle('Fechar F').click()
    await expect(tabs(page)).toHaveText(['A', 'B', 'C', 'D', 'E'])
    await expect(page.getByRole('heading', { level: 1, name: 'E' })).toBeVisible()

    await tab(page, 'D').click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Fechar Delete' }).click()
    await expect(tabs(page)).toHaveText(['A', 'B', 'C', 'E'])

    await tab(page, 'B').click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Fechar as da direita' }).click()
    await expect(tabs(page)).toHaveText(['A', 'B'])
    await expect(page.getByRole('heading', { level: 1, name: 'B' })).toBeVisible()

    await tab(page, 'A').click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Fechar as outras' }).click()
    await expect(tabs(page)).toHaveText(['A'])
    await expect(page.getByRole('heading', { level: 1, name: 'A' })).toBeVisible()

    // The same menu by the keyboard: Shift+F10 on the tab.
    await tab(page, 'A').focus()
    await page.keyboard.press('Shift+F10')
    await expect(page.getByRole('menu', { name: 'A' })).toBeVisible()
    await page.getByRole('menuitem', { name: 'Fechar todas' }).click()
    await expect(tabs(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: 'Notas' })).toBeVisible()

    // Delete on a tab, over another area: the area stays.
    await openNote(page, 'C')
    await roadmaps(page)
    await tab(page, 'C').focus()
    await page.keyboard.press('Delete')
    await expect(tabs(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: 'Roadmaps' })).toBeVisible()
  })

  test('the middle button closes the tab under the pointer and opens nothing', async ({ app }) => {
    const { page } = app
    await app.open()
    await vaultWith(page, ['A', 'B'])
    await openNote(page, 'A')
    await openNote(page, 'B')

    const pages = page.context().pages().length
    await tab(page, 'A').click({ button: 'middle' })

    await expect(tabs(page)).toHaveText(['B'])
    await expect(page.getByRole('heading', { level: 1, name: 'B' })).toBeVisible()
    await expect(page).toHaveURL(/#\/notes\/notes\/B\.md$/)
    expect(page.context().pages()).toHaveLength(pages)
  })

  test('the tabs, the selected one and the area shown come back after a reload', async ({
    app,
  }) => {
    const { page } = app
    await app.open()
    await vaultWith(page, ['Grafos', 'Heaps'])
    await openNote(page, 'Grafos')
    await openNote(page, 'Heaps')
    const kept = `note-tabs:${await openVaultId(page)}`
    await expect
      .poll(async () => {
        const stored = (await readDeviceValue(page, kept)) as
          { groups?: Record<string, { tabs?: string[] }> } | undefined
        return stored?.groups?.['p1']?.tabs
      })
      .toEqual(['notes/Grafos.md', 'notes/Heaps.md'])

    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Heaps' })).toBeVisible()
    await expect(tabs(page)).toHaveText(['Grafos', 'Heaps'])
    await expect(tab(page, 'Heaps')).toHaveAttribute('aria-selected', 'true')

    await roadmaps(page)
    await expect
      .poll(async () => {
        const stored = (await readDeviceValue(page, `pane-layout:${await openVaultId(page)}`)) as
          { panes?: { route?: string }[] } | undefined
        return stored?.panes?.[0]?.route
      })
      .toBe('#/tracks')
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Roadmaps' })).toBeVisible()
    await expect(tabs(page)).toHaveText(['Grafos', 'Heaps'])
    await expect(tab(page, 'Grafos')).toHaveAttribute('aria-selected', 'false')
    await expect(tab(page, 'Heaps')).toHaveAttribute('aria-selected', 'false')

    await tab(page, 'Grafos').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Grafos' })).toBeVisible()
  })

  test('with two panes, the palette closes in the pane clicked last', async ({ app }) => {
    const { page } = app
    await app.open()
    await vaultWith(page, ['Grafos', 'Heaps', 'Filas'])
    await openNote(page, 'Grafos')
    await openNote(page, 'Filas')
    // Heaps beside, from the palette.
    await press(page, 'Mod+k')
    const palette = page.getByRole('dialog', { name: 'Paleta de comandos' })
    await page.keyboard.type('Heaps')
    await expect(palette.getByRole('option', { name: /^Heaps/ }).first()).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await page.keyboard.press('Shift+Enter')
    await expect(palette).toBeHidden()
    const left = pane(page, 1, 2)
    const right = pane(page, 2, 2)
    await expect(tab(right, 'Heaps')).toHaveAttribute('aria-selected', 'true')

    // The left pane is clicked last: the palette's "Fechar aba" closes its tab, not the right's.
    await left.getByRole('heading', { level: 1, name: 'Filas' }).click()
    await expect(left).toHaveAttribute('data-focused', '')
    await command(page, 'Fechar aba')
    await expect(tabs(left)).toHaveText(['Grafos'])
    await expect(left.getByRole('heading', { level: 1, name: 'Grafos' })).toBeVisible()
    await expect(tabs(right)).toHaveText(['Heaps'])

    await right.getByRole('heading', { level: 1, name: 'Heaps' }).click()
    await expect(right).toHaveAttribute('data-focused', '')
    await command(page, 'Fechar todas as abas')
    await expect(tabs(right)).toHaveCount(0)
    await expect(tabs(left)).toHaveText(['Grafos'])
  })
})
