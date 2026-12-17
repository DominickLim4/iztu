import AxeBuilder from '@axe-core/playwright'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Locator, Page } from '@playwright/test'
import { zipSync } from 'fflate'
import { axeSource } from './app/axe'
import {
  DEVICE_DEFAULTS,
  expect,
  readDeviceValue,
  test,
  writeVaultFile,
  type AppFixture,
} from './app/fixtures'
import { pressShortcut } from './app/keys'
import { settled } from './app/settled'

// Plugins in the built app (plan T-P1-2): the example from the repository installed from a .zip
// and from its folder, turned on with the person's consent, its command in the palette, its panel
// with what it counted and the note opened; code changed behind the app's back asks again; a
// plugin that reads outside its folders, .studydom or with '..' is refused; turning every plugin
// off on the device and opening with #/?sem-plugins stop them. The isolation self-test runs for
// real here, in each browser, before the first plugin.

const greeting = /^Bo(m dia|a tarde|a noite)\./
const EXAMPLE = join(import.meta.dirname, '..', 'examples', 'plugins', 'contador-de-palavras')
const NAME = 'Contador de palavras'

const notes: Record<string, string> = {
  'Estudos/Grafos.md': 'Vértices ligados por arestas.\n',
  'Estudos/Heaps.md': '# Heaps\n\nUma fila de prioridade.\n',
  'Diário/Hoje.md': 'Segredo do dia.\n',
}

async function go(page: Page, hash: string): Promise<void> {
  await page.evaluate((target) => {
    location.hash = target
  }, hash)
}

async function start(app: AppFixture): Promise<Page> {
  const { page } = app
  await app.open()
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
  for (const [path, text] of Object.entries(notes)) await writeVaultFile(page, path, text)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
  return page
}

function exampleZip(): Buffer {
  const file = (name: string) => new Uint8Array(readFileSync(join(EXAMPLE, name)))
  return Buffer.from(
    zipSync({
      'contador-de-palavras/plugin.json': file('plugin.json'),
      'contador-de-palavras/main.js': file('main.js'),
    }),
  )
}

const list = (page: Page) => page.getByRole('list', { name: 'Plugins do cofre' })
const item = (page: Page, name: string) =>
  list(page)
    .getByRole('listitem')
    .filter({ has: page.getByText(name, { exact: true }) })
const palette = (page: Page) => page.getByRole('dialog', { name: 'Paleta de comandos' })
const status = (page: Page) => page.locator('.app-announcement-line')

async function openPlugins(page: Page): Promise<void> {
  await go(page, '#/configuracoes/plugins')
  await expect(page.getByRole('heading', { level: 1, name: 'Plugins' })).toBeVisible()
}

async function installZip(page: Page): Promise<void> {
  await openPlugins(page)
  await page.getByLabel('Arquivo .zip do plugin').setInputFiles({
    name: 'contador-de-palavras.zip',
    mimeType: 'application/zip',
    buffer: exampleZip(),
  })
  await expect(page.getByRole('status').filter({ hasText: `${NAME} foi instalado` })).toBeVisible()
  await expect(item(page, NAME)).toContainText('Desligado')
}

async function turnOn(page: Page, name: string, consent: (dialog: Locator) => Promise<void>) {
  const row = item(page, name)
  await row.getByRole('button', { name: /^(Ligar|Revisar e ligar)…$/ }).click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toBeVisible()
  // Nothing runs unless the person chooses: Cancel has the keyboard first.
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused()
  await consent(dialog)
  await dialog.getByRole('button', { name: 'Ligar', exact: true }).click()
  await expect(dialog).toBeHidden()
  // The self-test runs first, on its first plugin on the device.
  await expect(row).toContainText('Ligado', { timeout: 60_000 })
}

