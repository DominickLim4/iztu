import AxeBuilder from '@axe-core/playwright'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Locator, Page } from '@playwright/test'
import { axeSource } from './app/axe'
import {
  DEVICE_DEFAULTS,
  expect,
  openVaultId,
  readDeviceValue,
  test,
  vaultFiles,
  writeVaultFile,
  type AppFixture,
} from './app/fixtures'
import { pressShortcut } from './app/keys'
import { settled } from './app/settled'

// Plugins, P2 (plan T-P2-2): a plugin made and edited in the app keeps running after a save that
// keeps its permissions (the person is its author), and asks again when the permissions change or
// its code changes from outside; a plugin's block on Início comes and goes with it; a plugin draws
// fenced blocks of its own languages in notes, falls back to code when late, and never takes a
// language of the app.

const greeting = /^Bo(m dia|a tarde|a noite)\./
const COUNT = join(import.meta.dirname, '..', 'examples', 'plugins', 'contagem-de-leitura')
const COUNT_NAME = 'Contagem de leitura'

const NOTE = [
  '# Blocos',
  '',
  'Um texto antes dos blocos.',
  '',
  '```contagem',
  'Um dois três quatro.',
  '```',
  '',
  '```lento',
  'Texto que o plugin não desenha a tempo.',
  '```',
  '',
  '```python',
  'print(1)',
  '```',
  '',
].join('\n')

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
  await writeVaultFile(page, 'Estudos/Blocos.md', NOTE)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
  return page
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

