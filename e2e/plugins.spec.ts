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
  vaultFiles,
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
const SUMMARY = join(import.meta.dirname, '..', 'examples', 'plugins', 'resumo-do-dia')
const SUMMARY_NAME = 'Resumo do dia'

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
      await expect(dialog).toContainText('Ler as notas desta pasta:')
      await expect(dialog.getByRole('list', { name: 'Pastas que ele lê' })).toHaveText('Estudos')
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

/** The text of a file of the vault, as vaultFiles gives it (its time first); null when absent. */
function textOf(files: Record<string, string>, path: string): string | null {
  // WebKit on macOS hands stored names back decomposed (NFD); vault paths are NFC.
  const entry = Object.entries(files).find(([name]) => name.normalize('NFC') === path)?.[1]
  return entry === undefined ? null : entry.slice(entry.indexOf(' ') + 1)
}

/** Writes a plugin's two files into the vault, as if synced from another device. */
async function putPlugin(page: Page, id: string, manifest: object, code: string): Promise<void> {
  await writeVaultFile(page, `.studydom/plugins/${id}/plugin.json`, JSON.stringify(manifest))
  await writeVaultFile(page, `.studydom/plugins/${id}/main.js`, code)
}

test.describe('plugins that write', () => {
  test('the summary example writes its note, keeps the previous one in the trash and its event in the log', async ({
    app,
  }, info) => {
    test.setTimeout(120_000)
    const page = await start(app)
    await openPlugins(page)
    await page.getByLabel('Pasta do plugin').setInputFiles(SUMMARY)
    await expect(item(page, SUMMARY_NAME)).toContainText('Desligado')
    await turnOn(page, SUMMARY_NAME, async (dialog) => {
      await expect(dialog).toContainText('Ler todas as suas notas')
      await expect(dialog).toContainText('Criar e alterar notas desta pasta:')
      await expect(
        dialog.getByRole('list', { name: 'Pastas em que ele grava' }).getByRole('listitem'),
      ).toHaveText(['Resumo do dia'])
      await expect(dialog).toContainText('A versão anterior de cada nota alterada fica na Lixeira')
      await expect(dialog).toContainText('Registrar eventos próprios no histórico do cofre')
      await expect(dialog).toContainText('Guardar a configuração dele no cofre')
      await expect(dialog).not.toContainText('ainda não disponível')
      expect(await violations(page)).toEqual([])
      await page.screenshot({ path: info.outputPath('consentimento-escrita.png') })
    })

    await go(page, '#/notes/Estudos/Grafos.md')
    await expect(page.getByRole('textbox', { name: 'Texto da nota Grafos' })).toBeVisible()
    await go(page, '#/notes/Estudos/Heaps.md')
    await expect(page.getByRole('textbox', { name: 'Texto da nota Heaps' })).toBeVisible()
    // It keeps the notes opened in its own settings, in the vault.
    await expect
      .poll(async () => textOf(await vaultFiles(page), '.studydom/plugins/resumo-do-dia/data.json'))
      .toContain('Estudos/Heaps.md')

    await runFromPalette(page, `${SUMMARY_NAME}: Escrever o resumo de hoje`)
    await expect(status(page)).toContainText(`${SUMMARY_NAME}: resumo de hoje gravado em`)
    let files = await vaultFiles(page)
    const path = Object.keys(files).find((each) =>
      /^Resumo do dia\/\d{4}-\d\d-\d\d\.md$/u.test(each),
    )
    expect(path).toBeDefined()
    const first = textOf(files, path ?? '') ?? ''
    expect(first).toContain('- [[Estudos/Grafos]]')
    expect(first).toContain('- [[Estudos/Heaps]]')
    expect(first).not.toMatch(/^---/u)
    const log = Object.entries(files).filter(([file]) => file.startsWith('.studydom/log/'))
    expect(log.map(([, text]) => text).join('\n')).toContain(
      '"kind":"plugin.resumo-do-dia.resumo-escrito"',
    )

    // You write below its list; the next summary keeps it, and the previous one goes to the trash.
    await writeVaultFile(page, path ?? '', `${first}Revisar heaps amanhã.\n`)
    await go(page, '#/notes/Diário/Hoje.md')
    await expect(page.getByRole('textbox', { name: 'Texto da nota Hoje' })).toBeVisible()
    await runFromPalette(page, `${SUMMARY_NAME}: Escrever o resumo de hoje`)
    await expect
      .poll(async () => textOf(await vaultFiles(page), path ?? ''))
      .toContain('- [[Diário/Hoje]]')
    files = await vaultFiles(page)
    expect(textOf(files, path ?? '')).toContain('Revisar heaps amanhã.')
    const kept = Object.entries(files).filter(
      ([file]) => file.startsWith('.studydom/trash/') && file.endsWith(`/files/${path ?? ''}`),
    )
    expect(kept.map(([file]) => textOf(files, file))).toEqual([`${first}Revisar heaps amanhã.\n`])

    // Writing its settings and notes did not touch its consent: it is still on.
    await openPlugins(page)
    await expect(item(page, SUMMARY_NAME)).toContainText('Ligado')
  })

  test('refuses writes outside its folders, in .studydom, of other files, over an old revision or on the id', async ({
    app,
  }) => {
    test.setTimeout(120_000)
    const page = await start(app)
    await putPlugin(
      page,
      'escritor',
      {
        id: 'escritor',
        name: 'Escritor',
        version: '1.0.0',
        apiVersion: 1,
        permissions: { panel: true, notesRead: ['Estudos'], notesWrite: ['Estudos'] },
      },
      `const lines = []
      const attempt = (label, call) => call.then(() => lines.push(label + ': ok'), (error) => lines.push(label + ': ' + error.code))
      ;(async () => {
        await attempt('fora', iztu.notes.write('Diário/Hoje.md', 'x'))
        await attempt('app', iztu.notes.write('.studydom/vault.json', 'x'))
        await attempt('txt', iztu.notes.write('Estudos/Grafos.txt', 'x'))
        await attempt('sem revisão', iztu.notes.write('Estudos/Grafos.md', 'x'))
        const note = await iztu.notes.read('Estudos/Grafos.md')
        await attempt('revisão velha', iztu.notes.write('Estudos/Grafos.md', 'x', { revision: '0'.repeat(32) }))
        await attempt('id', iztu.notes.write('Estudos/Grafos.md', '---\\nid: 01JE5Z1AXRQ2N4V6B8D0F2H4K6\\n---\\nx\\n', { revision: note.revision }))
        await attempt('nova', iztu.notes.write('Estudos/Nova.md', 'Nova nota.\\n'))
        await attempt('mudança', iztu.notes.write('Estudos/Grafos.md', 'Arestas e vértices.\\n', { revision: note.revision }))
        await attempt('de novo', iztu.notes.write('Estudos/Grafos.md', 'Outra vez.\\n', { revision: note.revision }))
        await iztu.ui.show({ type: 'list', items: lines.map((text) => ({ type: 'text', text })) })
      })()`,
    )
    await openPlugins(page)
    await turnOn(page, 'Escritor', async (dialog) => {
      await expect(dialog.getByRole('list', { name: 'Pastas em que ele grava' })).toHaveText(
        'Estudos',
      )
    })
    await go(page, '#/plugins/escritor')
    const panel = page.getByRole('region', { name: 'Painel do plugin Escritor' })
    await expect(panel).toContainText('de novo:')
    await expect(panel.getByRole('listitem')).toHaveText([
      'fora: not-allowed',
      'app: not-allowed',
      'txt: invalid',
      'sem revisão: conflict',
      'revisão velha: conflict',
      'id: not-allowed',
      'nova: ok',
      'mudança: ok',
      'de novo: conflict',
    ])
    const files = await vaultFiles(page)
    expect(textOf(files, 'Estudos/Grafos.md')).toBe('Arestas e vértices.\n')
    expect(textOf(files, 'Estudos/Nova.md')).toBe('Nova nota.\n')
    expect(textOf(files, 'Diário/Hoje.md')).toBe('Segredo do dia.\n')
    expect(textOf(files, 'Estudos/Grafos.txt')).toBeNull()
    const kept = Object.keys(files).filter(
      (file) => file.startsWith('.studydom/trash/') && file.endsWith('/files/Estudos/Grafos.md'),
    )
    expect(kept.map((file) => textOf(files, file))).toEqual(['Vértices ligados por arestas.\n'])
  })

  test('asks before more than 20 notes in a run: "Não" writes nothing more', async ({
    app,
  }, info) => {
    test.setTimeout(120_000)
    const page = await start(app)
    await putPlugin(
      page,
      'muitas',
      {
        id: 'muitas',
        name: 'Muitas notas',
        version: '1.0.0',
        apiVersion: 1,
        permissions: { commands: true, notesWrite: ['Lote'] },
      },
      `let run = 0
      iztu.commands.register({ name: 'gravar', title: 'Gravar 25 notas', async run() {
        run += 1
        for (let i = 0; i < 25; i++) {
          try {
            await iztu.notes.write('Lote/' + run + '-' + i + '.md', 'Nota ' + i + '.\\n')
          } catch (error) {
            await iztu.ui.notify('parou na ' + (i + 1) + 'ª: ' + error.code)
            return
          }
        }
        await iztu.ui.notify('25 gravadas')
      } })`,
    )
    await openPlugins(page)
    await turnOn(page, 'Muitas notas', () => Promise.resolve())
    const lote = async () =>
      Object.keys(await vaultFiles(page))
        .filter((file) => file.startsWith('Lote/'))
        .sort()

    await runFromPalette(page, 'Muitas notas: Gravar 25 notas')
    const question = page.getByRole('alertdialog', { name: 'Muitas notas quer alterar mais notas' })
    await expect(question).toBeVisible()
    await expect(question).toContainText('Neste comando, Muitas notas já criou ou alterou 20 notas')
    await expect(question).toContainText('Lote/1-20.md')
    // Nothing more is written unless the person allows it: "Não permitir" has the keyboard first.
    await expect(question.getByRole('button', { name: 'Não permitir' })).toBeFocused()
    expect(await violations(page)).toEqual([])
    await page.screenshot({ path: info.outputPath('teto-de-escrita.png') })
    await page.keyboard.press('Escape')
    await expect(question).toBeHidden()
    await expect(status(page)).toContainText('Muitas notas: parou na 21ª: not-allowed')
    expect(await lote()).toHaveLength(20)
    expect((await lote()).some((file) => file.startsWith('Lote/1-20'))).toBe(false)

    // Another run asks again; allowing it lets the run finish.
    await runFromPalette(page, 'Muitas notas: Gravar 25 notas')
    await expect(question).toBeVisible()
    await question.getByRole('button', { name: 'Permitir mais 20' }).click()
    await expect(question).toBeHidden()
    await expect(status(page)).toContainText('Muitas notas: 25 gravadas')
    expect(await lote()).toHaveLength(45)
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