async function runFromPalette(page: Page, title: string): Promise<void> {
  await pressShortcut(page, 'Mod+K')
  await expect(palette(page)).toBeVisible()
  await page.keyboard.type(title)
  await expect(palette(page).getByRole('option', { name: title, exact: true })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(palette(page)).toBeHidden()
}

async function paletteHas(page: Page, title: string): Promise<boolean> {
  await pressShortcut(page, 'Mod+K')
  await expect(palette(page)).toBeVisible()
  await page.keyboard.type(title)
  // The list settles on what matches (the app's own commands first).
  await expect(palette(page).getByRole('option').first()).toBeVisible()
  const found = (await palette(page).getByRole('option', { name: title, exact: true }).count()) > 0
  await page.keyboard.press('Escape')
  await expect(palette(page)).toBeHidden()
  return found
}

test.describe('plugins', () => {
  test('installs the example, turns it on, runs its command and shows its panel', async ({
    app,
  }) => {
    test.setTimeout(120_000)
    const page = await start(app)
    await installZip(page)
    await turnOn(page, NAME, async (dialog) => {
      await expect(dialog).toContainText('Ler todas as suas notas')
      await expect(dialog).toContainText('Acrescentar comandos à paleta')
      await expect(dialog).toContainText('nunca acessa a internet')
    })
    expect(await readDeviceValue(page, 'plugins-probe')).toMatchObject({ passed: true })

    await go(page, '#/notes/Estudos/Grafos.md')
    await expect(page.getByRole('textbox', { name: 'Texto da nota Grafos' })).toBeVisible()
    await runFromPalette(page, `${NAME}: Contar a nota aberta`)
    await expect(status(page)).toContainText(`${NAME}: 4 palavras em Grafos.md.`)

    await runFromPalette(page, `${NAME}: Abrir painel`)
    const panel = page.getByRole('region', { name: `Painel do plugin ${NAME}` })
    await expect(panel.getByRole('heading', { level: 1, name: NAME })).toBeVisible()
    // It heard the note opened before its panel was asked for.
    await expect(panel.getByRole('link', { name: 'Grafos' })).toBeVisible()
    await expect(panel).toContainText('4 palavras')

    await panel.getByLabel('Pasta (vazio: todas as notas)').fill('Estudos')
    await panel.getByRole('button', { name: 'Contar' }).click()
    await expect(panel).toContainText('2 notas, 9 palavras ao todo.')
    await expect(panel.getByRole('link', { name: 'Heaps' })).toBeVisible()
    await expect(panel).not.toContainText('Hoje')

    // A note opened later reaches it too.
    await panel.getByRole('link', { name: 'Heaps' }).click()
    await expect(page.getByRole('textbox', { name: 'Texto da nota Heaps' })).toBeVisible()
    await runFromPalette(page, `${NAME}: Contar a nota aberta`)
    await expect(status(page)).toContainText(`${NAME}: 5 palavras em Heaps.md.`)
  })

  test('asks again when its code changes behind the app’s back', async ({ app }) => {
    test.setTimeout(120_000)
    const page = await start(app)
    // From its folder, as the person picks it.
    await openPlugins(page)
    await page.getByLabel('Pasta do plugin').setInputFiles(EXAMPLE)
    await expect(item(page, NAME)).toContainText('Desligado')
    await turnOn(page, NAME, () => Promise.resolve())
    expect(await paletteHas(page, `${NAME}: Contar a nota aberta`)).toBe(true)

    const code = readFileSync(join(EXAMPLE, 'main.js'), 'utf8')
    await writeVaultFile(
      page,
      '.studydom/plugins/contador-de-palavras/main.js',
      `${code}\n// changed\n`,
    )
    await page.reload()
    await openPlugins(page)
    const row = item(page, NAME)
    await expect(row).toContainText('O código mudou')
    expect(await paletteHas(page, `${NAME}: Contar a nota aberta`)).toBe(false)

    await turnOn(page, NAME, async (dialog) => {
      await expect(dialog).toContainText('O código do plugin mudou desde que você o ligou')
    })
    expect(await paletteHas(page, `${NAME}: Contar a nota aberta`)).toBe(true)
  })

  test('refuses reads outside its folders, in .studydom and with ..', async ({ app }) => {
    test.setTimeout(120_000)
    const page = await start(app)
    await writeVaultFile(
      page,
      '.studydom/plugins/espiao/plugin.json',
      JSON.stringify({
        id: 'espiao',
        name: 'Espião',
        version: '1.0.0',
        apiVersion: 1,
        permissions: { panel: true, notesRead: ['Estudos'] },
      }),
    )
    await writeVaultFile(
      page,
      '.studydom/plugins/espiao/main.js',
      `const paths = ['Estudos/Grafos.md', 'Diário/Hoje.md', '.studydom/vault.json',
        'Estudos/../Diário/Hoje.md', '/Diário/Hoje.md']
      Promise.all(paths.map((path) => iztu.notes.read(path).then(
        (note) => path + ': lida (' + note.text.length + ')',
        (error) => path + ': ' + error.code,
      ))).then((lines) => iztu.notes.list('Diário').then(
        () => lines.concat('lista Diário: aberta'),
        (error) => lines.concat('lista Diário: ' + error.code),
      )).then((lines) => iztu.ui.show({ type: 'list', items: lines.map((text) => ({ type: 'text', text })) }))`,
    )
    await openPlugins(page)
    await turnOn(page, 'Espião', async (dialog) => {
      await expect(dialog).toContainText('Ler as notas das pastas “Estudos”')
    })
    await go(page, '#/plugins/espiao')
    const panel = page.getByRole('region', { name: 'Painel do plugin Espião' })
    await expect(panel).toContainText('Estudos/Grafos.md: lida (30)')
    await expect(panel).toContainText('Diário/Hoje.md: not-allowed')
    await expect(panel).toContainText('.studydom/vault.json: not-allowed')
    await expect(panel).toContainText('Estudos/../Diário/Hoje.md: invalid')
    await expect(panel).toContainText('/Diário/Hoje.md: invalid')
    await expect(panel).toContainText('lista Diário: not-allowed')
  })

  test('stops every plugin on the device, and opens without them with #/?sem-plugins', async ({
    app,
  }) => {
    test.setTimeout(120_000)
    const page = await start(app)
    await installZip(page)
    await turnOn(page, NAME, () => Promise.resolve())

    await page.getByRole('button', { name: 'Desligar todos os plugins neste aparelho' }).click()
    await expect(item(page, NAME)).toContainText('Parado neste aparelho')
    await expect(item(page, NAME)).toContainText('desligados neste aparelho')
    expect(await paletteHas(page, `${NAME}: Contar a nota aberta`)).toBe(false)
    await expect.poll(() => readDeviceValue(page, 'plugins-off')).toBe(true)

    await page.getByRole('button', { name: 'Ligar os plugins de novo neste aparelho' }).click()
    await expect(item(page, NAME)).toContainText('Ligado')
    await expect.poll(() => readDeviceValue(page, 'plugins-off')).toBeUndefined()
    expect(await paletteHas(page, `${NAME}: Contar a nota aberta`)).toBe(true)

    await page.goto(`${app.server.url}#/?sem-plugins`)
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await openPlugins(page)
    await expect(item(page, NAME)).toContainText('sem plugins')
    expect(await paletteHas(page, `${NAME}: Contar a nota aberta`)).toBe(false)

    // Without it, the plugin that is on starts again once the app is idle.
    await page.goto(app.server.url)
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await expect.poll(() => paletteHas(page, `${NAME}: Contar a nota aberta`)).toBe(true)
  })
})

async function violations(page: Page): Promise<string[]> {
  await settled(page)
  const results = await new AxeBuilder({ page, axeSource })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  return results.violations.flatMap((violation) =>
    violation.nodes.map((node) => `${violation.id}: ${node.target.join(' ')}`),
  )
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`plugins, accessibility (${theme})`, () => {
    test.use({ device: { ...DEVICE_DEFAULTS, theme } })

    test('the list, the consent and the panel pass the automatic checks', async ({ app }, info) => {
      test.setTimeout(120_000)
      const page = await start(app)
      await installZip(page)
      const shot = (name: string) =>
        page.screenshot({ path: info.outputPath(`${name}-${theme}.png`) })

      expect(await violations(page)).toEqual([])
      await shot('lista')

      await item(page, NAME).getByRole('button', { name: 'Ligar…' }).click()
      const dialog = page.getByRole('alertdialog')
      await expect(dialog).toBeVisible()
      expect(await violations(page)).toEqual([])
      await shot('consentimento')
      await dialog.getByRole('button', { name: 'Ligar', exact: true }).click()
      await expect(item(page, NAME)).toContainText('Ligado', { timeout: 60_000 })

      await go(page, '#/notes/Estudos/Grafos.md')
      await expect(page.getByRole('textbox', { name: 'Texto da nota Grafos' })).toBeVisible()
      await go(page, '#/plugins/contador-de-palavras')
      const panel = page.getByRole('region', { name: `Painel do plugin ${NAME}` })
      await panel.getByLabel('Pasta (vazio: todas as notas)').fill('Estudos')
      await panel.getByRole('button', { name: 'Contar' }).click()
      await expect(panel).toContainText('2 notas')
      expect(await violations(page)).toEqual([])
      await shot('painel')
    })
  })
}
