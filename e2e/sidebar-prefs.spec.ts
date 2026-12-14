import type { Page } from '@playwright/test'
import { DEVICE_DEFAULTS, expect, readDeviceValue, test } from './app/fixtures'

// The sidebar's width and the navigation's folded groups in the built app, kept on the device:
// the edge dragged wider and a reload that keeps it, a double click back to the default; a group
// folded in the sidebar and in the menu bar, kept after a reload, and in the menu bar a folded
// group that opens as a menu of its areas.

const greeting = /^Bo(m dia|a tarde|a noite)\./

async function start(page: Page, open: () => Promise<void>): Promise<void> {
  await open()
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
}

const sidebarWidth = (page: Page) =>
  page
    .locator('.app-sidebar')
    .evaluate((element) => Math.round(element.getBoundingClientRect().width))

test.describe('the sidebar', () => {
  test('is as wide as its edge is dragged, after a reload too, and a double click resets it', async ({
    app,
  }) => {
    const { page } = app
    await start(page, () => app.open())
    const edge = page.getByRole('separator', { name: 'Largura da barra lateral' })
    await expect(edge).toHaveAttribute('aria-valuenow', '224')
    const box = await edge.boundingBox()
    if (box === null) throw new Error('the edge is not on screen')
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 40, y, { steps: 4 })
    await page.mouse.move(x + 80, y, { steps: 4 })
    await page.mouse.up()
    await expect.poll(() => readDeviceValue(page, 'sidebar-width')).toBe(304)
    await expect(edge).toHaveAttribute('aria-valuenow', '304')
    expect(await sidebarWidth(page)).toBe(304)

    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await expect(edge).toHaveAttribute('aria-valuenow', '304')
    expect(await sidebarWidth(page)).toBe(304)

    await edge.dblclick()
    await expect(edge).toHaveAttribute('aria-valuenow', '224')
    await expect.poll(() => readDeviceValue(page, 'sidebar-width')).toBeUndefined()
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await expect(edge).toHaveAttribute('aria-valuenow', '224')
  })

  test('keeps a folded group folded after a reload', async ({ app }) => {
    const { page } = app
    await start(page, () => app.open())
    const nav = page.getByRole('navigation', { name: 'Principal' })
    const practice = nav.getByRole('button', { name: 'Prática', exact: true })
    await practice.click()
    await expect(practice).toHaveAttribute('aria-expanded', 'false')
    await expect(nav.getByRole('link', { name: 'Problemas' })).toBeHidden()
    await expect
      .poll(() => readDeviceValue(page, 'nav-groups'))
      .toEqual({ v: 1, collapsed: ['practice'] })

    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await expect(practice).toHaveAttribute('aria-expanded', 'false')
    await expect(nav.getByRole('link', { name: 'Problemas' })).toBeHidden()
    await practice.click()
    await expect(nav.getByRole('link', { name: 'Problemas' })).toBeVisible()
  })
})

test.describe('the menu bar', () => {
  test.use({ device: { ...DEVICE_DEFAULTS, 'nav-mode': 'menubar' } })

  test('shows a folded group as a menu of its areas, after a reload too', async ({ app }) => {
    const { page } = app
    await start(page, () => app.open())
    const bar = page.getByRole('menubar', { name: 'Áreas' })
    await bar.getByRole('menuitem', { name: 'Cursos', exact: true }).click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Recolher o grupo Biblioteca' }).click()
    const library = bar.getByRole('menuitem', { name: /^Biblioteca/u })
    await expect(library).toBeVisible()
    await expect(bar.getByRole('menuitem', { name: 'Cursos', exact: true })).toHaveCount(0)
    await expect
      .poll(() => readDeviceValue(page, 'nav-groups'))
      .toEqual({ v: 1, collapsed: ['library'] })

    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await expect(library).toBeVisible()
    await library.click()
    const menu = page.getByRole('menu')
    for (const area of ['Notas', 'Cursos', 'Roadmaps', 'Flashcards', 'Leituras']) {
      await expect(menu.getByRole('menuitem', { name: area, exact: true })).toBeVisible()
    }
    await menu.getByRole('menuitem', { name: 'Roadmaps', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Roadmaps' })).toBeVisible()
    await expect(library).toHaveAttribute('data-holds-current', '')

    // The keyboard: Enter opens it, Esc closes it back on the group.
    await library.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menu').getByRole('menuitem').first()).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(library).toBeFocused()

    await library.click()
    await page.getByRole('menuitem', { name: 'Mostrar Biblioteca na barra' }).click()
    await expect(bar.getByRole('menuitem', { name: 'Cursos', exact: true })).toBeVisible()
    await expect.poll(() => readDeviceValue(page, 'nav-groups')).toEqual({ v: 1, collapsed: [] })
  })
})
