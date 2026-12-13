import type { Page } from '@playwright/test'
import { expect, test, vaultFiles, writeVaultFile } from './app/fixtures'

// Several vaults in one browser (Configurações › Dados › Cofres neste navegador), in the built app
// on real browser storage. Each test gets an origin of its own (see e2e/app/fixtures.ts).

const greeting = /^Bo(m dia|a tarde|a noite)\./
// Must match the app's OPFS folder (src/platform/opfs).
const STORAGE_FOLDER = 'study-dom'

async function createVault(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
}

async function go(page: Page, hash: string): Promise<void> {
  await page.evaluate((target) => {
    location.hash = target
  }, hash)
}

async function openData(page: Page): Promise<void> {
  await go(page, '#/configuracoes/dados')
  await expect(page.getByRole('heading', { level: 1, name: 'Dados' })).toBeVisible()
  await expect(vaultList(page)).toBeVisible()
}

const vaultList = (page: Page) =>
  page.getByRole('list', { name: 'Cofres guardados neste navegador' })
const vaultRow = (page: Page, name: string | RegExp) =>
  vaultList(page).getByRole('listitem').filter({ hasText: name })
const openRow = (page: Page) => vaultList(page).locator('[aria-current="true"]')

async function newVault(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Novo cofre', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Novo cofre' })
  await dialog.getByRole('textbox', { name: 'Nome' }).fill(name)
  await dialog.getByRole('button', { name: 'Criar e abrir' }).click()
  await expect(dialog).toBeHidden()
  await expect(openRow(page)).toContainText(name)
}

async function openVault(page: Page, name: string | RegExp): Promise<void> {
  await vaultRow(page, name)
    .getByRole('button', { name: /^Abrir / })
    .click()
  await expect(openRow(page)).toContainText(name)
}

/** The vault folders the browser holds, read straight from its storage. */
async function vaultFolders(page: Page): Promise<string[]> {
  return page.evaluate(async (folder) => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle(folder)
    const names: string[] = []
    for await (const [name] of (
      (await root.getDirectoryHandle('vaults')) as unknown as {
        entries(): AsyncIterable<[string, FileSystemHandle]>
      }
    ).entries()) {
      names.push(name)
    }
    return names.sort()
  }, STORAGE_FOLDER)
}

/** The text of a file of the active vault, without the stat vaultFiles puts before it. */
async function activeFile(page: Page, path: string): Promise<string | undefined> {
  const entries = Object.entries(await vaultFiles(page))
  const entry = entries.find(([name]) => name.normalize('NFC') === path)?.[1]
  return entry?.slice(entry.indexOf(' ') + 1)
}

function editor(page: Page) {
  return page.getByRole('textbox', { name: /^Texto da nota/ })
}

/** A new note with `text`, typed in the app and saved. */
async function writeNote(page: Page, text: string): Promise<void> {
  await go(page, '#/notes')
  await page.getByRole('button', { name: 'Nova nota' }).click()
  await expect(editor(page)).toBeFocused()
  await page.keyboard.type(text)
  await expect(page.locator('.note-status')).toContainText('Salvo')
}

