import type { Page } from '@playwright/test'
import { DEVICE_DEFAULTS, expect, readDeviceValue, test, writeVaultFile } from './app/fixtures'
import { pressShortcut } from './app/keys'

// Enxuto in the built app: the icon just before the gear shows the navigation by its icons alone
// (the sidebar a narrow column, the menu bar without names nor rules) and the device keeps it after
// a reload; the palette turns it off. The sidebar's areas open their subpages beside them, by the
// pointer and by the keyboard. Configurações is the gear in the top bar's corner, after Ajuda.

const greeting = /^Bo(m dia|a tarde|a noite)\./

async function start(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
  await writeVaultFile(page, 'notes/Grafos/Busca em largura.md', 'Uma fila guarda a fronteira.\n')
  await writeVaultFile(page, 'notes/Árvores.md', 'Raiz e folhas.\n')
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
}

const sidebar = (page: Page) => page.locator('.app-sidebar')
const slim = (page: Page) => page.getByRole('button', { name: 'Enxuto' })
const width = async (page: Page) => (await sidebar(page).boundingBox())?.width ?? 0

test.describe('Enxuto, with the sidebar', () => {
  test('keeps the icons alone after a reload, and the palette turns it off', async ({ app }) => {
    const { page } = app
    await app.open()
    await start(page)
    const nav = page.getByRole('navigation', { name: 'Principal' })
    await expect(nav.getByRole('link', { name: 'Problemas' })).toBeVisible()
    expect(await width(page)).toBeGreaterThan(200)
    // An icon with no name on screen, just before the gear.
    await expect(slim(page)).toHaveText('')
    const gear = page.getByRole('banner').getByRole('link', { name: 'Configurações' })
    await expect(page.locator('.app-slim-toggle + .app-settings-link')).toHaveCount(1)
    await expect(gear).toBeVisible()

    await slim(page).click()
    await expect(slim(page)).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => width(page)).toBeLessThanOrEqual(60)
    await expect(nav.locator('.app-nav-group-label').first()).toBeHidden()
    // Each icon keeps its name.
    await expect(nav.getByRole('link', { name: 'Problemas' })).toBeVisible()
    await expect.poll(() => readDeviceValue(page, 'nav-slim')).toBe(true)

    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await expect(slim(page)).toHaveAttribute('aria-pressed', 'true')
    expect(await width(page)).toBeLessThanOrEqual(60)

    await pressShortcut(page, 'Mod+K')
    const palette = page.getByRole('dialog', { name: 'Paleta de comandos' })
    await page.keyboard.type('interface enxuta')
    await expect(
      palette.getByRole('option', { name: /Interface enxuta: desligar/u }).first(),
    ).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('Enter')
    await expect(slim(page)).toHaveAttribute('aria-pressed', 'false')
    await expect.poll(() => width(page)).toBeGreaterThan(200)
  })

  test('opens an area’s subpages beside it, by the pointer and by the keyboard', async ({
    app,
  }) => {
    const { page } = app
    await app.open()
    await start(page)
    const nav = page.getByRole('navigation', { name: 'Principal' })
    const notes = nav.getByRole('link', { name: 'Notas' })
    await notes.hover()
    const menu = page.getByRole('menu', { name: 'Notas' })
    await expect(menu).toBeVisible()
    await expect(notes).toHaveAttribute('aria-expanded', 'true')
    await menu.getByRole('menuitem', { name: 'Grafos' }).click()
    await expect(menu).toBeHidden()
    await expect(page).toHaveURL(/#\/notes/u)
    await expect(page.getByRole('treeitem', { name: /Busca em largura/u })).toBeVisible()

    // From the keyboard: Right opens it, the arrows move, Esc closes it back on the area.
    const tasks = nav.getByRole('link', { name: /^Tarefas/u })
    await tasks.focus()
    await page.keyboard.press('ArrowRight')
    const beside = page.getByRole('menu', { name: 'Tarefas' })
    await expect(beside).toBeVisible()
    await expect(beside.getByRole('menuitem').first()).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Escape')
    await expect(beside).toBeHidden()
    await expect(tasks).toBeFocused()

    // With Enxuto the menu starts with the area's name.
    await slim(page).click()
    await expect.poll(() => width(page)).toBeLessThan(300)
    await page.getByRole('main').hover()
    await notes.hover()
    await expect(menu).toBeVisible()
    await expect(menu.locator('[data-title]')).toHaveText('Notas')
  })

  test('moves an area by dragging its icon, with no menu opening on the way', async ({ app }) => {
    const { page } = app
    await app.open()
    await start(page)
    await slim(page).click()
    await expect.poll(() => width(page)).toBeLessThanOrEqual(60)
    const nav = page.getByRole('navigation', { name: 'Principal' })
    const link = (name: string) => nav.getByRole('link', { name, exact: true })
    const order = () =>
      nav
        .locator('.app-nav-destinations [data-area]')
        .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-area')))
    const before = await order()
    expect(before.indexOf('problems')).toBeGreaterThan(before.indexOf('notes'))

    const from = await link('Problemas').boundingBox()
    const to = await link('Notas').boundingBox()
    if (from === null || to === null) throw new Error('not on screen')
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(to.x + to.width / 2, to.y + 2, { steps: 12 })
    await expect(page.locator('.app-nav-drag-line')).toBeVisible()
    // Held over Notas, past the time a rest would open its menu: none opens while dragging.
    await page.waitForTimeout(500)
    await expect(page.getByRole('menu')).toHaveCount(0)
    await page.mouse.up()
    await expect(page.locator('.app-nav-drag-line')).toHaveCount(0)
    await expect
      .poll(async () => {
        const after = await order()
        return after.indexOf('problems') === after.indexOf('notes') - 1
      })
      .toBe(true)
    // The screen stays: letting go is no click.
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await page.getByRole('button', { name: 'Desfazer' }).click()
    await expect.poll(order).toEqual(before)
  })

  test('has Configurações as the gear in the top right corner, beside Ajuda', async ({ app }) => {
    const { page } = app
    await app.open()
    await start(page)
    const gear = page.getByRole('link', { name: 'Configurações' })
    await expect(gear).toBeVisible()
    const viewport = page.viewportSize()?.width ?? 0
    const box = await gear.boundingBox()
    if (box === null) throw new Error('not on screen')
    expect(viewport - (box.x + box.width)).toBeLessThan(32)
    expect(box.y).toBeLessThan(48)
    // Ajuda, when the guides are on, stands right before it.
    const help = page.getByRole('button', { name: 'Ajuda' })
    if (await help.isVisible()) {
      const helpBox = await help.boundingBox()
      if (helpBox === null) throw new Error('not on screen')
      expect(box.x).toBeGreaterThan(helpBox.x)
      expect(box.x - (helpBox.x + helpBox.width)).toBeLessThan(16)
    }
    await expect(
      page.getByRole('navigation', { name: 'Principal' }).getByRole('link', {
        name: 'Configurações',
      }),
    ).toHaveCount(0)
    await gear.click()
    await expect(page.getByRole('heading', { level: 1, name: 'Aparência' })).toBeVisible()
    await expect(gear).toHaveAttribute('aria-current', 'page')
  })
})

test.describe('Enxuto, with the menu bar', () => {
  test.use({ device: { ...DEVICE_DEFAULTS, 'nav-mode': 'menubar' } })

  test('shows the bar by its icons, without Configurações', async ({ app }) => {
    const { page } = app
    await app.open()
    await start(page)
    const bar = page.getByRole('menubar', { name: 'Áreas' })
    await expect(bar.getByRole('menuitem', { name: 'Início' })).toBeVisible()
    await expect(bar.getByRole('menuitem', { name: 'Configurações' })).toHaveCount(0)
    await slim(page).click()
    await expect(bar).toHaveAttribute('data-icons-only', '')
    const tasks = bar.getByRole('menuitem', { name: /^Tarefas/u })
    await expect(tasks.locator('.ui-menu-label')).toHaveCSS('opacity', '0')
    await tasks.hover()
    const menu = page.getByRole('menu').first()
    await expect(menu).toBeVisible()
    await expect(menu.locator('[data-title]')).toHaveText('Tarefas')
  })
})