/** Consents in the dialog open now, then waits for the plugin to run (the self-test first). */
async function consent(page: Page, running: Locator): Promise<void> {
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused()
  await dialog.getByRole('button', { name: 'Ligar', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(running).toContainText('Ligado', { timeout: 60_000 })
}

async function turnOn(page: Page, name: string): Promise<void> {
  const row = item(page, name)
  await row.getByRole('button', { name: /^(Ligar|Revisar e ligar)…$/ }).click()
  await consent(page, row)
}

async function runFromPalette(page: Page, title: string): Promise<void> {
  await pressShortcut(page, 'Mod+K')
  await expect(palette(page)).toBeVisible()
  await page.keyboard.type(title)
  await expect(palette(page).getByRole('option', { name: title, exact: true })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(palette(page)).toBeHidden()
}

/** Replaces the editor's text, as a paste would (no auto-closed brackets or re-indenting). */
async function writeCode(page: Page, editor: Locator, code: string): Promise<void> {
  await editor.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Backspace')
  await page.keyboard.insertText(code)
  await expect(editor.locator('.cm-line')).toHaveText(code.split('\n'))
}

async function violations(page: Page): Promise<string[]> {
  await settled(page)
  const results = await new AxeBuilder({ page, axeSource })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  return results.violations.flatMap((violation) =>
    violation.nodes.map((node) => `${violation.id}: ${node.target.join(' ')}`),
  )
}

const editorFrame = (page: Page, name: string) =>
  page.getByRole('region', { name: `Código do plugin ${name}` })

/** "Novo plugin" in Configurações › Plugins, then the editor it opens on main.js. */
async function createPlugin(page: Page, name: string): Promise<Locator> {
  await openPlugins(page)
  await page.getByRole('button', { name: 'Novo plugin…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Novo plugin' })
  await expect(dialog.getByLabel('Nome do plugin')).toBeFocused()
  await dialog.getByLabel('Nome do plugin').fill(name)
  await dialog.getByRole('button', { name: 'Criar e abrir o código' }).click()
  const frame = editorFrame(page, name)
  await expect(frame.getByRole('heading', { level: 1, name: `Código de ${name}` })).toBeFocused()
  await expect(frame.locator('.cm-content')).toContainText('iztu.commands.register({')
  return frame
}

const HELLO = (message: string) => `iztu.commands.register({
  name: 'ola',
  title: 'Dizer olá',
  async run() {
    await iztu.ui.notify('${message}')
  },
})`

test.describe('a plugin written in the app', () => {
  test('is created, turned on once, edited, saved and reloaded without asking again', async ({
    app,
  }) => {
    test.setTimeout(150_000)
    const page = await start(app)
    const frame = await createPlugin(page, 'Meu plugin')
    await expect(frame).toContainText('Desligado neste aparelho')

    await frame.getByRole('button', { name: 'Ligar…' }).click()
    await consent(page, frame)
    await runFromPalette(page, 'Meu plugin: Dizer olá')
    await expect(status(page)).toContainText('Meu plugin: Olá! O seu plugin está funcionando.')

    await go(page, '#/plugins/meu-plugin/codigo')
    await expect(frame.getByText('Ligado', { exact: true })).toBeVisible()
    await writeCode(page, frame, HELLO('Versão 2 do plugin.'))
    await expect(frame).toContainText('Alterações não salvas')
    // Unsaved, the page asks before going away; staying keeps what was typed.
    const asked = page.waitForEvent('dialog')
    await page.close({ runBeforeUnload: true })
    const leave = await asked
    expect(leave.type()).toBe('beforeunload')
    await leave.dismiss()
    await expect(frame).toContainText('Alterações não salvas')
    await frame.getByRole('button', { name: 'Salvar' }).click()
    await expect(frame.locator('.plg-status')).toHaveText('Salvo.')
    await frame.getByRole('button', { name: 'Recarregar plugin' }).click()
    await expect(frame.locator('.plg-status')).toHaveText('Plugin recarregado com o código salvo.')
    await expect(frame.getByText('Ligado', { exact: true })).toBeVisible()
    await expect(page.getByRole('alertdialog')).toBeHidden()

    await runFromPalette(page, 'Meu plugin: Dizer olá')
    await expect(status(page)).toContainText('Meu plugin: Versão 2 do plugin.')
    const vaultId = await openVaultId(page)
    expect(await readDeviceValue(page, `plugins-consent:${vaultId}`)).toMatchObject({
      'meu-plugin': { by: 'editor', permissions: { commands: true } },
    })

    // Still on after the page is opened again: the consent is for the code saved.
    await page.reload()
    await openPlugins(page)
    await expect(item(page, 'Meu plugin')).toContainText('Ligado', { timeout: 60_000 })

    // A change from outside right after asks again.
    await writeVaultFile(page, '.studydom/plugins/meu-plugin/main.js', HELLO('De fora.'))
    await page.reload()
    await openPlugins(page)
    await expect(item(page, 'Meu plugin')).toContainText('O código mudou')
  })

  test('asks again when the editor changes its permissions', async ({ app }) => {
    test.setTimeout(150_000)
    const page = await start(app)
    const frame = await createPlugin(page, 'Leitor')
    await frame.getByRole('button', { name: 'Ligar…' }).click()
    await consent(page, frame)

    await frame.getByRole('radio', { name: 'plugin.json' }).click()
    await writeCode(
      page,
      frame,
      JSON.stringify(
        {
          id: 'leitor',
          name: 'Leitor',
          version: '0.2.0',
          apiVersion: 1,
          permissions: { commands: true, notesRead: [''] },
        },
        null,
        2,
      ),
    )
    // Mod+S saves the plugin here (not the notes).
    await pressShortcut(page, 'Mod+S')
    await expect(frame.locator('.plg-status')).toContainText('As permissões mudaram')
    await expect(frame).toContainText('Precisa da sua permissão de novo')
    await frame.getByRole('button', { name: 'Revisar e ligar…' }).click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toContainText('Ler todas as suas notas')
    await expect(dialog).toContainText('novo')
    await dialog.getByRole('button', { name: 'Cancelar' }).click()
    await openPlugins(page)
    await expect(item(page, 'Leitor')).toContainText('O código mudou')
  })
})

/** A plugin whose blocks never come: they show as code after the deadline. */
async function putSlowPlugin(page: Page): Promise<void> {
  await writeVaultFile(
    page,
    '.studydom/plugins/lento/plugin.json',
    JSON.stringify({
      id: 'lento',
      name: 'Lento',
      version: '1.0.0',
      apiVersion: 1,
      permissions: { blocks: ['lento', 'quiz', 'python'] },
    }),
  )
  await writeVaultFile(
    page,
    '.studydom/plugins/lento/main.js',
    `iztu.blocks.render('lento', () => new Promise(() => {}))
    iztu.blocks.render('python', () => ({ type: 'text', text: 'tomado' })).catch(() => {})
    iztu.blocks.render('quiz', () => ({ type: 'text', text: 'tomado' })).catch(() => {})`,
  )
}

test.describe('what a plugin draws in notes and on Início', () => {
  test('draws its blocks, falls back to code when late, and never takes the app’s languages', async ({
    app,
  }) => {
    test.setTimeout(150_000)
    const page = await start(app)
    await putSlowPlugin(page)
    await openPlugins(page)
    await page.getByLabel('Pasta do plugin').setInputFiles(COUNT)
    await expect(item(page, COUNT_NAME)).toContainText('Desligado')
    await expect(item(page, 'Lento')).toContainText(
      'Não desenha "quiz" e "python": essas linguagens já são do app.',
    )
    await turnOn(page, COUNT_NAME)
    await turnOn(page, 'Lento')

    await go(page, '#/notes/Estudos/Blocos.md')
    await expect(page.getByRole('textbox', { name: 'Texto da nota Blocos' })).toBeVisible()
    const drawn = page.getByRole('group', { name: `Bloco do plugin ${COUNT_NAME}` })
    await expect(drawn).toContainText('4 palavras')
    await expect(drawn).toContainText('cerca de 1 minuto de leitura')

    // The late one gives up and shows its code, saying why.
    const late = page.locator('.note-code[data-language="lento"]')
    await expect(late).toContainText('Lento não desenhou este bloco a tempo', { timeout: 15_000 })
    await expect(late.locator('pre')).toHaveText('Texto que o plugin não desenha a tempo.')
    // Python stays the app's: code that runs, never the plugin's.
    const python = page.locator('.note-code[data-language="python"]')
    await expect(python.getByRole('button', { name: 'Executar', exact: true })).toBeVisible()
    await expect(page.getByText('tomado')).toHaveCount(0)

    // Drawing a block never changes the note's text.
    const note = Object.entries(await vaultFiles(page)).find(
      ([name]) => name.normalize('NFC') === 'Estudos/Blocos.md',
    )?.[1]
    expect(note?.slice(note.indexOf(' ') + 1)).toBe(NOTE)

    // Turned off, its block is code again.
    await openPlugins(page)
    await item(page, COUNT_NAME).getByRole('button', { name: 'Desligar' }).click()
    await expect(item(page, COUNT_NAME)).toContainText('Desligado')
    await go(page, '#/notes/Estudos/Blocos.md')
    await expect(page.getByRole('textbox', { name: 'Texto da nota Blocos' })).toBeVisible()
    await expect(page.locator('.note-code[data-language="contagem"] pre')).toHaveText(
      'Um dois três quatro.',
    )
    await expect(drawn).toHaveCount(0)
  })

  test('shows its block on Início while it runs, hears its button, and takes it away when it stops', async ({
    app,
  }) => {
    test.setTimeout(150_000)
    const page = await start(app)
    await openPlugins(page)
    await page.getByLabel('Pasta do plugin').setInputFiles(COUNT)
    await turnOn(page, COUNT_NAME)

    await go(page, '#/')
    const block = page.getByRole('region', { name: COUNT_NAME })
    await expect(block).toContainText('Plugin')
    await expect(block).toContainText('Escreva um bloco ```contagem numa nota')

    await go(page, '#/notes/Estudos/Blocos.md')
    await expect(page.getByRole('group', { name: `Bloco do plugin ${COUNT_NAME}` })).toContainText(
      '4 palavras',
    )
    await go(page, '#/')
    await expect(block).toContainText(/contados? desde que o plugin ligou/u)
    await block.getByRole('button', { name: 'Zerar a contagem' }).click()
    await expect(block).toContainText('Escreva um bloco ```contagem numa nota')

    // Listed in "Organizar Início" like the other blocks: hidden there, it goes away.
    await page.getByRole('button', { name: 'Organizar Início' }).click()
    const arranger = page.getByRole('region', { name: 'Organizar Início' })
    await expect(
      arranger.getByText('O que os plugins ligados neste aparelho mostram no Início.'),
    ).toBeVisible()
    await arranger.getByRole('switch', { name: 'Plugins' }).click()
    await arranger.getByRole('button', { name: 'Pronto' }).click()
    await expect(block).toHaveCount(0)
    await page.getByRole('button', { name: 'Organizar Início' }).click()
    await arranger.getByRole('switch', { name: 'Plugins' }).click()
    await arranger.getByRole('button', { name: 'Pronto' }).click()
    await expect(block).toContainText('Plugin')

    await openPlugins(page)
    await item(page, COUNT_NAME).getByRole('button', { name: 'Desligar' }).click()
    await expect(item(page, COUNT_NAME)).toContainText('Desligado')
    await go(page, '#/')
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await expect(block).toHaveCount(0)
  })
})

for (const theme of ['light', 'dark'] as const) {
  test.describe(`plugins P2, accessibility (${theme})`, () => {
    test.use({ device: { ...DEVICE_DEFAULTS, theme } })

    test('the editor, the block on Início and a block in a note pass the automatic checks', async ({
      app,
    }, info) => {
      test.setTimeout(150_000)
      const page = await start(app)
      const shot = (name: string) =>
        page.screenshot({ path: info.outputPath(`${name}-${theme}.png`) })

      await openPlugins(page)
      await page.getByLabel('Pasta do plugin').setInputFiles(COUNT)
      await turnOn(page, COUNT_NAME)

      await go(page, '#/notes/Estudos/Blocos.md')
      const drawn = page.getByRole('group', { name: `Bloco do plugin ${COUNT_NAME}` })
      await expect(drawn).toContainText('4 palavras')
      expect(await violations(page)).toEqual([])
      await drawn.scrollIntoViewIfNeeded()
      await shot('bloco-na-nota')

      await go(page, '#/')
      const block = page.getByRole('region', { name: COUNT_NAME })
      await expect(block).toContainText(/contados? desde que o plugin ligou/u)
      expect(await violations(page)).toEqual([])
      await block.scrollIntoViewIfNeeded()
      await shot('bloco-no-inicio')

      const frame = await createPlugin(page, 'Meu plugin')
      // From the file choice to the editor by keyboard alone.
      await frame.getByRole('radio', { name: 'main.js' }).focus()
      // Held down as a person presses it: Radix chooses the option focused while an arrow is down.
      await page.keyboard.down('ArrowRight')
      await expect(frame.getByRole('radio', { name: 'plugin.json' })).toBeChecked()
      await page.keyboard.up('ArrowRight')
      await expect(frame.locator('.cm-content')).toContainText('"apiVersion": 1')
      expect(await violations(page)).toEqual([])
      await frame.getByRole('radio', { name: 'plugin.json' }).focus()
      await page.keyboard.down('ArrowLeft')
      await expect(frame.getByRole('radio', { name: 'main.js' })).toBeChecked()
      await page.keyboard.up('ArrowLeft')
      await expect(frame.getByRole('textbox', { name: 'Texto de main.js' })).toBeVisible()
      // Mod+S in the editor is the plugin's, not the notes'.
      await frame.locator('.cm-content').click()
      await page.keyboard.press('End')
      await page.keyboard.insertText(' ')
      await expect(frame).toContainText('Alterações não salvas')
      await pressShortcut(page, 'Mod+S')
      await expect(frame.locator('.plg-status')).toHaveText('Salvo.')
      expect(await violations(page)).toEqual([])
      await shot('editor')
    })
  })
}

// The example's code, checked here so that the page about plugins and the example stay in step.
test('the example declares only home and blocks', () => {
  const manifest = JSON.parse(readFileSync(join(COUNT, 'plugin.json'), 'utf8')) as {
    permissions: object
  }
  expect(manifest.permissions).toEqual({ home: true, blocks: ['contagem'] })
})