test.describe('several vaults in one browser', () => {
  test('each vault keeps its own notes across a reload and the switches', async ({ app }) => {
    const { page } = app
    await app.open()
    await createVault(page)
    await writeNote(page, 'Nota do primeiro cofre.')

    await openData(page)
    await expect(vaultList(page).getByRole('listitem')).toHaveCount(1)
    await newVault(page, 'Faculdade')
    await writeNote(page, 'Nota da faculdade.')

    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await openData(page)
    await expect(openRow(page)).toContainText('Faculdade')
    await go(page, '#/notes')
    await expect(page.getByText('Nota da faculdade.').first()).toBeVisible()
    expect(Object.values(await vaultFiles(page)).join('\n')).not.toContain('primeiro cofre')

    await openData(page)
    await openVault(page, /^Cofre de/)
    await go(page, '#/notes')
    await expect(page.getByText('Nota do primeiro cofre.').first()).toBeVisible()
    const files = Object.values(await vaultFiles(page)).join('\n')
    expect(files).toContain('Nota do primeiro cofre.')
    expect(files).not.toContain('Nota da faculdade.')
    expect(await vaultFolders(page)).toHaveLength(2)
  })

  test('a switch in one tab reopens the other on the new vault, and its edit is not lost', async ({
    app,
  }) => {
    const { page } = app
    await app.open()
    await createVault(page)
    const path = 'notes/Pendente.md'
    await writeVaultFile(page, path, 'Começo da frase.\n')
    await page.reload()
    await openData(page)
    await newVault(page, 'Segundo')
    await openVault(page, /^Cofre de/)

    const other = await app.newTab()
    await go(other, `#/notes/${encodeURIComponent('notes')}/${encodeURIComponent('Pendente.md')}`)
    await expect(editor(other)).toContainText('Começo da frase.')
    const paragraph = editor(other).locator('p', { hasText: 'Começo da frase.' })
    const box = await paragraph.boundingBox()
    if (box === null) throw new Error('no paragraph')
    await paragraph.click({ position: { x: box.width - 1, y: box.height - 4 } })
    const ending = ' E o fim, digitado na outra aba.'
    await other.keyboard.type(ending)

    // Switched in this tab while the other one may still hold the text unsaved.
    await page.bringToFront()
    await openVault(page, 'Segundo')

    await go(other, '#/configuracoes/dados')
    await expect(openRow(other)).toContainText('Segundo')
    expect(await activeFile(page, path)).toBeUndefined()

    // Back on the first vault, the end of the sentence is there: saved before the switch, or
    // recovered from the device when that tab opened the vault again.
    await openVault(page, /^Cofre de/)
    await expect(openRow(other)).toContainText(/^Cofre de/)
    await expect
      .poll(() => activeFile(page, path), { timeout: 15_000 })
      .toBe(`Começo da frase.${ending}\n`)
  })

  test('importing as new a vault already kept says so and creates nothing', async ({
    app,
  }, testInfo) => {
    const { page } = app
    await app.open()
    await createVault(page)
    await openData(page)
    const downloading = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Fazer cópia de segurança' }).click()
    const zipPath = testInfo.outputPath('copia.zip')
    await (await downloading).saveAs(zipPath)
    const before = await vaultFolders(page)

    await page.getByLabel('Arquivo da cópia para importar como novo cofre').setInputFiles(zipPath)

    await expect(page.getByRole('alert')).toHaveText(
      /^Esse cofre já está neste navegador: é “Cofre de .+”, o que está aberto\. Nada foi criado\.$/,
    )
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    await expect(vaultList(page).getByRole('listitem')).toHaveCount(1)
    expect(await vaultFolders(page)).toEqual(before)
  })

  test('importing as new adds the vault beside the open one and opens it', async ({
    app,
  }, testInfo) => {
    const { page } = app
    await app.open()
    await createVault(page)
    await openData(page)
    await newVault(page, 'Levado')
    await writeVaultFile(page, 'notes/levado.md', 'Vai e volta.\n')
    await openData(page)
    const downloading = page.waitForEvent('download')
    await vaultRow(page, 'Levado').getByRole('button', { name: 'Mais ações de Levado' }).click()
    await page.getByRole('menuitem', { name: 'Fazer cópia de segurança' }).click()
    const zipPath = testInfo.outputPath('levado.zip')
    await (await downloading).saveAs(zipPath)
    await openVault(page, /^Cofre de/)
    await vaultRow(page, 'Levado').getByRole('button', { name: 'Mais ações de Levado' }).click()
    await page.getByRole('menuitem', { name: 'Apagar este cofre…' }).click()
    await page.getByRole('button', { name: 'Apagar cofre' }).click()
    await expect(vaultList(page).getByRole('listitem')).toHaveCount(1)

    await page.getByLabel('Arquivo da cópia para importar como novo cofre').setInputFiles(zipPath)
    const confirm = page.getByRole('alertdialog', { name: 'Importar como novo cofre?' })
    await expect(confirm).toContainText('2 arquivos')
    await confirm.getByRole('button', { name: 'Importar e abrir' }).click()

    await expect(vaultList(page).getByRole('listitem')).toHaveCount(2)
    expect(await activeFile(page, 'notes/levado.md')).toBe('Vai e volta.\n')
  })

  test('removing a vault asks first, then it leaves the list and the storage', async ({ app }) => {
    const { page } = app
    await app.open()
    await createVault(page)
    await openData(page)
    await newVault(page, 'Velho')
    await openVault(page, /^Cofre de/)
    expect(await vaultFolders(page)).toHaveLength(2)
    // The open vault offers no removal.
    await openRow(page)
      .getByRole('button', { name: /^Mais ações de/ })
      .click()
    await expect(page.getByRole('menuitem', { name: 'Renomear…' })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: 'Apagar este cofre…' })).toHaveCount(0)
    await page.keyboard.press('Escape')

    const more = vaultRow(page, 'Velho').getByRole('button', { name: 'Mais ações de Velho' })
    await more.click()
    await page.getByRole('menuitem', { name: 'Apagar este cofre…' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Apagar “Velho”?' })
    await expect(dialog).toContainText('para sempre')
    await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(more).toBeFocused()
    expect(await vaultFolders(page)).toHaveLength(2)

    await more.click()
    await page.getByRole('menuitem', { name: 'Apagar este cofre…' }).click()
    await dialog.getByRole('button', { name: 'Apagar cofre' }).click()

    await expect(dialog).toBeHidden()
    await expect(vaultRow(page, 'Velho')).toHaveCount(0)
    await expect(page.getByText('“Velho” foi apagado deste navegador.')).toBeVisible()
    expect(await vaultFolders(page)).toHaveLength(1)
    await page.reload()
    await openData(page)
    await expect(vaultList(page).getByRole('listitem')).toHaveCount(1)
  })
})
