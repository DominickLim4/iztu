import type { Page } from '@playwright/test'
import { blankPath } from './app/static-server'
import { expect, holdDeviceStore, readDeviceValue, test, writeVaultFile } from './app/fixtures'

// What this device keeps (a list's filter and order) is shown at once and kept even when the page
// goes away before the device stored it: a reload right after the change, while another tab keeps
// the device's store busy (as a slow disk would), still brings it back.

const greeting = /^Bo(m dia|a tarde|a noite)\./

// The list of Roadmaps (it was Cursos' until Fontes took its place: both keep the same tools).
const roadmap = (id: string, title: string) => ({
  [`tracks/${title}.md`]: `---\ntype: track\nid: ${id}\ntitle: "${title}"\n---\n## Básico\n\n- A\n`,
})

async function waitForList(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: 'Roadmaps' })).toBeVisible()
  await expect(page.locator('.rml-card').first()).toBeVisible()
}

async function createVault(page: Page, files: Record<string, string>): Promise<void> {
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
  for (const [path, text] of Object.entries(files)) await writeVaultFile(page, path, text)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
}

async function go(page: Page, hash: string): Promise<void> {
  await page.evaluate((to) => {
    location.hash = to
  }, hash)
}

test.describe('what the device keeps, across a reload that comes first', () => {
  test('a list’s filter and order, changed while the device’s store is busy', async ({ app }) => {
    const { page } = app
    await app.open()
    await createVault(
      page,
      Object.assign(
        {},
        ...['Grafos', 'Redes', 'SQL', 'Heaps', 'Árvores', 'Hash'].map((title, n) =>
          roadmap(`t-${String(n)}`, title),
        ),
      ) as Record<string, string>,
    )
    await go(page, '#/tracks')
    await waitForList(page)
    const tools = page.getByRole('group', { name: 'Organizar os roadmaps' })

    // Another tab of the app keeps the device's store busy: the change waits there to be stored.
    const other = await app.context.newPage()
    await other.goto(`${app.server.origin}${blankPath}`)
    const release = await holdDeviceStore(other)

    await tools.getByRole('button', { name: 'Ordem: Mexidos por último' }).click()
    await page.getByRole('menuitemradio', { name: 'Nome' }).click()
    await tools.getByRole('radio', { name: 'Não começados' }).click()
    // Shown at once.
    await expect(tools.getByRole('radio', { name: 'Não começados' })).toBeChecked()
    await expect(tools.getByRole('button', { name: 'Ordem: Nome' })).toBeVisible()

    // The page goes away before the device stored it; the store is free again afterwards.
    await page.reload()
    await release()
    await go(page, '#/tracks')
    await waitForList(page)
    await expect(tools.getByRole('radio', { name: 'Não começados' })).toBeChecked()
    await expect(tools.getByRole('button', { name: 'Ordem: Nome' })).toBeVisible()
    // And the device has it now.
    await expect
      .poll(() => readDeviceValue(other, 'roadmaps-list'))
      .toEqual({ filter: 'new', sort: 'name' })
  })
})
